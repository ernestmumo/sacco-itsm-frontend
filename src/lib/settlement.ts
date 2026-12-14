import { randomInt } from "crypto";
import { NextResponse } from "next/server";
import {
  ActivityType,
  DividendPreference,
  GuarantorStatus,
  LoanApplicationStatus,
  LoanStatus,
  Prisma,
  Role,
  TicketStatus,
  TransactionStatus,
  TransactionType,
} from "@prisma/client";
import { ensureMemberOnChainWallet } from "@/lib/member-wallet";
import { prisma } from "@/lib/prisma";
import type { TenantContext } from "@/lib/tenant";
import {
  StellarSettlementError,
  type StellarSettlementResult,
  buildStellarMemo,
  executeStellarSettlement,
  getSystemWalletPublicKey,
  logStellarFailureTelemetry,
} from "@/lib/vendors/stellar";

// ============================================================================
// SHARED SETTLEMENT ERRORS, VALIDATORS & ATOMIC RESERVATION PRIMITIVES
// ============================================================================

export type SettlementHttpStatus = 400 | 403 | 404 | 409 | 502 | 503;

export class SettlementValidationError extends Error {
  readonly statusCode: SettlementHttpStatus;
  readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode: SettlementHttpStatus = 400,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "SettlementValidationError";
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class InsufficientFundsError extends SettlementValidationError {
  constructor(message: string) {
    super(message, 400);
    this.name = "InsufficientFundsError";
  }
}

export function toSettlementErrorResponse(error: unknown): NextResponse | null {
  if (error instanceof SettlementValidationError) {
    return NextResponse.json(
      {
        error: error.message,
        ...(error.details ?? {}),
      },
      { status: error.statusCode }
    );
  }

  if (error instanceof StellarSettlementError) {
    return NextResponse.json(
      {
        error: error.message,
        txResultCode: error.txResultCode,
        opResultCodes: error.opResultCodes,
      },
      { status: error.isSystemic ? 503 : 400 }
    );
  }

  return null;
}

export function parsePositiveAmount(
  raw: unknown,
  maxAmount = 100_000_000
): number {
  const num =
    typeof raw === "number"
      ? raw
      : typeof raw === "string" && raw.trim().length > 0
        ? Number(raw)
        : Number.NaN;

  if (!Number.isFinite(num) || num <= 0 || num > maxAmount) {
    throw new SettlementValidationError(
      `Amount must be a valid positive number up to KES ${maxAmount.toLocaleString()}.`,
      400
    );
  }

  const rounded = Math.round(num * 100) / 100;
  if (rounded < 0.01) {
    throw new SettlementValidationError(
      "Amount must be at least KES 0.01.",
      400
    );
  }

  return rounded;
}

export async function reserveFosaFunds(
  tx: Prisma.TransactionClient,
  userId: string,
  amount: number,
  customMessage?: string
): Promise<void> {
  const reserved = await tx.memberWallet.updateMany({
    where: {
      userId,
      withdrawableBalance: { gte: amount },
    },
    data: {
      withdrawableBalance: { decrement: amount },
    },
  });

  if (reserved.count === 0) {
    throw new InsufficientFundsError(
      customMessage ??
        "Insufficient FOSA withdrawable balance. Deposit to FOSA or transfer from BOSA first."
    );
  }
}

export async function reserveBosaFunds(
  tx: Prisma.TransactionClient,
  userId: string,
  amount: number,
  customMessage?: string
): Promise<void> {
  const reserved = await tx.memberWallet.updateMany({
    where: {
      userId,
      depositsBalance: { gte: amount },
    },
    data: {
      depositsBalance: { decrement: amount },
    },
  });

  if (reserved.count === 0) {
    throw new InsufficientFundsError(
      customMessage ?? "Insufficient BOSA savings deposits balance."
    );
  }
}

export async function refundReservedFosaAndFailTx(params: {
  userId: string;
  transactionId: string;
  amount: number;
  failureReason: string;
  errorCode?: string | null;
  opResultCodes?: string[];
  existingMetadata?: Prisma.InputJsonObject;
}): Promise<void> {
  const {
    userId,
    transactionId,
    amount,
    failureReason,
    errorCode,
    opResultCodes,
    existingMetadata,
  } = params;

  await prisma.$transaction([
    prisma.memberWallet.update({
      where: { userId },
      data: { withdrawableBalance: { increment: amount } },
    }),
    prisma.transaction.update({
      where: { id: transactionId },
      data: {
        status: TransactionStatus.FAILED,
        metadata: {
          ...(existingMetadata ?? {}),
          failureReason,
          errorCode: errorCode ?? null,
          opResultCodes: opResultCodes ?? [],
          rolledBackAt: new Date().toISOString(),
        },
      },
    }),
  ]);
}

export async function refundReservedBosaAndFailTx(params: {
  userId: string;
  transactionId: string;
  amount: number;
  failureReason: string;
  errorCode?: string | null;
  opResultCodes?: string[];
  existingMetadata?: Prisma.InputJsonObject;
}): Promise<void> {
  const {
    userId,
    transactionId,
    amount,
    failureReason,
    errorCode,
    opResultCodes,
    existingMetadata,
  } = params;

  await prisma.$transaction([
    prisma.memberWallet.update({
      where: { userId },
      data: { depositsBalance: { increment: amount } },
    }),
    prisma.transaction.update({
      where: { id: transactionId },
      data: {
        status: TransactionStatus.FAILED,
        metadata: {
          ...(existingMetadata ?? {}),
          failureReason,
          errorCode: errorCode ?? null,
          opResultCodes: opResultCodes ?? [],
          rolledBackAt: new Date().toISOString(),
        },
      },
    }),
  ]);
}

export async function markPendingTxFailed(params: {
  transactionId: string;
  failureReason: string;
  errorCode?: string | null;
  opResultCodes?: string[];
  existingMetadata?: Prisma.InputJsonObject;
}): Promise<void> {
  const {
    transactionId,
    failureReason,
    errorCode,
    opResultCodes,
    existingMetadata,
  } = params;

  await prisma.transaction.update({
    where: { id: transactionId },
    data: {
      status: TransactionStatus.FAILED,
      metadata: {
        ...(existingMetadata ?? {}),
        failureReason,
        errorCode: errorCode ?? null,
        opResultCodes: opResultCodes ?? [],
        failedAt: new Date().toISOString(),
      },
    },
  });
}

export async function sendBestEffortSms(
  phoneNumber: string | null | undefined,
  message: string
): Promise<void> {
  if (!phoneNumber) return;

  try {
    const { sendSMS } = await import("@/lib/vendors/africastalking");
    const formatted = phoneNumber.startsWith("+")
      ? phoneNumber
      : `+${phoneNumber}`;
    await sendSMS(formatted, message);
  } catch (smsError) {
    console.error("Best-effort SMS receipt failed:", smsError);
  }
}

// ============================================================================
// SUBPHASE 6A: CORE MEMBER WALLET TWO-PHASE STELLAR SETTLEMENT FLOWS
// ============================================================================

export type DepositBucket = "FOSA" | "BOSA";

export async function settleDeposit(params: {
  tenant: TenantContext;
  amount: number;
  destinationBucket?: DepositBucket;
}) {
  const { tenant, amount, destinationBucket = "FOSA" } = params;
  const wallet = await ensureMemberOnChainWallet(tenant.userId);
  const externalLiquidityPub =
    await getSystemWalletPublicKey("EXTERNAL_LIQUIDITY");
  const toPublicKey =
    destinationBucket === "BOSA"
      ? tenant.treasuryPublicKey
      : wallet.stellarPublicKey;

  const baseMetadata: Prisma.InputJsonObject = {
    destinationBucket,
    saccoName: tenant.saccoName,
  };

  // Step 1: Write PENDING ledger record (zero DB lock held across Horizon)
  const pendingTx = await prisma.transaction.create({
    data: {
      userId: tenant.userId,
      saccoId: tenant.saccoId,
      amount,
      type: TransactionType.DEPOSIT,
      status: TransactionStatus.PENDING,
      fromPublicKey: externalLiquidityPub,
      toPublicKey,
      assetCode: "KES",
      metadata: baseMetadata,
    },
  });

  const memoText = buildStellarMemo(
    destinationBucket === "BOSA" ? "DEP-BOSA" : "DEP-FOSA",
    pendingTx.id.slice(0, 8)
  );

  // Step 2: Unlocked Stellar Horizon settlement
  try {
    const settlement = await executeStellarSettlement({
      fromPublicKey: externalLiquidityPub,
      toPublicKey,
      amount,
      memoText,
    });

    // Step 3A: Atomic DB finalize
    const [updatedWallet, completedTx] = await prisma.$transaction([
      prisma.memberWallet.update({
        where: { userId: tenant.userId },
        data:
          destinationBucket === "BOSA"
            ? { depositsBalance: { increment: amount } }
            : { withdrawableBalance: { increment: amount } },
      }),
      prisma.transaction.update({
        where: { id: pendingTx.id },
        data: {
          status: TransactionStatus.COMPLETED,
          stellarTxHash: settlement.txHash,
          stellarLedger: settlement.ledger,
          stellarMemo: settlement.memo,
          fromPublicKey: settlement.fromPublicKey,
          toPublicKey: settlement.toPublicKey,
          assetCode: settlement.assetCode,
          feeStroops: settlement.feeStroops,
          metadata: {
            ...baseMetadata,
            explorerUrl: settlement.explorerUrl,
          },
        },
      }),
    ]);

    const newBucketBalance =
      destinationBucket === "BOSA"
        ? updatedWallet.depositsBalance
        : updatedWallet.withdrawableBalance;

    await sendBestEffortSms(
      tenant.phoneNumber,
      `Confirmed. KES ${amount.toFixed(2)} deposited to your ${tenant.saccoName} ${destinationBucket} account. New ${destinationBucket} balance: KES ${newBucketBalance.toFixed(2)}.`
    );

    return {
      transaction: completedTx,
      wallet: updatedWallet,
      settlement,
    };
  } catch (error) {
    // Step 3B: Mark failed + log ITSM telemetry
    const failureReason =
      error instanceof Error ? error.message : "Stellar deposit failed";

    await markPendingTxFailed({
      transactionId: pendingTx.id,
      failureReason,
      errorCode:
        error instanceof StellarSettlementError ? error.txResultCode : null,
      opResultCodes:
        error instanceof StellarSettlementError ? error.opResultCodes : [],
      existingMetadata: baseMetadata,
    });

    if (error instanceof StellarSettlementError) {
      await logStellarFailureTelemetry({
        error,
        saccoId: tenant.saccoId,
        targetEndpoint: "/api/transactions/deposit",
        memo: memoText,
        fromPublicKey: externalLiquidityPub,
        toPublicKey,
        amount,
      });
    }

    throw error;
  }
}

export async function settleWithdrawal(params: {
  tenant: TenantContext;
  amount: number;
}) {
  const { tenant, amount } = params;
  const wallet = await ensureMemberOnChainWallet(tenant.userId);
  const externalLiquidityPub =
    await getSystemWalletPublicKey("EXTERNAL_LIQUIDITY");

  const baseMetadata: Prisma.InputJsonObject = {
    saccoName: tenant.saccoName,
    notes: "External FOSA Settlement Withdrawal",
  };

  // Step 1: Atomic FOSA reserve + PENDING tx
  const pendingTx = await prisma.$transaction(async (tx) => {
    await reserveFosaFunds(
      tx,
      tenant.userId,
      amount,
      "Insufficient withdrawable funds. Move funds from BOSA to FOSA first."
    );

    return tx.transaction.create({
      data: {
        userId: tenant.userId,
        saccoId: tenant.saccoId,
        amount,
        type: TransactionType.WITHDRAWAL,
        status: TransactionStatus.PENDING,
        fromPublicKey: wallet.stellarPublicKey,
        toPublicKey: externalLiquidityPub,
        assetCode: "KES",
        metadata: baseMetadata,
      },
    });
  });

  const memoText = buildStellarMemo("WDR-EXT", pendingTx.id.slice(0, 8));

  // Step 2: Unlocked Stellar Horizon settlement
  try {
    const settlement = await executeStellarSettlement({
      fromPublicKey: wallet.stellarPublicKey,
      toPublicKey: externalLiquidityPub,
      amount,
      memoText,
    });

    // Step 3A: Finalize COMPLETED
    const completedTx = await prisma.transaction.update({
      where: { id: pendingTx.id },
      data: {
        status: TransactionStatus.COMPLETED,
        stellarTxHash: settlement.txHash,
        stellarLedger: settlement.ledger,
        stellarMemo: settlement.memo,
        fromPublicKey: settlement.fromPublicKey,
        toPublicKey: settlement.toPublicKey,
        assetCode: settlement.assetCode,
        feeStroops: settlement.feeStroops,
        metadata: {
          ...baseMetadata,
          explorerUrl: settlement.explorerUrl,
        },
      },
    });

    await sendBestEffortSms(
      tenant.phoneNumber,
      `Confirmed. KES ${amount.toFixed(2)} has been withdrawn from your ${tenant.saccoName} FOSA account.`
    );

    return {
      transaction: completedTx,
      settlement,
    };
  } catch (error) {
    // Step 3B: Compensating rollback
    const failureReason =
      error instanceof Error ? error.message : "Stellar withdrawal failed";

    await refundReservedFosaAndFailTx({
      userId: tenant.userId,
      transactionId: pendingTx.id,
      amount,
      failureReason,
      errorCode:
        error instanceof StellarSettlementError ? error.txResultCode : null,
      opResultCodes:
        error instanceof StellarSettlementError ? error.opResultCodes : [],
      existingMetadata: baseMetadata,
    });

    if (error instanceof StellarSettlementError) {
      await logStellarFailureTelemetry({
        error,
        saccoId: tenant.saccoId,
        targetEndpoint: "/api/transactions/withdraw",
        memo: memoText,
        fromPublicKey: wallet.stellarPublicKey,
        toPublicKey: externalLiquidityPub,
        amount,
      });
    }

    throw error;
  }
}

export async function settleLoanRepayment(params: {
  tenant: TenantContext;
  amount: number;
  loanAccountId?: string;
}) {
  const { tenant, amount, loanAccountId } = params;
  const wallet = await ensureMemberOnChainWallet(tenant.userId);

  // Step 1: Verify active/defaulted loan + atomic FOSA reserve + PENDING tx
  const { pendingTx, targetLoanId } = await prisma.$transaction(async (tx) => {
    const loan = loanAccountId
      ? await tx.loanAccount.findFirst({
          where: {
            id: loanAccountId,
            userId: tenant.userId,
            status: { in: [LoanStatus.ACTIVE, LoanStatus.DEFAULTED] },
          },
        })
      : await tx.loanAccount.findFirst({
          where: {
            userId: tenant.userId,
            status: { in: [LoanStatus.ACTIVE, LoanStatus.DEFAULTED] },
          },
          orderBy: { createdAt: "desc" },
        });

    if (!loan) {
      throw new SettlementValidationError(
        "No active or defaulted loan account found to repay.",
        404
      );
    }

    if (amount > loan.outstandingBalance + 0.005) {
      throw new SettlementValidationError(
        `Repayment amount (KES ${amount.toFixed(2)}) exceeds remaining loan balance (KES ${loan.outstandingBalance.toFixed(2)}).`,
        400
      );
    }

    await reserveFosaFunds(
      tx,
      tenant.userId,
      amount,
      "Insufficient FOSA withdrawable balance to repay loan."
    );

    const createdTx = await tx.transaction.create({
      data: {
        userId: tenant.userId,
        saccoId: tenant.saccoId,
        loanAccountId: loan.id,
        amount,
        type: TransactionType.LOAN_REPAYMENT,
        status: TransactionStatus.PENDING,
        fromPublicKey: wallet.stellarPublicKey,
        toPublicKey: tenant.treasuryPublicKey,
        assetCode: "KES",
        metadata: {
          loanAccountId: loan.id,
          saccoName: tenant.saccoName,
        },
      },
    });

    return { pendingTx: createdTx, targetLoanId: loan.id };
  });

  const baseMetadata: Prisma.InputJsonObject = {
    loanAccountId: targetLoanId,
    saccoName: tenant.saccoName,
  };
  const memoText = buildStellarMemo("LOAN-RPY", pendingTx.id.slice(0, 8));

  // Step 2: Unlocked Stellar Horizon settlement (Member -> SACCO Treasury)
  try {
    const settlement = await executeStellarSettlement({
      fromPublicKey: wallet.stellarPublicKey,
      toPublicKey: tenant.treasuryPublicKey,
      amount,
      memoText,
    });

    // Step 3A: Atomic finalize tx + reduce loan balance
    const { updatedLoan, completedTx } = await prisma.$transaction(
      async (tx) => {
        const freshLoan = await tx.loanAccount.findUniqueOrThrow({
          where: { id: targetLoanId },
        });
        const rawRemaining = Number(
          (freshLoan.outstandingBalance - amount).toFixed(2)
        );
        const newOutstanding = rawRemaining < 0.01 ? 0 : rawRemaining;

        const loanAfter = await tx.loanAccount.update({
          where: { id: targetLoanId },
          data: {
            outstandingBalance: newOutstanding,
            status:
              newOutstanding === 0 ? LoanStatus.CLEARED : freshLoan.status,
          },
        });

        const txAfter = await tx.transaction.update({
          where: { id: pendingTx.id },
          data: {
            status: TransactionStatus.COMPLETED,
            stellarTxHash: settlement.txHash,
            stellarLedger: settlement.ledger,
            stellarMemo: settlement.memo,
            fromPublicKey: settlement.fromPublicKey,
            toPublicKey: settlement.toPublicKey,
            assetCode: settlement.assetCode,
            feeStroops: settlement.feeStroops,
            metadata: {
              ...baseMetadata,
              remainingLoanBalance: newOutstanding,
              explorerUrl: settlement.explorerUrl,
            },
          },
        });

        return { updatedLoan: loanAfter, completedTx: txAfter };
      }
    );

    await sendBestEffortSms(
      tenant.phoneNumber,
      `Confirmed. Loan repayment of KES ${amount.toFixed(2)} received by ${tenant.saccoName}. Remaining loan balance: KES ${updatedLoan.outstandingBalance.toFixed(2)}.`
    );

    return {
      transaction: completedTx,
      loan: updatedLoan,
      settlement,
    };
  } catch (error) {
    // Step 3B: Compensating rollback
    const failureReason =
      error instanceof Error ? error.message : "Stellar loan repayment failed";

    await refundReservedFosaAndFailTx({
      userId: tenant.userId,
      transactionId: pendingTx.id,
      amount,
      failureReason,
      errorCode:
        error instanceof StellarSettlementError ? error.txResultCode : null,
      opResultCodes:
        error instanceof StellarSettlementError ? error.opResultCodes : [],
      existingMetadata: baseMetadata,
    });

    if (error instanceof StellarSettlementError) {
      await logStellarFailureTelemetry({
        error,
        saccoId: tenant.saccoId,
        targetEndpoint: "/api/transactions/repay",
        memo: memoText,
        fromPublicKey: wallet.stellarPublicKey,
        toPublicKey: tenant.treasuryPublicKey,
        amount,
      });
    }

    throw error;
  }
}

export async function settleBosaToFosaTransfer(params: {
  tenant: TenantContext;
  amount: number;
}) {
  const { tenant, amount } = params;
  const wallet = await ensureMemberOnChainWallet(tenant.userId);
  const baseMetadata: Prisma.InputJsonObject = {
    note: "BOSA to FOSA Transfer",
    saccoName: tenant.saccoName,
  };

  // Step 1: Atomic BOSA reserve + PENDING tx
  const pendingTx = await prisma.$transaction(async (tx) => {
    await reserveBosaFunds(
      tx,
      tenant.userId,
      amount,
      "Insufficient BOSA savings for this transfer."
    );

    return tx.transaction.create({
      data: {
        userId: tenant.userId,
        saccoId: tenant.saccoId,
        amount,
        type: TransactionType.INTERNAL_TRANSFER,
        status: TransactionStatus.PENDING,
        fromPublicKey: tenant.treasuryPublicKey,
        toPublicKey: wallet.stellarPublicKey,
        assetCode: "KES",
        metadata: baseMetadata,
      },
    });
  });

  const memoText = buildStellarMemo("BOSA-FOSA", pendingTx.id.slice(0, 8));

  // Step 2: Unlocked Stellar Horizon settlement (SACCO Treasury -> Member Wallet)
  try {
    const settlement = await executeStellarSettlement({
      fromPublicKey: tenant.treasuryPublicKey,
      toPublicKey: wallet.stellarPublicKey,
      amount,
      memoText,
    });

    // Step 3A: Atomic FOSA credit + COMPLETED tx
    const [updatedWallet, completedTx] = await prisma.$transaction([
      prisma.memberWallet.update({
        where: { userId: tenant.userId },
        data: { withdrawableBalance: { increment: amount } },
      }),
      prisma.transaction.update({
        where: { id: pendingTx.id },
        data: {
          status: TransactionStatus.COMPLETED,
          stellarTxHash: settlement.txHash,
          stellarLedger: settlement.ledger,
          stellarMemo: settlement.memo,
          fromPublicKey: settlement.fromPublicKey,
          toPublicKey: settlement.toPublicKey,
          assetCode: settlement.assetCode,
          feeStroops: settlement.feeStroops,
          metadata: {
            ...baseMetadata,
            explorerUrl: settlement.explorerUrl,
          },
        },
      }),
    ]);

    return {
      transaction: completedTx,
      wallet: updatedWallet,
      settlement,
    };
  } catch (error) {
    // Step 3B: Compensating BOSA rollback
    const failureReason =
      error instanceof Error
        ? error.message
        : "Stellar BOSA-to-FOSA transfer failed";

    await refundReservedBosaAndFailTx({
      userId: tenant.userId,
      transactionId: pendingTx.id,
      amount,
      failureReason,
      errorCode:
        error instanceof StellarSettlementError ? error.txResultCode : null,
      opResultCodes:
        error instanceof StellarSettlementError ? error.opResultCodes : [],
      existingMetadata: baseMetadata,
    });

    if (error instanceof StellarSettlementError) {
      await logStellarFailureTelemetry({
        error,
        saccoId: tenant.saccoId,
        targetEndpoint: "/api/transactions/transfer",
        memo: memoText,
        fromPublicKey: tenant.treasuryPublicKey,
        toPublicKey: wallet.stellarPublicKey,
        amount,
      });
    }

    throw error;
  }
}

export async function settleBuyShares(params: {
  tenant: TenantContext;
  amount: number;
}) {
  const { tenant, amount } = params;
  const wallet = await ensureMemberOnChainWallet(tenant.userId);
  const baseMetadata: Prisma.InputJsonObject = {
    note: "Bought Share Capital via FOSA",
    saccoName: tenant.saccoName,
  };

  // Step 1: Atomic FOSA reserve + PENDING SHARE_PURCHASE tx
  const pendingTx = await prisma.$transaction(async (tx) => {
    await reserveFosaFunds(
      tx,
      tenant.userId,
      amount,
      "Insufficient FOSA liquidity to buy shares. Deposit to FOSA or transfer from BOSA first."
    );

    return tx.transaction.create({
      data: {
        userId: tenant.userId,
        saccoId: tenant.saccoId,
        amount,
        type: TransactionType.SHARE_PURCHASE,
        status: TransactionStatus.PENDING,
        fromPublicKey: wallet.stellarPublicKey,
        toPublicKey: tenant.treasuryPublicKey,
        assetCode: "KES",
        metadata: baseMetadata,
      },
    });
  });

  const memoText = buildStellarMemo("SHARES", pendingTx.id.slice(0, 8));

  // Step 2: Unlocked Stellar Horizon settlement (Member Wallet -> SACCO Treasury)
  try {
    const settlement = await executeStellarSettlement({
      fromPublicKey: wallet.stellarPublicKey,
      toPublicKey: tenant.treasuryPublicKey,
      amount,
      memoText,
    });

    // Step 3A: Atomic Share Capital credit + COMPLETED tx
    const [updatedWallet, completedTx] = await prisma.$transaction([
      prisma.memberWallet.update({
        where: { userId: tenant.userId },
        data: { shareCapitalBalance: { increment: amount } },
      }),
      prisma.transaction.update({
        where: { id: pendingTx.id },
        data: {
          status: TransactionStatus.COMPLETED,
          stellarTxHash: settlement.txHash,
          stellarLedger: settlement.ledger,
          stellarMemo: settlement.memo,
          fromPublicKey: settlement.fromPublicKey,
          toPublicKey: settlement.toPublicKey,
          assetCode: settlement.assetCode,
          feeStroops: settlement.feeStroops,
          metadata: {
            ...baseMetadata,
            explorerUrl: settlement.explorerUrl,
          },
        },
      }),
    ]);

    return {
      transaction: completedTx,
      wallet: updatedWallet,
      settlement,
    };
  } catch (error) {
    // Step 3B: Compensating FOSA rollback
    const failureReason =
      error instanceof Error ? error.message : "Stellar share purchase failed";

    await refundReservedFosaAndFailTx({
      userId: tenant.userId,
      transactionId: pendingTx.id,
      amount,
      failureReason,
      errorCode:
        error instanceof StellarSettlementError ? error.txResultCode : null,
      opResultCodes:
        error instanceof StellarSettlementError ? error.opResultCodes : [],
      existingMetadata: baseMetadata,
    });

    if (error instanceof StellarSettlementError) {
      await logStellarFailureTelemetry({
        error,
        saccoId: tenant.saccoId,
        targetEndpoint: "/api/transactions/buy_shares",
        memo: memoText,
        fromPublicKey: wallet.stellarPublicKey,
        toPublicKey: tenant.treasuryPublicKey,
        amount,
      });
    }

    throw error;
  }
}

// ============================================================================
// SUBPHASE 6B: UTILITIES & P2P ECOSYSTEM SETTLEMENT FLOWS
// ============================================================================

export async function lookupSaccoMember(params: {
  tenant: TenantContext;
  identifier: unknown;
}) {
  const { tenant, identifier } = params;
  const cleanEmail =
    typeof identifier === "string" ? identifier.trim().toLowerCase() : "";

  if (!cleanEmail) {
    throw new SettlementValidationError("Identifier is required.", 400);
  }

  const recipient = await prisma.user.findFirst({
    where: {
      email: cleanEmail,
      saccoId: tenant.saccoId,
      role: Role.MEMBER,
    },
    select: {
      id: true,
      name: true,
      email: true,
    },
  });

  if (!recipient) {
    throw new SettlementValidationError(
      "Recipient not found in your SACCO registry.",
      404
    );
  }

  if (recipient.id === tenant.userId) {
    throw new SettlementValidationError(
      "You cannot transfer funds to yourself.",
      400
    );
  }

  return recipient;
}

export async function settleP2pTransfer(params: {
  tenant: TenantContext;
  recipientId: unknown;
  amount: number;
  notes?: unknown;
}) {
  const { tenant, recipientId, amount, notes } = params;
  const cleanRecipientId =
    typeof recipientId === "string" ? recipientId.trim() : "";

  if (!cleanRecipientId) {
    throw new SettlementValidationError("Recipient ID is required.", 400);
  }

  if (cleanRecipientId === tenant.userId) {
    throw new SettlementValidationError(
      "Cannot transfer funds to yourself.",
      400
    );
  }

  const cleanNotes =
    typeof notes === "string" && notes.trim().length > 0 ? notes.trim() : null;

  const recipient = await prisma.user.findFirst({
    where: {
      id: cleanRecipientId,
      saccoId: tenant.saccoId,
      role: Role.MEMBER,
    },
    select: {
      id: true,
      name: true,
      email: true,
      phoneNumber: true,
    },
  });

  if (!recipient) {
    throw new SettlementValidationError(
      "Recipient not found in your SACCO registry.",
      404
    );
  }

  const senderWallet = await ensureMemberOnChainWallet(tenant.userId);
  const recipientWallet = await ensureMemberOnChainWallet(recipient.id);

  const baseOutMetadata: Prisma.InputJsonObject = {
    recipientId: recipient.id,
    recipientName: recipient.name,
    recipientEmail: recipient.email,
    notes: cleanNotes,
    saccoName: tenant.saccoName,
  };

  // Step 1: Fast atomic sender FOSA reserve + PENDING P2P_TRANSFER_OUT
  const pendingOutTx = await prisma.$transaction(async (tx) => {
    await reserveFosaFunds(
      tx,
      tenant.userId,
      amount,
      "Insufficient withdrawable funds for P2P transfer."
    );

    return tx.transaction.create({
      data: {
        userId: tenant.userId,
        saccoId: tenant.saccoId,
        amount,
        type: TransactionType.P2P_TRANSFER_OUT,
        status: TransactionStatus.PENDING,
        fromPublicKey: senderWallet.stellarPublicKey,
        toPublicKey: recipientWallet.stellarPublicKey,
        assetCode: "KES",
        metadata: baseOutMetadata,
      },
    });
  });

  const memoText = buildStellarMemo("P2P", pendingOutTx.id.slice(0, 8));

  // Step 2: Unlocked Stellar Horizon settlement (Sender -> Recipient)
  try {
    const settlement = await executeStellarSettlement({
      fromPublicKey: senderWallet.stellarPublicKey,
      toPublicKey: recipientWallet.stellarPublicKey,
      amount,
      memoText,
    });

    // Step 3A: Atomic dual-entry finalize + recipient FOSA credit
    const [
      updatedRecipientWallet,
      completedOutTx,
      createdInTx,
      updatedSenderWallet,
    ] = await prisma.$transaction([
      prisma.memberWallet.update({
        where: { userId: recipient.id },
        data: { withdrawableBalance: { increment: amount } },
      }),
      prisma.transaction.update({
        where: { id: pendingOutTx.id },
        data: {
          status: TransactionStatus.COMPLETED,
          stellarTxHash: settlement.txHash,
          stellarLedger: settlement.ledger,
          stellarMemo: settlement.memo,
          fromPublicKey: settlement.fromPublicKey,
          toPublicKey: settlement.toPublicKey,
          assetCode: settlement.assetCode,
          feeStroops: settlement.feeStroops,
          metadata: {
            ...baseOutMetadata,
            explorerUrl: settlement.explorerUrl,
          },
        },
      }),
      prisma.transaction.create({
        data: {
          userId: recipient.id,
          saccoId: tenant.saccoId,
          amount,
          type: TransactionType.P2P_TRANSFER_IN,
          status: TransactionStatus.COMPLETED,
          stellarTxHash: settlement.txHash,
          stellarLedger: settlement.ledger,
          stellarMemo: settlement.memo,
          fromPublicKey: settlement.fromPublicKey,
          toPublicKey: settlement.toPublicKey,
          assetCode: settlement.assetCode,
          feeStroops: settlement.feeStroops,
          metadata: {
            senderId: tenant.userId,
            senderName: tenant.name,
            senderEmail: tenant.email,
            notes: cleanNotes,
            linkedTxId: pendingOutTx.id,
            saccoName: tenant.saccoName,
            explorerUrl: settlement.explorerUrl,
          },
        },
      }),
      prisma.memberWallet.findUnique({
        where: { userId: tenant.userId },
        select: { withdrawableBalance: true },
      }),
    ]);

    const senderNewBalance = updatedSenderWallet?.withdrawableBalance ?? 0;

    await Promise.all([
      sendBestEffortSms(
        tenant.phoneNumber,
        `Confirmed. You sent KES ${amount.toFixed(2)} to ${recipient.name} (${tenant.saccoName}). New FOSA balance: KES ${senderNewBalance.toFixed(2)}.`
      ),
      sendBestEffortSms(
        recipient.phoneNumber,
        `You have received KES ${amount.toFixed(2)} from ${tenant.name} via ${tenant.saccoName}. New FOSA balance: KES ${updatedRecipientWallet.withdrawableBalance.toFixed(2)}.`
      ),
    ]);

    return {
      transaction: completedOutTx,
      recipientTransaction: createdInTx,
      recipientWallet: updatedRecipientWallet,
      settlement,
    };
  } catch (error) {
    // Step 3B: Compensating FOSA rollback
    const failureReason =
      error instanceof Error ? error.message : "Stellar P2P transfer failed";

    await refundReservedFosaAndFailTx({
      userId: tenant.userId,
      transactionId: pendingOutTx.id,
      amount,
      failureReason,
      errorCode:
        error instanceof StellarSettlementError ? error.txResultCode : null,
      opResultCodes:
        error instanceof StellarSettlementError ? error.opResultCodes : [],
      existingMetadata: baseOutMetadata,
    });

    if (error instanceof StellarSettlementError) {
      await logStellarFailureTelemetry({
        error,
        saccoId: tenant.saccoId,
        targetEndpoint: "/api/utilities/p2p",
        memo: memoText,
        fromPublicKey: senderWallet.stellarPublicKey,
        toPublicKey: recipientWallet.stellarPublicKey,
        amount,
      });
    }

    throw error;
  }
}

export async function settlePaybillPayment(params: {
  tenant: TenantContext;
  accountIdentifier: unknown;
  amount: number;
  billerCode: unknown;
}) {
  const { tenant, accountIdentifier, amount, billerCode } = params;
  const cleanAccountIdentifier =
    typeof accountIdentifier === "string" ? accountIdentifier.trim() : "";
  const cleanBillerCode =
    typeof billerCode === "string" ? billerCode.trim().toUpperCase() : "";

  if (!cleanAccountIdentifier) {
    throw new SettlementValidationError(
      "Account or meter number is required.",
      400
    );
  }

  if (!cleanBillerCode) {
    throw new SettlementValidationError("Biller code is required.", 400);
  }

  const wallet = await ensureMemberOnChainWallet(tenant.userId);
  const billerUtilitiesPub =
    await getSystemWalletPublicKey("BILLER_UTILITIES");

  const baseMetadata: Prisma.InputJsonObject = {
    accountIdentifier: cleanAccountIdentifier,
    billerCode: cleanBillerCode,
    saccoName: tenant.saccoName,
  };

  // Step 1: Fast atomic FOSA reserve + PENDING UTILITY_PAYMENT
  const pendingTx = await prisma.$transaction(async (tx) => {
    await reserveFosaFunds(
      tx,
      tenant.userId,
      amount,
      "Insufficient withdrawable funds for bill payment."
    );

    return tx.transaction.create({
      data: {
        userId: tenant.userId,
        saccoId: tenant.saccoId,
        amount,
        type: TransactionType.UTILITY_PAYMENT,
        status: TransactionStatus.PENDING,
        fromPublicKey: wallet.stellarPublicKey,
        toPublicKey: billerUtilitiesPub,
        assetCode: "KES",
        metadata: baseMetadata,
      },
    });
  });

  const memoText = buildStellarMemo("BILL", cleanAccountIdentifier);

  // Step 2: Unlocked Stellar Horizon settlement (Member -> BILLER_UTILITIES)
  try {
    const settlement = await executeStellarSettlement({
      fromPublicKey: wallet.stellarPublicKey,
      toPublicKey: billerUtilitiesPub,
      amount,
      memoText,
    });

    const generatedToken =
      cleanBillerCode === "KPLC_PREPAID"
        ? Array.from({ length: 4 }, () =>
            randomInt(0, 10000).toString().padStart(4, "0")
          ).join("-")
        : null;

    // Step 3A: Atomic finalize COMPLETED + read updated balance
    const [completedTx, updatedWallet] = await prisma.$transaction([
      prisma.transaction.update({
        where: { id: pendingTx.id },
        data: {
          status: TransactionStatus.COMPLETED,
          stellarTxHash: settlement.txHash,
          stellarLedger: settlement.ledger,
          stellarMemo: settlement.memo,
          fromPublicKey: settlement.fromPublicKey,
          toPublicKey: settlement.toPublicKey,
          assetCode: settlement.assetCode,
          feeStroops: settlement.feeStroops,
          metadata: {
            ...baseMetadata,
            generatedToken,
            clearedAt: new Date().toISOString(),
            explorerUrl: settlement.explorerUrl,
          },
        },
      }),
      prisma.memberWallet.findUnique({
        where: { userId: tenant.userId },
        select: { withdrawableBalance: true },
      }),
    ]);

    const newBalance = updatedWallet?.withdrawableBalance ?? 0;
    const tokenSegment = generatedToken ? ` Token: ${generatedToken}.` : "";
    await sendBestEffortSms(
      tenant.phoneNumber,
      `${tenant.saccoName}: Your ${cleanBillerCode.replace(/_/g, " ")} bill of KES ${amount.toFixed(2)} for ${cleanAccountIdentifier} has been paid.${tokenSegment} Balance: KES ${newBalance.toFixed(2)}.`
    );

    return {
      transaction: completedTx,
      generatedToken,
      settlement,
    };
  } catch (error) {
    // Step 3B: Compensating FOSA rollback
    const failureReason =
      error instanceof Error ? error.message : "Stellar paybill payment failed";

    await refundReservedFosaAndFailTx({
      userId: tenant.userId,
      transactionId: pendingTx.id,
      amount,
      failureReason,
      errorCode:
        error instanceof StellarSettlementError ? error.txResultCode : null,
      opResultCodes:
        error instanceof StellarSettlementError ? error.opResultCodes : [],
      existingMetadata: baseMetadata,
    });

    if (error instanceof StellarSettlementError) {
      await logStellarFailureTelemetry({
        error,
        saccoId: tenant.saccoId,
        targetEndpoint: "/api/utilities/paybill",
        memo: memoText,
        fromPublicKey: wallet.stellarPublicKey,
        toPublicKey: billerUtilitiesPub,
        amount,
      });
    }

    throw error;
  }
}

export interface AirtimeDispatchResult {
  requestId: string;
  status: string;
}

export type AirtimeDispatcher = (params: {
  apiKey: string;
  username: string;
  phoneNumber: string;
  amount: number;
}) => Promise<AirtimeDispatchResult>;

async function dispatchAfricasTalkingAirtime(params: {
  apiKey: string;
  username: string;
  phoneNumber: string;
  amount: number;
}): Promise<AirtimeDispatchResult> {
  const { apiKey, username, phoneNumber, amount } = params;

  const atResponse = await fetch(
    "https://api.sandbox.africastalking.com/version1/airtime/send",
    {
      method: "POST",
      headers: {
        apiKey,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        username,
        recipients: JSON.stringify([
          { phoneNumber, amount: `KES ${amount}` },
        ]),
      }),
      signal: AbortSignal.timeout(8000),
    }
  );

