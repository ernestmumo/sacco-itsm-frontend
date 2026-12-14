import { DividendPreference, type MemberWallet } from "@prisma/client";
import { Keypair } from "@stellar/stellar-sdk";
import { encryptStellarSecret } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import {
  buildStellarMemo,
  loadCustodialKeypair,
  reclaimOrphanedStellarWallet,
  reconcileOrProvisionWallet,
} from "@/lib/vendors/stellar";

export type MemberWalletWithStellar = MemberWallet & {
  stellarPublicKey: string;
  stellarAccountActive: true;
};

const WALLET_RACE_SENTINEL = "WALLET_ALREADY_PROVISIONED_RACE";
const DEFAULT_OPENING_FOSA_KES = 5000.0;

// HMR-safe per-userId concurrency lock (prevents double-tab / StrictMode double provisioning)
const globalForMemberWallets = globalThis as unknown as {
  memberWalletLocks: Map<string, Promise<unknown>> | undefined;
};

const memberWalletLocks: Map<string, Promise<unknown>> =
  globalForMemberWallets.memberWalletLocks ??
  new Map<string, Promise<unknown>>();

if (process.env.NODE_ENV !== "production") {
  globalForMemberWallets.memberWalletLocks = memberWalletLocks;
}

async function withMemberWalletLock<T>(
  userId: string,
  fn: () => Promise<T>
): Promise<T> {
  const previous = memberWalletLocks.get(userId) ?? Promise.resolve();
  const runPromise = previous.catch(() => undefined).then(() => fn());
  const tailPromise = runPromise.then(
    () => undefined,
    () => undefined
  );
  memberWalletLocks.set(userId, tailPromise);

  try {
    return await runPromise;
  } finally {
    if (memberWalletLocks.get(userId) === tailPromise) {
      memberWalletLocks.delete(userId);
    }
  }
}

function assertActiveStellarWallet(
  wallet: MemberWallet
): MemberWalletWithStellar {
  if (!wallet.stellarPublicKey || !wallet.stellarAccountActive) {
    throw new Error(
      `MemberWallet for user ${wallet.userId} does not have an active Stellar account.`
    );
  }
  return wallet as MemberWalletWithStellar;
}

export async function ensureMemberOnChainWallet(
  userId: string
): Promise<MemberWalletWithStellar> {
  return withMemberWalletLock(userId, async () => {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        saccoId: true,
        memberWallet: true,
      },
    });

    if (!user) {
      throw new Error(`Member user ${userId} not found.`);
    }

    if (user.role !== "MEMBER") {
      throw new Error(
        `Only MEMBER accounts can hold a custodial MemberWallet (found ${user.role}).`
      );
    }

    const existingWallet = user.memberWallet;

    // Fast path: wallet already provisioned and active on-chain
    if (
      existingWallet?.stellarPublicKey &&
      existingWallet.stellarAccountActive
    ) {
      return assertActiveStellarWallet(existingWallet);
    }

    // Repair path: wallet has a public key stored but stellarAccountActive is false
    if (existingWallet?.stellarPublicKey) {
      const publicKey = existingWallet.stellarPublicKey;
      const keypair = await loadCustodialKeypair(publicKey);
      const targetKesBalance = Math.max(existingWallet.withdrawableBalance, 0);

      await reconcileOrProvisionWallet({
        publicKey,
        keypair,
        targetKesBalance,
        memoText: buildStellarMemo("REPAIR", userId.slice(0, 8)),
      });

      const repaired = await prisma.memberWallet.update({
        where: { id: existingWallet.id },
        data: { stellarAccountActive: true },
      });

      return assertActiveStellarWallet(repaired);
    }

    // Provision path: missing MemberWallet or legacy wallet with stellarPublicKey === null
    // Catch-8 strict order: Horizon FIRST in RAM -> Atomic DB commit -> AccountMerge on DB error
    const targetKesBalance = existingWallet
      ? Math.max(existingWallet.withdrawableBalance, 0)
      : DEFAULT_OPENING_FOSA_KES;

    const kp = Keypair.random();
    const publicKey = kp.publicKey();

    await reconcileOrProvisionWallet({
      publicKey,
      keypair: kp,
      targetKesBalance,
      memoText: buildStellarMemo("LAZY-WAL", userId.slice(0, 8)),
    });

    try {
      const committedWallet = await prisma.$transaction(async (tx) => {
        await tx.custodialSecret.create({
          data: {
            stellarPublicKey: publicKey,
            secretKeyEncrypted: encryptStellarSecret(kp.secret()),
            ownerType: "MEMBER",
          },
        });

        if (!existingWallet) {
          return tx.memberWallet.create({
            data: {
              userId,
              stellarPublicKey: publicKey,
              stellarAccountActive: true,
              withdrawableBalance: targetKesBalance,
              depositsBalance: 0.0,
              shareCapitalBalance: 1000.0,
              dividendPreference: DividendPreference.PAYOUT_STELLAR,
            },
          });
        }

        const updated = await tx.memberWallet.updateMany({
          where: {
            userId,
            stellarPublicKey: null,
          },
          data: {
            stellarPublicKey: publicKey,
            stellarAccountActive: true,
          },
        });

        if (updated.count === 0) {
          throw new Error(WALLET_RACE_SENTINEL);
        }

        return tx.memberWallet.findUniqueOrThrow({ where: { userId } });
      });

      return assertActiveStellarWallet(committedWallet);
    } catch (dbError) {
      // Compensating on-chain rollback: reclaim KES + 3.0 XLM reserve back to KES_ISSUER
      await reclaimOrphanedStellarWallet(kp);

      if (
        dbError instanceof Error &&
        dbError.message === WALLET_RACE_SENTINEL
      ) {
        const winningWallet = await prisma.memberWallet.findUniqueOrThrow({
          where: { userId },
        });
        return assertActiveStellarWallet(winningWallet);
      }

      throw dbError;
    }
  });
}
