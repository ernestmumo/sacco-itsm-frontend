import { NextRequest, NextResponse } from "next/server";
import {
  type DepositBucket,
  parsePositiveAmount,
  settleDeposit,
  settleLoanRepayment,
  settleWithdrawal,
  toSettlementErrorResponse,
} from "@/lib/settlement";
import { getTenantContext, toTenantErrorResponse } from "@/lib/tenant";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ type: string }> }
) {
  try {
    const tenant = await getTenantContext("MEMBER");
    const { type } = await params;
    const typeStr = type.trim().toUpperCase();

    if (!["DEPOSIT", "WITHDRAW", "REPAY"].includes(typeStr)) {
      return NextResponse.json(
        { error: "Invalid transaction type" },
        { status: 400 }
      );
    }

    const body = (await req.json()) as {
      amount?: unknown;
      destinationBucket?: unknown;
      loanAccountId?: unknown;
    };

    const amount = parsePositiveAmount(body.amount);

    if (typeStr === "DEPOSIT") {
      let destinationBucket: DepositBucket = "FOSA";
      if (body.destinationBucket !== undefined) {
        const rawBucket = String(body.destinationBucket).trim().toUpperCase();
        if (rawBucket !== "FOSA" && rawBucket !== "BOSA") {
          return NextResponse.json(
            { error: "destinationBucket must be 'FOSA' or 'BOSA'." },
            { status: 400 }
          );
        }
        destinationBucket = rawBucket;
      }

      const result = await settleDeposit({
        tenant,
        amount,
        destinationBucket,
      });

      return NextResponse.json({
        success: true,
        transactionId: result.transaction.id,
        transaction: result.transaction,
        stellarTxHash: result.settlement.txHash,
        explorerUrl: result.settlement.explorerUrl,
        message: `Deposited KES ${amount.toFixed(2)} to your ${destinationBucket} account via Stellar instant settlement.`,
      });
    }

    if (typeStr === "WITHDRAW") {
      const result = await settleWithdrawal({ tenant, amount });

      return NextResponse.json({
        success: true,
        transactionId: result.transaction.id,
        transaction: result.transaction,
        stellarTxHash: result.settlement.txHash,
        explorerUrl: result.settlement.explorerUrl,
        message: `Successfully withdrew KES ${amount.toFixed(2)} via Stellar instant settlement.`,
      });
    }

    // REPAY
    const loanAccountId =
      typeof body.loanAccountId === "string" && body.loanAccountId.trim()
        ? body.loanAccountId.trim()
        : undefined;

    const result = await settleLoanRepayment({
      tenant,
      amount,
      loanAccountId,
    });

    return NextResponse.json({
      success: true,
      transactionId: result.transaction.id,
      transaction: result.transaction,
      loan: result.loan,
      stellarTxHash: result.settlement.txHash,
      explorerUrl: result.settlement.explorerUrl,
      message: `Loan repayment of KES ${amount.toFixed(2)} settled. Remaining balance: KES ${result.loan.outstandingBalance.toFixed(2)}.`,
    });
  } catch (error: unknown) {
    const tenantErr = toTenantErrorResponse(error);
    if (tenantErr) return tenantErr;

    const settlementErr = toSettlementErrorResponse(error);
    if (settlementErr) return settlementErr;

    console.error("Transaction API Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