  if (!atResponse.ok) {
    const errorText = await atResponse.text();
    throw new Error(
      `Africa's Talking HTTP ${atResponse.status}: ${errorText}`
    );
  }

  const atData = (await atResponse.json()) as {
    errorMessage?: string;
    numSent?: number;
    responses?: Array<{
      status?: string;
      requestId?: string;
      errorMessage?: string;
    }>;
  };

  const responseInfo = atData.responses?.[0];
  const topError =
    atData.errorMessage && atData.errorMessage !== "None"
      ? atData.errorMessage
      : null;
  const itemError =
    responseInfo?.errorMessage && responseInfo.errorMessage !== "None"
      ? responseInfo.errorMessage
      : null;
  const statusLower = (responseInfo?.status ?? "").toLowerCase();

  if (
    topError ||
    itemError ||
    statusLower === "failed" ||
    statusLower === "rejected" ||
    (typeof atData.numSent === "number" && atData.numSent === 0)
  ) {
    throw new Error(
      `Africa's Talking rejected airtime dispatch: ${itemError || topError || responseInfo?.status || "numSent=0"}`
    );
  }

  return {
    status: responseInfo?.status || "Sent",
    requestId: responseInfo?.requestId || `ATK-${randomInt(100000, 999999)}`,
  };
}

