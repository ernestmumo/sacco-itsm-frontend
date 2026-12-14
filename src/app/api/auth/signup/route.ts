import { NextResponse } from "next/server";
import {
  DividendPreference,
  Prisma,
  Role,
  TransactionStatus,
  TransactionType,
} from "@prisma/client";
import { Keypair } from "@stellar/stellar-sdk";
import bcrypt from "bcryptjs";
import { encryptStellarSecret } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import {
  buildStellarMemo,
  getSystemWalletPublicKey,
  reclaimOrphanedStellarWallet,
  reconcileOrProvisionWallet,
} from "@/lib/vendors/stellar";

const KENYA_E164_REGEX = /^\+254[17]\d{8}$/;
const OPENING_FOSA_KES = 5000.0;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name?: unknown;
      email?: unknown;
      password?: unknown;
      phoneNumber?: unknown;
      saccoId?: unknown;
    };

    const cleanName = typeof body.name === "string" ? body.name.trim() : "";
    const cleanEmail =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const cleanPhone =
      typeof body.phoneNumber === "string" ? body.phoneNumber.trim() : "";
    const cleanSaccoId =
      typeof body.saccoId === "string" ? body.saccoId.trim() : "";

    // =========================================================================
    // STEP 1: PRE-FLIGHT INPUT & DB VALIDATION (ZERO WRITES, ZERO HORIZON CALLS)
    // =========================================================================
    if (!cleanName || !cleanEmail || !password || !cleanPhone || !cleanSaccoId) {
      return NextResponse.json(
        {
          error:
            "Name, email, password, phone number, and SACCO selection are required.",
        },
        { status: 400 }
      );
    }

    if (cleanName.length < 2) {
      return NextResponse.json(
        { error: "Full name must be at least 2 characters long." },
        { status: 400 }
      );
    }

    if (!cleanEmail.includes("@") || !cleanEmail.includes(".")) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    if (!KENYA_E164_REGEX.test(cleanPhone)) {
      return NextResponse.json(
        {
          error:
            "Phone number must be a valid Kenyan E.164 number (e.g. +2547XXXXXXXX or +2541XXXXXXXX).",
        },
        { status: 400 }
      );
    }

    const sacco = await prisma.sacco.findFirst({
      where: { id: cleanSaccoId, isActive: true },
      select: { id: true, name: true, slug: true },
    });

    if (!sacco) {
      return NextResponse.json(
        { error: "Selected SACCO workspace is invalid or inactive." },
        { status: 400 }
      );
    }

    // Check BOTH unique constraints (email AND phoneNumber) BEFORE touching Horizon
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email: cleanEmail }, { phoneNumber: cleanPhone }],
      },
      select: { email: true, phoneNumber: true },
    });

    if (existingUser) {
      const conflictField =
        existingUser.email === cleanEmail ? "email" : "phone number";
      return NextResponse.json(
        { error: `An account with this ${conflictField} already exists.` },
        { status: 409 }
      );
    }

    const [hashedPassword, issuerPublicKey] = await Promise.all([
      bcrypt.hash(password, 10),
      getSystemWalletPublicKey("KES_ISSUER"),
    ]);

    // =========================================================================
    // STEP 2: IN-MEMORY ON-CHAIN PROVISIONING (ZERO DB WRITES YET)
    // =========================================================================
    const kp = Keypair.random();
    const publicKey = kp.publicKey();
    const handle = cleanEmail.split("@")[0] || "member";

    let reconcile: Awaited<ReturnType<typeof reconcileOrProvisionWallet>>;
    try {
      reconcile = await reconcileOrProvisionWallet({
        publicKey,
        keypair: kp,
        targetKesBalance: OPENING_FOSA_KES,
        memoText: buildStellarMemo("GENESIS", handle),
      });
    } catch (horizonError) {
      console.error("❌ Stellar onboarding failed during signup:", horizonError);
      return NextResponse.json(
        {
          error:
            "Unable to provision your settlement wallet on Stellar right now. Please try again shortly.",
        },
        { status: 503 }
      );
    }

    // =========================================================================
    // STEP 3: ATOMIC 4-ROW POSTGRESQL COMMIT (CustodialSecret + User + Wallet + Tx)
    // =========================================================================
    try {
      const newUser = await prisma.$transaction(async (tx) => {
        await tx.custodialSecret.create({
          data: {
            stellarPublicKey: publicKey,
            secretKeyEncrypted: encryptStellarSecret(kp.secret()),
            ownerType: "MEMBER",
          },
        });

        const createdUser = await tx.user.create({
          data: {
            name: cleanName,
            email: cleanEmail,
            password: hashedPassword,
            phoneNumber: cleanPhone,
            role: Role.MEMBER,
            saccoId: sacco.id,
          },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            saccoId: true,
          },
        });

        await tx.memberWallet.create({
          data: {
            userId: createdUser.id,
            stellarPublicKey: publicKey,
            stellarAccountActive: true,
            withdrawableBalance: OPENING_FOSA_KES,
            depositsBalance: 0.0,
            shareCapitalBalance: 1000.0,
            dividendPreference: DividendPreference.PAYOUT_STELLAR,
          },
        });

        await tx.transaction.create({
          data: {
            userId: createdUser.id,
            saccoId: sacco.id,
            type: TransactionType.DEPOSIT,
            amount: OPENING_FOSA_KES,
            status: TransactionStatus.COMPLETED,
            stellarTxHash: reconcile.txHash,
            stellarLedger: reconcile.ledger,
            stellarMemo: "GENESIS-FOSA",
            fromPublicKey: issuerPublicKey,
            toPublicKey: publicKey,
            assetCode: "KES",
            feeStroops: reconcile.feeStroops,
            metadata: {
              bucket: "FOSA",
              source: "STELLAR_GENESIS_SIGNUP",
            },
          },
        });

        return createdUser;
      });

      return NextResponse.json(
        {
          success: true,
          user: {
            id: newUser.id,
            name: newUser.name,
            email: newUser.email,
            role: newUser.role,
            saccoId: newUser.saccoId,
            saccoName: sacco.name,
            saccoSlug: sacco.slug,
            stellarPublicKey: publicKey,
            genesisTxHash: reconcile.txHash,
            explorerUrl: reconcile.explorerUrl,
          },
        },
        { status: 201 }
      );
    } catch (dbError) {
      // =======================================================================
      // STEP 4: POST-HORIZON DB ROLLBACK COMPENSATION (AccountMerge Reclaim)
      // =======================================================================
      await reclaimOrphanedStellarWallet(kp);

      if (
        dbError instanceof Prisma.PrismaClientKnownRequestError &&
        dbError.code === "P2002"
      ) {
        return NextResponse.json(
          {
            error:
              "An account with this email or phone number already exists.",
          },
          { status: 409 }
        );
      }

      console.error("❌ Signup DB commit failed (reclaim executed):", dbError);
      return NextResponse.json(
        { error: "Failed to finalize account creation. Please try again." },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error("Signup error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