export async function settleAirtimePurchase(params: {
  tenant: TenantContext;
  phoneNumber: unknown;
  amount: number;
  provider?: unknown;
  dispatchAirtime?: AirtimeDispatcher;
}) {
  const { tenant, phoneNumber, amount, provider, dispatchAirtime } = params;

  const cleanPhone =
    typeof phoneNumber === "string" ? phoneNumber.trim() : "";
  if (!cleanPhone) {
    throw new SettlementValidationError("Phone number is required.", 400);
  }

  const formattedPhone = cleanPhone.startsWith("+")
    ? cleanPhone
    : `+${cleanPhone}`;
  const cleanProvider =
    typeof provider === "string" && provider.trim().length > 0
      ? provider.trim()
      : "AFRICASTALKING";

  // Upfront vendor config guard BEFORE touching DB or Stellar Horizon
  const apiKey = process.env.AFRICAS_TALKING_API_KEY?.trim();
  const username = (process.env.AFRICAS_TALKING_USERNAME || "sandbox").trim();

  if (!apiKey) {
    throw new SettlementValidationError(
      "Africa's Talking API key is not configured.",
      503
    );
  }

  const wallet = await ensureMemberOnChainWallet(tenant.userId);
  const billerAirtimePub = await getSystemWalletPublicKey("BILLER_AIRTIME");

  const baseMetadata: Prisma.InputJsonObject = {
    phoneNumber: formattedPhone,
    provider: cleanProvider,
    saccoName: tenant.saccoName,
  };

  // Step 1: Fast atomic FOSA reserve + PENDING AIRTIME_PURCHASE
  const pendingTx = await prisma.$transaction(async (tx) => {
    await reserveFosaFunds(
      tx,
      tenant.userId,
      amount,
      "Insufficient withdrawable funds for airtime purchase."
    );

    return tx.transaction.create({
      data: {
        userId: tenant.userId,
        saccoId: tenant.saccoId,
        amount,
        type: TransactionType.AIRTIME_PURCHASE,
        status: TransactionStatus.PENDING,
        fromPublicKey: wallet.stellarPublicKey,
        toPublicKey: billerAirtimePub,
        assetCode: "KES",
        metadata: baseMetadata,
      },
    });
  });

  const memoText = buildStellarMemo("AIR", formattedPhone);

  // Step 2: Unlocked Stellar Horizon settlement (Member -> BILLER_AIRTIME)
  let settlement: StellarSettlementResult;
  try {
    settlement = await executeStellarSettlement({
      fromPublicKey: wallet.stellarPublicKey,
      toPublicKey: billerAirtimePub,
      amount,
      memoText,
    });
  } catch (error) {
    const failureReason =
      error instanceof Error
        ? error.message
        : "Stellar airtime settlement failed";

    await refundReservedFosaAndFailTx({
      userId: tenant.userId,
      transactionId: pendingTx.id,
      amount,
      failureReason,
      errorCode:
        error instanceof StellarSettlementError ? error.txResultCode : null,
      opResultCodes:
        error instanceof StellarSettlementError ? error.opResultCodes : [],
      existingMetadata: baseMetadata,
    });

    if (error instanceof StellarSettlementError) {
      await logStellarFailureTelemetry({
        error,
        saccoId: tenant.saccoId,
        targetEndpoint: "/api/utilities/airtime",
        memo: memoText,
        fromPublicKey: wallet.stellarPublicKey,
        toPublicKey: billerAirtimePub,
        amount,
      });
    }

    throw error;
  }

  // Step 3: Call Africa's Talking Airtime API AFTER Horizon succeeded
  const dispatcher = dispatchAirtime ?? dispatchAfricasTalkingAirtime;
  try {
    const vendorResult = await dispatcher({
      apiKey,
      username,
      phoneNumber: formattedPhone,
      amount,
    });

    const completedTx = await prisma.transaction.update({
      where: { id: pendingTx.id },
      data: {
        status: TransactionStatus.COMPLETED,
        stellarTxHash: settlement.txHash,
        stellarLedger: settlement.ledger,
        stellarMemo: settlement.memo,
        fromPublicKey: settlement.fromPublicKey,
        toPublicKey: settlement.toPublicKey,
        assetCode: settlement.assetCode,
        feeStroops: settlement.feeStroops,
        metadata: {
          ...baseMetadata,
          vendorRequestId: vendorResult.requestId,
          vendorStatus: vendorResult.status,
          explorerUrl: settlement.explorerUrl,
        },
      },
    });

    return {
      transaction: completedTx,
      settlement,
      vendorResult,
    };
  } catch (atError) {
    // Two-System Compensating Rollback: refund BILLER_AIRTIME -> Member on-chain
    const atFailureReason =
      atError instanceof Error
        ? atError.message
        : "Africa's Talking airtime dispatch failed";
    const refundMemo = buildStellarMemo("REF-AIR", pendingTx.id.slice(0, 8));

    try {
      const refundSettlement = await executeStellarSettlement({
        fromPublicKey: billerAirtimePub,
        toPublicKey: wallet.stellarPublicKey,
        amount,
        memoText: refundMemo,
      });

      await refundReservedFosaAndFailTx({
        userId: tenant.userId,
        transactionId: pendingTx.id,
        amount,
        failureReason: atFailureReason,
        errorCode: "AT_VENDOR_FAILED_REFUNDED",
        existingMetadata: {
          ...baseMetadata,
          compensated: true,
          originalTxHash: settlement.txHash,
          originalExplorerUrl: settlement.explorerUrl,
          compensationRefundTxHash: refundSettlement.txHash,
          compensationRefundLedger: refundSettlement.ledger,
          compensationRefundMemo: refundSettlement.memo,
          compensationRefundExplorerUrl: refundSettlement.explorerUrl,
        },
      });

      throw new SettlementValidationError(
        `Airtime vendor failed (${atFailureReason}). Your funds have been automatically refunded on-chain.`,
        502,
        {
          compensated: true,
          originalTxHash: settlement.txHash,
          refundTxHash: refundSettlement.txHash,
          refundExplorerUrl: refundSettlement.explorerUrl,
        }
      );
    } catch (refundError) {
      if (refundError instanceof SettlementValidationError) {
        throw refundError;
      }

      const refundReason =
        refundError instanceof Error
          ? refundError.message
          : "Compensating on-chain refund failed";

      // Do NOT credit PostgreSQL withdrawableBalance when on-chain refund failed
      await markPendingTxFailed({
        transactionId: pendingTx.id,
        failureReason: `${atFailureReason}; compensating on-chain refund failed: ${refundReason}`,
        errorCode: "AT_VENDOR_AND_REFUND_FAILED",
        opResultCodes:
          refundError instanceof StellarSettlementError
            ? refundError.opResultCodes
            : [],
        existingMetadata: {
          ...baseMetadata,
          compensated: false,
          needsManualReconciliation: true,
          originalTxHash: settlement.txHash,
          originalExplorerUrl: settlement.explorerUrl,
        },
      });

      if (refundError instanceof StellarSettlementError) {
        await logStellarFailureTelemetry({
          error: refundError,
          saccoId: tenant.saccoId,
          targetEndpoint: "/api/utilities/airtime#compensation",
          memo: refundMemo,
          fromPublicKey: billerAirtimePub,
          toPublicKey: wallet.stellarPublicKey,
          amount,
        });
      }

      throw new SettlementValidationError(
        "Airtime delivery failed and automatic on-chain refund could not complete. Support has been alerted.",
        502,
        {
          compensated: false,
          originalTxHash: settlement.txHash,
        }
      );
    }
  }
}

// ============================================================================
// SUBPHASE 6C: LOANS, GUARANTORS & DIVIDENDS ENGINE
// ============================================================================

export async function applyForLoan(params: {
  tenant: TenantContext;
  amount: number;
  purpose: unknown;
  durationMonths: unknown;
  guarantorEmail: unknown;
}) {
  const { tenant, amount, purpose, durationMonths, guarantorEmail } = params;

  const cleanPurpose =
    typeof purpose === "string" ? purpose.trim() : "";
  if (!cleanPurpose) {
    throw new SettlementValidationError("Loan purpose is required.", 400);
  }

  const parsedDuration =
    typeof durationMonths === "number"
      ? durationMonths
      : typeof durationMonths === "string" && durationMonths.trim().length > 0
        ? Number(durationMonths)
        : Number.NaN;

  if (
    !Number.isInteger(parsedDuration) ||
    parsedDuration < 1 ||
    parsedDuration > 120
  ) {
    throw new SettlementValidationError(
      "Repayment duration must be an integer between 1 and 120 months.",
      400
    );
  }

  const cleanGuarantorEmail =
    typeof guarantorEmail === "string"
      ? guarantorEmail.trim().toLowerCase()
      : "";
  if (!cleanGuarantorEmail) {
    throw new SettlementValidationError(
      "Guarantor email is required.",
      400
    );
  }

  const guarantor = await prisma.user.findFirst({
    where: {
      email: cleanGuarantorEmail,
      saccoId: tenant.saccoId,
      role: Role.MEMBER,
    },
    select: {
      id: true,
      name: true,
      email: true,
    },
  });

  if (!guarantor) {
    throw new SettlementValidationError(
      "Guarantor not found in your SACCO registry.",
      404
    );
  }

  if (guarantor.id === tenant.userId) {
    throw new SettlementValidationError(
      "You cannot guarantee your own loan.",
      400
    );
  }

  return prisma.$transaction(async (tx) => {
    const wallet = await tx.memberWallet.findUnique({
      where: { userId: tenant.userId },
    });

    const unpaidLoans = await tx.loanAccount.findMany({
      where: {
        userId: tenant.userId,
        status: { in: [LoanStatus.ACTIVE, LoanStatus.DEFAULTED] },
      },
      select: { outstandingBalance: true },
    });

    const totalLoanBalance = unpaidLoans.reduce(
      (sum, loan) => sum + loan.outstandingBalance,
      0
    );
    const maxBorrowingPower =
      (wallet?.depositsBalance ?? 0) * 3 - totalLoanBalance;

    if (amount > maxBorrowingPower) {
      throw new SettlementValidationError(
        "Requested amount exceeds your SACCO-defined borrowing power.",
        403
      );
    }

    const application = await tx.loanApplication.create({
      data: {
        userId: tenant.userId,
        requestedAmount: amount,
        purpose: cleanPurpose,
        durationMonths: parsedDuration,
        status: LoanApplicationStatus.PENDING,
      },
    });

    const guarantorRequest = await tx.guarantorRequest.create({
      data: {
        loanApplicationId: application.id,
        guarantorId: guarantor.id,
        guaranteedAmount: amount,
        status: GuarantorStatus.PENDING,
      },
    });

    return { application, guarantorRequest };
  });
}

export async function processGuarantorAction(params: {
  tenant: TenantContext;
  requestId: string;
  action: unknown;
}) {
  const { tenant, requestId, action } = params;
  const actionStr =
    typeof action === "string" ? action.trim().toUpperCase() : "";

  if (actionStr !== "APPROVE" && actionStr !== "REJECT") {
    throw new SettlementValidationError(
      "Invalid action. Expected 'APPROVE' or 'REJECT'.",
      400
    );
  }

  const guarantorReq = await prisma.guarantorRequest.findUnique({
    where: { id: requestId },
    include: {
      loanApplication: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phoneNumber: true,
              saccoId: true,
            },
          },
        },
      },
    },
  });

  if (
    !guarantorReq ||
    guarantorReq.guarantorId !== tenant.userId ||
    guarantorReq.loanApplication.user.saccoId !== tenant.saccoId
  ) {
    throw new SettlementValidationError(
      "Guarantor request not found or unauthorized.",
      404
    );
  }

  if (
    guarantorReq.status !== GuarantorStatus.PENDING ||
    guarantorReq.loanApplication.status !== LoanApplicationStatus.PENDING
  ) {
    throw new SettlementValidationError(
      "This guarantor request has already been processed.",
      409
    );
  }

  if (actionStr === "REJECT") {
    await prisma.$transaction(async (tx) => {
      const rejectedApp = await tx.loanApplication.updateMany({
        where: {
          id: guarantorReq.loanApplicationId,
          status: LoanApplicationStatus.PENDING,
        },
        data: { status: LoanApplicationStatus.REJECTED },
      });

      if (rejectedApp.count === 0) {
        throw new SettlementValidationError(
          "Loan application has already been processed.",
          409
        );
      }

      await tx.guarantorRequest.update({
        where: { id: guarantorReq.id },
        data: { status: GuarantorStatus.REJECTED },
      });
    });

    return { status: "REJECTED" as const };
  }

  // Guarantor Integrity Check: block approval if guarantor has a defaulted loan
  const defaultedCount = await prisma.loanAccount.count({
    where: {
      userId: tenant.userId,
      status: LoanStatus.DEFAULTED,
    },
  });

  if (defaultedCount > 0) {
    throw new SettlementValidationError(
      "Approval Blocked: You have a defaulted loan account. Per SACCO policy, you cannot act as a guarantor until your own debt is cleared.",
      403
    );
  }

  // Step 1: Atomic Two-Phase Claim (PENDING -> REVIEWING) prevents double-approval disbursement
  const claimed = await prisma.loanApplication.updateMany({
    where: {
      id: guarantorReq.loanApplicationId,
      status: LoanApplicationStatus.PENDING,
    },
    data: {
      status: LoanApplicationStatus.REVIEWING,
    },
  });

  if (claimed.count === 0) {
    throw new SettlementValidationError(
      "Loan application is already being processed or has been approved.",
      409
    );
  }

  const borrower = guarantorReq.loanApplication.user;
  const principal =
    Math.round(guarantorReq.loanApplication.requestedAmount * 100) / 100;
  const months = guarantorReq.loanApplication.durationMonths;
  const totalInterest =
    Math.round(principal * 0.12 * (months / 12) * 100) / 100;
  const totalPayable = Math.round((principal + totalInterest) * 100) / 100;
  const memoText = buildStellarMemo(
    "LOAN-DISB",
    guarantorReq.loanApplicationId.slice(0, 8)
  );

  let borrowerPub: string | null = null;

  // Step 2: Unlocked Stellar Horizon Settlement (SACCO Treasury -> Borrower Wallet)
  try {
    const borrowerWallet = await ensureMemberOnChainWallet(borrower.id);
    borrowerPub = borrowerWallet.stellarPublicKey;

    const settlement = await executeStellarSettlement({
      fromPublicKey: tenant.treasuryPublicKey,
      toPublicKey: borrowerWallet.stellarPublicKey,
      amount: principal,
      memoText,
    });

    // Step 3A: Atomic Finalize
    const { createdLoan, disbursementTx } = await prisma.$transaction(
      async (tx) => {
        await tx.guarantorRequest.update({
          where: { id: guarantorReq.id },
          data: { status: GuarantorStatus.APPROVED },
        });

        await tx.loanApplication.update({
          where: { id: guarantorReq.loanApplicationId },
          data: { status: LoanApplicationStatus.APPROVED },
        });

        const loan = await tx.loanAccount.create({
          data: {
            userId: borrower.id,
            principalAmount: principal,
            outstandingBalance: totalPayable,
            status: LoanStatus.ACTIVE,
          },
        });

        await tx.memberWallet.update({
          where: { userId: borrower.id },
          data: { withdrawableBalance: { increment: principal } },
        });

        const txRecord = await tx.transaction.create({
          data: {
            userId: borrower.id,
            saccoId: tenant.saccoId,
            loanAccountId: loan.id,
            amount: principal,
            type: TransactionType.LOAN_DISBURSEMENT,
            status: TransactionStatus.COMPLETED,
            stellarTxHash: settlement.txHash,
            stellarLedger: settlement.ledger,
            stellarMemo: settlement.memo,
            fromPublicKey: settlement.fromPublicKey,
            toPublicKey: settlement.toPublicKey,
            assetCode: settlement.assetCode,
            feeStroops: settlement.feeStroops,
            metadata: {
              loanApplicationId: guarantorReq.loanApplicationId,
              guarantorRequestId: guarantorReq.id,
              guarantorId: tenant.userId,
              durationMonths: months,
              totalPayable,
              saccoName: tenant.saccoName,
              explorerUrl: settlement.explorerUrl,
            },
          },
        });

        return { createdLoan: loan, disbursementTx: txRecord };
      }
    );

    await sendBestEffortSms(
      borrower.phoneNumber,
      `Congratulations! Your ${tenant.saccoName} loan of KES ${principal.toFixed(2)} has been approved and disbursed to your FOSA account. Total payable: KES ${totalPayable.toFixed(2)}.`
    );

    return {
      status: "APPROVED" as const,
      loan: createdLoan,
      transaction: disbursementTx,
      settlement,
    };
  } catch (error) {
    // Step 3B: Revert LoanApplication REVIEWING -> PENDING on Horizon failure
    await prisma.loanApplication.updateMany({
      where: {
        id: guarantorReq.loanApplicationId,
        status: LoanApplicationStatus.REVIEWING,
      },
      data: { status: LoanApplicationStatus.PENDING },
    });

    if (error instanceof StellarSettlementError) {
      await logStellarFailureTelemetry({
        error,
        saccoId: tenant.saccoId,
        targetEndpoint: `/api/loans/guarantors/${requestId}`,
        memo: memoText,
        fromPublicKey: tenant.treasuryPublicKey,
        toPublicKey: borrowerPub ?? "UNPROVISIONED",
        amount: principal,
      });

      throw new SettlementValidationError(
        `Loan disbursement settlement failed: ${error.message}`,
        502,
        {
          txResultCode: error.txResultCode,
          opResultCodes: error.opResultCodes,
        }
      );
    }

    throw new SettlementValidationError(
      error instanceof Error ? error.message : "Loan disbursement failed.",
      502
    );
  }
}

export async function settleGuarantorRepayment(params: {
  tenant: TenantContext;
  loanId: string;
  amount: number;
}) {
  const { tenant, loanId, amount } = params;
  const guarantorWallet = await ensureMemberOnChainWallet(tenant.userId);

  // Step 1: Verify same-SACCO defaulted loan, approved guarantor ownership, overpayment guard + atomic reserve
  const { pendingTx, baseMetadata } = await prisma.$transaction(async (tx) => {
    const loan = await tx.loanAccount.findUnique({
      where: { id: loanId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            saccoId: true,
          },
        },
      },
    });

    if (!loan || loan.user.saccoId !== tenant.saccoId) {
      throw new SettlementValidationError(
        "Loan account not found in your SACCO.",
        404
      );
    }

    if (loan.status !== LoanStatus.DEFAULTED) {
      throw new SettlementValidationError(
        "Loan is not in a DEFAULTED state.",
        400
      );
    }

    const approvedGuarantee = await tx.guarantorRequest.findFirst({
      where: {
        guarantorId: tenant.userId,
        status: GuarantorStatus.APPROVED,
        loanApplication: {
          userId: loan.userId,
        },
      },
      select: { id: true },
    });

    if (!approvedGuarantee) {
      throw new SettlementValidationError(
        "Forbidden: You are not an approved guarantor for this borrower.",
        403
      );
    }

    if (amount > loan.outstandingBalance + 0.005) {
      throw new SettlementValidationError(
        `Repayment amount (KES ${amount.toFixed(2)}) exceeds remaining defaulted loan balance (KES ${loan.outstandingBalance.toFixed(2)}).`,
        400
      );
    }

    await reserveFosaFunds(
      tx,
      tenant.userId,
      amount,
      "Insufficient FOSA liquidity. Please deposit to FOSA first."
    );

    const meta: Prisma.InputJsonObject = {
      isGuarantorRepayment: true,
      borrowerId: loan.userId,
      borrowerName: loan.user.name,
      loanAccountId: loan.id,
      guarantorRequestId: approvedGuarantee.id,
      saccoName: tenant.saccoName,
    };

    const createdTx = await tx.transaction.create({
      data: {
        userId: tenant.userId,
        saccoId: tenant.saccoId,
        loanAccountId: loan.id,
        amount,
        type: TransactionType.LOAN_REPAYMENT,
        status: TransactionStatus.PENDING,
        fromPublicKey: guarantorWallet.stellarPublicKey,
        toPublicKey: tenant.treasuryPublicKey,
        assetCode: "KES",
        metadata: meta,
      },
    });

    return { pendingTx: createdTx, baseMetadata: meta };
  });

  const memoText = buildStellarMemo("GUAR-RPY", loanId.slice(0, 8));

  // Step 2: Unlocked Stellar Horizon Settlement (Guarantor Wallet -> SACCO Treasury)
  try {
    const settlement = await executeStellarSettlement({
      fromPublicKey: guarantorWallet.stellarPublicKey,
      toPublicKey: tenant.treasuryPublicKey,
      amount,
      memoText,
    });

    // Step 3A: Atomic Finalize tx + reduce loan outstanding balance
    const { updatedLoan, completedTx } = await prisma.$transaction(
      async (tx) => {
        const freshLoan = await tx.loanAccount.findUniqueOrThrow({
          where: { id: loanId },
        });
        const rawRemaining = Number(
          (freshLoan.outstandingBalance - amount).toFixed(2)
        );
        const newOutstanding = rawRemaining <= 0.005 ? 0 : rawRemaining;

        const loanAfter = await tx.loanAccount.update({
          where: { id: loanId },
          data: {
            outstandingBalance: newOutstanding,
            status:
              newOutstanding === 0 ? LoanStatus.CLEARED : freshLoan.status,
          },
        });

        const txAfter = await tx.transaction.update({
          where: { id: pendingTx.id },
          data: {
            status: TransactionStatus.COMPLETED,
            stellarTxHash: settlement.txHash,
            stellarLedger: settlement.ledger,
            stellarMemo: settlement.memo,
            fromPublicKey: settlement.fromPublicKey,
            toPublicKey: settlement.toPublicKey,
            assetCode: settlement.assetCode,
            feeStroops: settlement.feeStroops,
            metadata: {
              ...baseMetadata,
              remainingLoanBalance: newOutstanding,
              explorerUrl: settlement.explorerUrl,
            },
          },
        });

        return { updatedLoan: loanAfter, completedTx: txAfter };
      }
    );

    return {
      transaction: completedTx,
      loan: updatedLoan,
      settlement,
    };
  } catch (error) {
    // Step 3B: Compensating FOSA rollback
    const failureReason =
      error instanceof Error
        ? error.message
        : "Stellar guarantor repayment failed";

    await refundReservedFosaAndFailTx({
      userId: tenant.userId,
      transactionId: pendingTx.id,
      amount,
      failureReason,
      errorCode:
        error instanceof StellarSettlementError ? error.txResultCode : null,
      opResultCodes:
        error instanceof StellarSettlementError ? error.opResultCodes : [],
      existingMetadata: baseMetadata,
    });

    if (error instanceof StellarSettlementError) {
      await logStellarFailureTelemetry({
        error,
        saccoId: tenant.saccoId,
        targetEndpoint: `/api/loans/repay-guarantee/${loanId}`,
        memo: memoText,
        fromPublicKey: guarantorWallet.stellarPublicKey,
        toPublicKey: tenant.treasuryPublicKey,
        amount,
      });
    }

    throw error;
  }
}

export async function simulateLoanDefault(params: {
  tenant: TenantContext;
  loanId: string;
}) {
  const { tenant, loanId } = params;
  const updated = await prisma.loanAccount.updateMany({
    where: {
      id: loanId,
      userId: tenant.userId,
      status: LoanStatus.ACTIVE,
      user: { saccoId: tenant.saccoId },
    },
    data: { status: LoanStatus.DEFAULTED },
  });

  if (updated.count === 0) {
    throw new SettlementValidationError(
      "Active loan account not found for your account.",
      404
    );
  }

  return { defaulted: true, loanId };
}

export const ALLOWED_DIVIDEND_PREFERENCES: readonly DividendPreference[] = [
  DividendPreference.REINVEST_SHARES,
  DividendPreference.PAYOUT_STELLAR,
  DividendPreference.DEPOSIT_SAVINGS,
  DividendPreference.PAYOUT_MPESA,
];

export async function updateDividendPreference(params: {
  tenant: TenantContext;
  preference: unknown;
}) {
  const { tenant, preference } = params;
  const prefStr = typeof preference === "string" ? preference.trim() : "";

  if (
    !ALLOWED_DIVIDEND_PREFERENCES.includes(prefStr as DividendPreference)
  ) {
    throw new SettlementValidationError(
      "Invalid preference allocation selected.",
      400
    );
  }

  await ensureMemberOnChainWallet(tenant.userId);

  const updatedWallet = await prisma.memberWallet.update({
    where: { userId: tenant.userId },
    data: { dividendPreference: prefStr as DividendPreference },
  });

  return { preference: updatedWallet.dividendPreference };
}

export async function getTenantDividendHistory(tenant: TenantContext) {
  return prisma.dividendHistory.findMany({
    where: { saccoId: tenant.saccoId },
    orderBy: { financialYear: "asc" },
  });
}

export async function getTenantDividendProjection(tenant: TenantContext) {
  const wallet = await ensureMemberOnChainWallet(tenant.userId);
  const latestHistory = await prisma.dividendHistory.findFirst({
    where: { saccoId: tenant.saccoId },
    orderBy: { financialYear: "desc" },
  });

  if (!latestHistory) {
    throw new SettlementValidationError(
      "No dividend rates declared yet for your SACCO.",
      404
    );
  }

  const projectedShareDividend =
    wallet.shareCapitalBalance * latestHistory.shareCapitalRate;
  const projectedDepositInterest =
    wallet.depositsBalance * latestHistory.depositInterestRate;
  const totalPayout = projectedShareDividend + projectedDepositInterest;

  return {
    wallet,
    latestRates: latestHistory,
    projectedShareDividend,
    projectedDepositInterest,
    totalPayout,
    currentPreference: wallet.dividendPreference,
  };
}

// ============================================================================
// SUBPHASE 6D: ADMIN DISPUTE REFUND & DPA 2019 DATA EXPORT
// ============================================================================

function parseMetadataObject(
  raw: Prisma.JsonValue | null
): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  if (typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return {};
}

export async function settleAdminMemberRefund(params: {
  tenant: TenantContext;
  memberId: string;
  transactionId: unknown;
  reason: unknown;
  ticketId?: unknown;
}) {
  const { tenant, memberId, transactionId, reason, ticketId } = params;

  const cleanTransactionId =
    typeof transactionId === "string" ? transactionId.trim() : "";
  const cleanReason = typeof reason === "string" ? reason.trim() : "";
  const cleanTicketId =
    typeof ticketId === "string" && ticketId.trim().length > 0
      ? ticketId.trim()
      : null;

  if (!cleanTransactionId || !cleanReason) {
    throw new SettlementValidationError(
      "Transaction ID and reason are required.",
      400
    );
  }

  // Step 1: Atomic Tenant Verification + Row Lock + refundInProgress flag
  const { targetMember, originalTx, currentMeta } = await prisma.$transaction(
    async (tx) => {
      const member = await tx.user.findFirst({
        where: {
          id: memberId,
          saccoId: tenant.saccoId,
          role: Role.MEMBER,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phoneNumber: true,
        },
      });

      if (!member) {
        throw new SettlementValidationError(
          "Member not found in your SACCO.",
          404
        );
      }

      // Row-level lock prevents concurrent double-refund race conditions
      await tx.$queryRaw`SELECT "id" FROM "Transaction" WHERE "id" = ${cleanTransactionId} AND "userId" = ${member.id} AND "saccoId" = ${tenant.saccoId} FOR UPDATE`;

      const existingTx = await tx.transaction.findFirst({
        where: {
          id: cleanTransactionId,
          userId: member.id,
          saccoId: tenant.saccoId,
        },
      });

      if (!existingTx) {
        throw new SettlementValidationError(
          "Transaction not found or does not belong to this member.",
          404
        );
      }

      if (existingTx.status === TransactionStatus.PENDING) {
        throw new SettlementValidationError(
          "Cannot refund a pending transaction.",
          400
        );
      }

      if (existingTx.type === TransactionType.REFUND) {
        throw new SettlementValidationError(
          "Cannot refund a refund transaction.",
          400
        );
      }

      const meta = parseMetadataObject(existingTx.metadata);

      if (Boolean(meta.refunded)) {
        throw new SettlementValidationError(
          "This transaction has already been refunded.",
          400
        );
      }

      if (Boolean(meta.refundInProgress)) {
        throw new SettlementValidationError(
          "A refund for this transaction is already in progress.",
          409
        );
      }

      await tx.transaction.update({
        where: { id: existingTx.id },
        data: {
          metadata: {
            ...meta,
            refundInProgress: true,
          } as Prisma.InputJsonObject,
        },
      });

      return { targetMember: member, originalTx: existingTx, currentMeta: meta };
    }
  );

  const refundAmount = Math.round(originalTx.amount * 100) / 100;
  const memoText = buildStellarMemo("REFUND", originalTx.id.slice(0, 8));
  let memberPub: string | null = null;

  // Step 2: Unlocked Stellar Horizon Settlement (SACCO Treasury -> Member Wallet)
  try {
    const memberWallet = await ensureMemberOnChainWallet(targetMember.id);
    memberPub = memberWallet.stellarPublicKey;

    const settlement = await executeStellarSettlement({
      fromPublicKey: tenant.treasuryPublicKey,
      toPublicKey: memberWallet.stellarPublicKey,
      amount: refundAmount,
      memoText,
    });

    // Step 3A: Atomic DB Finalize (REFUND tx + FOSA credit + mark original refunded + TicketActivity proof)
    const { refundTx, linkedTicketId, ticketActivity } =
      await prisma.$transaction(async (tx) => {
        const createdRefundTx = await tx.transaction.create({
          data: {
            userId: targetMember.id,
            saccoId: tenant.saccoId,
            amount: refundAmount,
            type: TransactionType.REFUND,
            status: TransactionStatus.COMPLETED,
            stellarTxHash: settlement.txHash,
            stellarLedger: settlement.ledger,
            stellarMemo: settlement.memo,
            fromPublicKey: settlement.fromPublicKey,
            toPublicKey: settlement.toPublicKey,
            assetCode: settlement.assetCode,
            feeStroops: settlement.feeStroops,
            metadata: {
              refundOf: originalTx.id,
              reason: cleanReason,
              refundedBy: tenant.userId,
              refundedByName: tenant.name,
              isRefund: true,
              saccoName: tenant.saccoName,
              explorerUrl: settlement.explorerUrl,
            },
          },
        });

        await tx.memberWallet.update({
          where: { userId: targetMember.id },
          data: { withdrawableBalance: { increment: refundAmount } },
        });

        await tx.transaction.update({
          where: { id: originalTx.id },
          data: {
            metadata: {
              ...currentMeta,
              refunded: true,
              refundInProgress: false,
              refundTransactionId: createdRefundTx.id,
              refundTxHash: settlement.txHash,
              refundExplorerUrl: settlement.explorerUrl,
              refundedAt: new Date().toISOString(),
            } as Prisma.InputJsonObject,
          },
        });

        let resolvedTicketId: string | null = null;
        if (cleanTicketId) {
          const explicitTicket = await tx.ticket.findFirst({
            where: {
              id: cleanTicketId,
              saccoId: tenant.saccoId,
              memberId: targetMember.id,
              status: { in: [TicketStatus.OPEN, TicketStatus.IN_PROGRESS] },
            },
            select: { id: true },
          });
          resolvedTicketId = explicitTicket?.id ?? null;
        } else {
          const openTickets = await tx.ticket.findMany({
            where: {
              saccoId: tenant.saccoId,
              memberId: targetMember.id,
              status: { in: [TicketStatus.OPEN, TicketStatus.IN_PROGRESS] },
            },
            select: { id: true, metadata: true },
            orderBy: { createdAt: "desc" },
          });

          const matched = openTickets.find((t) => {
            const tMeta = parseMetadataObject(t.metadata);
            if (tMeta.transactionId === originalTx.id) return true;
            if (
              Array.isArray(tMeta.escalatedTransactionIds) &&
              tMeta.escalatedTransactionIds.includes(originalTx.id)
            ) {
              return true;
            }
            return false;
          });
          resolvedTicketId = matched?.id ?? null;
        }

        let createdActivity = null;
        if (resolvedTicketId) {
          createdActivity = await tx.ticketActivity.create({
            data: {
              ticketId: resolvedTicketId,
              userId: tenant.userId,
              type: ActivityType.SYSTEM_ALERT,
              isPublic: true,
              content: `Admin Refund Settled on Stellar: KES ${refundAmount.toFixed(2)} refunded to member FOSA wallet for transaction ${originalTx.id}. Reason: ${cleanReason}. Tx Hash: ${settlement.txHash} | Proof: ${settlement.explorerUrl}`,
            },
          });
        }

        return {
          refundTx: createdRefundTx,
          linkedTicketId: resolvedTicketId,
          ticketActivity: createdActivity,
        };
      });

    await sendBestEffortSms(
      targetMember.phoneNumber,
      `${tenant.saccoName}: A refund of KES ${refundAmount.toFixed(2)} has been credited to your FOSA wallet. Ref: ${settlement.txHash.slice(0, 12)}.`
    );

    return {
      refundTx,
      linkedTicketId,
      ticketActivity,
      settlement,
    };
  } catch (error) {
    // Step 3B: Clear in-progress lock on Horizon failure
    await prisma.transaction.update({
      where: { id: originalTx.id },
      data: {
        metadata: {
          ...currentMeta,
          refundInProgress: false,
        } as Prisma.InputJsonObject,
      },
    });

    if (error instanceof StellarSettlementError) {
      await logStellarFailureTelemetry({
        error,
        saccoId: tenant.saccoId,
        targetEndpoint: `/api/admin/members/${memberId}/refund`,
        memo: memoText,
        fromPublicKey: tenant.treasuryPublicKey,
        toPublicKey: memberPub ?? "UNPROVISIONED",
        amount: refundAmount,
      });

      throw new SettlementValidationError(
        `Admin refund settlement failed: ${error.message}`,
        502,
        {
          txResultCode: error.txResultCode,
          opResultCodes: error.opResultCodes,
        }
      );
    }

    throw new SettlementValidationError(
      error instanceof Error
        ? error.message
        : "Admin refund settlement failed.",
      502
    );
  }
}

export async function buildMemberDpaExport(tenant: TenantContext) {
  const [profile, wallet, transactions, loans, guarantorActivities] =
    await Promise.all([
      prisma.user.findFirst({
        where: {
          id: tenant.userId,
          saccoId: tenant.saccoId,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phoneNumber: true,
          role: true,
          saccoId: true,
        },
      }),
      prisma.memberWallet.findUnique({
        where: { userId: tenant.userId },
        select: {
          id: true,
          userId: true,
          stellarPublicKey: true,
          stellarAccountActive: true,
          depositsBalance: true,
          shareCapitalBalance: true,
          withdrawableBalance: true,
          dividendPreference: true,
          updatedAt: true,
        },
      }),
      prisma.transaction.findMany({
        where: {
          userId: tenant.userId,
          saccoId: tenant.saccoId,
        },
        orderBy: { timestamp: "desc" },
      }),
      prisma.loanAccount.findMany({
        where: {
          userId: tenant.userId,
          user: { saccoId: tenant.saccoId },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.guarantorRequest.findMany({
        where: {
          guarantorId: tenant.userId,
          loanApplication: { user: { saccoId: tenant.saccoId } },
        },
        include: {
          loanApplication: {
            select: {
              requestedAmount: true,
              purpose: true,
              status: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

  return {
    complianceMeta: {
      generatedAt: new Date().toISOString(),
      actReference:
        "Kenya Data Protection Act (2019) - Data Portability Request",
      dataSubjectId: tenant.userId,
      saccoId: tenant.saccoId,
      saccoName: tenant.saccoName,
      saccoSlug: tenant.saccoSlug,
    },
    personalInformation: profile,
    financialData: {
      walletBalance: wallet,
      transactionLedger: transactions,
      loanHistory: loans,
      guarantorCommitments: guarantorActivities,
    },
  };
}
