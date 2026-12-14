import {
  ComplianceReportStatus,
  DividendPreference,
  Role,
  TicketSeverity,
  TicketStatus,
  TransactionStatus,
  TransactionType,
  VendorStatus,
} from "@prisma/client";
import { Keypair } from "@stellar/stellar-sdk";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { encryptStellarSecret } from "@/lib/crypto";
import {
  SystemWalletSlug,
  buildStellarMemo,
  clearKesAssetCache,
  getExplorerAccountUrl,
  loadCustodialKeypair,
  reclaimOrphanedStellarWallet,
  reconcileOrProvisionWallet,
} from "@/lib/vendors/stellar";

async function ensureSystemWallet(params: {
  slug: SystemWalletSlug;
  label: string;
  targetKesBalance: number;
  isIssuer?: boolean;
}) {
  const { slug, label, targetKesBalance, isIssuer = false } = params;
  const existing = await prisma.systemWallet.findUnique({ where: { slug } });
  const memoText = buildStellarMemo("SEED", slug.slice(0, 12));

  if (existing) {
    const keypair = await loadCustodialKeypair(existing.stellarPublicKey);
    const reconcileResult = await reconcileOrProvisionWallet({
      publicKey: existing.stellarPublicKey,
      keypair,
      targetKesBalance,
      isIssuer,
      memoText,
    });

    const wallet =
      existing.label !== label
        ? await prisma.systemWallet.update({
            where: { slug },
            data: { label },
          })
        : existing;

    console.log(
      `  • SystemWallet [${slug}] ${wallet.stellarPublicKey.slice(0, 8)}… → ${reconcileResult.action}`
    );
    return { wallet, keypair, reconcileResult };
  }

  const keypair = Keypair.random();
  const publicKey = keypair.publicKey();

  const reconcileResult = await reconcileOrProvisionWallet({
    publicKey,
    keypair,
    targetKesBalance,
    isIssuer,
    memoText,
  });

  try {
    const wallet = await prisma.$transaction(async (tx) => {
      await tx.custodialSecret.create({
        data: {
          stellarPublicKey: publicKey,
          secretKeyEncrypted: encryptStellarSecret(keypair.secret()),
          ownerType: "SYSTEM",
        },
      });

      return tx.systemWallet.create({
        data: {
          slug,
          label,
          stellarPublicKey: publicKey,
        },
      });
    });

    console.log(
      `  • SystemWallet [${slug}] ${publicKey.slice(0, 8)}… → ${reconcileResult.action} (${getExplorerAccountUrl(publicKey)})`
    );
    return { wallet, keypair, reconcileResult };
  } catch (dbError) {
    if (!isIssuer) {
      await reclaimOrphanedStellarWallet(keypair);
    }
    throw dbError;
  }
}

async function ensureSaccoTenant(params: {
  name: string;
  slug: string;
  treasuryTargetKes: number;
}) {
  const { name, slug, treasuryTargetKes } = params;
  const existing = await prisma.sacco.findUnique({ where: { slug } });
  const memoText = buildStellarMemo("TREASURY", slug.slice(0, 12));

  if (existing) {
    const keypair = await loadCustodialKeypair(existing.stellarPublicKey);
    const reconcileResult = await reconcileOrProvisionWallet({
      publicKey: existing.stellarPublicKey,
      keypair,
      targetKesBalance: treasuryTargetKes,
      memoText,
    });

    const sacco =
      existing.name !== name || !existing.isActive
        ? await prisma.sacco.update({
            where: { slug },
            data: { name, isActive: true },
          })
        : existing;

    console.log(
      `  • SACCO [${slug}] ${sacco.stellarPublicKey.slice(0, 8)}… → ${reconcileResult.action}`
    );
    return { sacco, keypair, reconcileResult };
  }

  const keypair = Keypair.random();
  const publicKey = keypair.publicKey();

  const reconcileResult = await reconcileOrProvisionWallet({
    publicKey,
    keypair,
    targetKesBalance: treasuryTargetKes,
    memoText,
  });

  try {
    const sacco = await prisma.$transaction(async (tx) => {
      await tx.custodialSecret.create({
        data: {
          stellarPublicKey: publicKey,
          secretKeyEncrypted: encryptStellarSecret(keypair.secret()),
          ownerType: "SACCO_TREASURY",
        },
      });

      return tx.sacco.create({
        data: {
          name,
          slug,
          stellarPublicKey: publicKey,
          isActive: true,
        },
      });
    });

    console.log(
      `  • SACCO [${slug}] ${publicKey.slice(0, 8)}… → ${reconcileResult.action} (${getExplorerAccountUrl(publicKey)})`
    );
    return { sacco, keypair, reconcileResult };
  } catch (dbError) {
    await reclaimOrphanedStellarWallet(keypair);
    throw dbError;
  }
}

async function ensureSeedMember(params: {
  name: string;
  email: string;
  phoneNumber: string;
  passwordHash: string;
  saccoId: string;
  issuerPublicKey: string;
  withdrawableBalance: number;
  depositsBalance: number;
  shareCapitalBalance: number;
}) {
  const {
    name,
    email,
    phoneNumber,
    passwordHash,
    saccoId,
    issuerPublicKey,
    withdrawableBalance,
    depositsBalance,
    shareCapitalBalance,
  } = params;

  const handle = email.split("@")[0];
  const existing = await prisma.user.findUnique({
    where: { email },
    include: { memberWallet: true },
  });

  if (existing && existing.memberWallet?.stellarPublicKey) {
    const publicKey = existing.memberWallet.stellarPublicKey;
    const keypair = await loadCustodialKeypair(publicKey);
    const reconcileResult = await reconcileOrProvisionWallet({
      publicKey,
      keypair,
      targetKesBalance: withdrawableBalance,
      memoText: buildStellarMemo("SEED-MBR", handle),
    });

    if (!existing.memberWallet.stellarAccountActive) {
      await prisma.memberWallet.update({
        where: { id: existing.memberWallet.id },
        data: { stellarAccountActive: true },
      });
    }

    console.log(
      `  • Demo Member [${email}] ${publicKey.slice(0, 8)}… → ${reconcileResult.action}`
    );
    return { user: existing, reconcileResult };
  }

  const keypair = Keypair.random();
  const publicKey = keypair.publicKey();

  const reconcileResult = await reconcileOrProvisionWallet({
    publicKey,
    keypair,
    targetKesBalance: withdrawableBalance,
    memoText: buildStellarMemo("GENESIS", handle),
  });

  try {
    const user = await prisma.$transaction(async (tx) => {
      await tx.custodialSecret.create({
        data: {
          stellarPublicKey: publicKey,
          secretKeyEncrypted: encryptStellarSecret(keypair.secret()),
          ownerType: "MEMBER",
        },
      });

      const createdUser = existing
        ? existing
        : await tx.user.create({
            data: {
              name,
              email,
              phoneNumber,
              password: passwordHash,
              role: Role.MEMBER,
              saccoId,
            },
          });

      if (existing?.memberWallet) {
        await tx.memberWallet.update({
          where: { id: existing.memberWallet.id },
          data: {
            stellarPublicKey: publicKey,
            stellarAccountActive: true,
            withdrawableBalance,
            depositsBalance,
            shareCapitalBalance,
            dividendPreference: DividendPreference.PAYOUT_STELLAR,
          },
        });
      } else {
        await tx.memberWallet.create({
          data: {
            userId: createdUser.id,
            stellarPublicKey: publicKey,
            stellarAccountActive: true,
            withdrawableBalance,
            depositsBalance,
            shareCapitalBalance,
            dividendPreference: DividendPreference.PAYOUT_STELLAR,
          },
        });
      }

      await tx.transaction.create({
        data: {
          userId: createdUser.id,
          saccoId,
          type: TransactionType.DEPOSIT,
          amount: withdrawableBalance,
          status: TransactionStatus.COMPLETED,
          stellarTxHash: reconcileResult.txHash,
          stellarLedger: reconcileResult.ledger,
          stellarMemo: "GENESIS-FOSA",
          fromPublicKey: issuerPublicKey,
          toPublicKey: publicKey,
          assetCode: "KES",
          feeStroops: reconcileResult.feeStroops,
          metadata: {
            bucket: "FOSA",
            source: "STELLAR_GENESIS_SEED",
          },
        },
      });

      return createdUser;
    });

    console.log(
      `  • Demo Member [${email}] ${publicKey.slice(0, 8)}… → ${reconcileResult.action} (${getExplorerAccountUrl(publicKey)})`
    );
    return { user, reconcileResult };
  } catch (dbError) {
    await reclaimOrphanedStellarWallet(keypair);
    throw dbError;
  }
}

async function ensureSeedTicket(params: {
  saccoId: string;
  vendorId: string;
  severity: TicketSeverity;
  summary: string;
  description: string;
  status: TicketStatus;
  createdAt: Date;
  isSecurityIncident: boolean;
  cbkReportedAt?: Date | null;
  containsPII: boolean;
  dpaNotifiedAt?: Date | null;
}) {
  const existing = await prisma.ticket.findFirst({
    where: {
      saccoId: params.saccoId,
      summary: params.summary,
    },
    select: { id: true },
  });

  if (existing) {
    return existing;
  }

  return prisma.ticket.create({
    data: {
      saccoId: params.saccoId,
      vendorId: params.vendorId,
      severity: params.severity,
      summary: params.summary,
      description: params.description,
      status: params.status,
      createdAt: params.createdAt,
      isSecurityIncident: params.isSecurityIncident,
      cbkReportedAt: params.cbkReportedAt ?? null,
      containsPII: params.containsPII,
      dpaNotifiedAt: params.dpaNotifiedAt ?? null,
    },
  });
}

async function main() {
  console.log("🌱 Starting 3-state idempotent Multi-SACCO + Stellar seed...");
  clearKesAssetCache();

  // ==========================================================================
  // 1. SYSTEM WALLETS (KES_ISSUER FIRST, THEN LIQUIDITY & BILLERS)
  // ==========================================================================
  console.log("🏦 Reconciling System Wallets on Stellar Horizon...");
  const { wallet: kesIssuer } = await ensureSystemWallet({
    slug: "KES_ISSUER",
    label: "SACCO Connect KES Anchor",
    targetKesBalance: 0,
    isIssuer: true,
  });

  clearKesAssetCache();

  await ensureSystemWallet({
    slug: "EXTERNAL_LIQUIDITY",
    label: "External Mobile/Bank Liquidity Pool",
    targetKesBalance: 10_000_000,
  });

  await ensureSystemWallet({
    slug: "BILLER_UTILITIES",
    label: "KPLC & Water Utility Aggregator",
    targetKesBalance: 0,
  });

  await ensureSystemWallet({
    slug: "BILLER_AIRTIME",
    label: "Telecom Airtime Clearing Wallet",
    targetKesBalance: 0,
  });

  // ==========================================================================
  // 2. MULTI-SACCO TENANTS & TREASURY WALLETS
  // ==========================================================================
  console.log("🏛️  Reconciling SACCO Tenants & Treasury Wallets...");
  const { sacco: akiba } = await ensureSaccoTenant({
    name: "Akiba Smart SACCO",
    slug: "akiba-smart-sacco",
    treasuryTargetKes: 2_000_000,
  });

  const { sacco: stima } = await ensureSaccoTenant({
    name: "Stima Yetu SACCO",
    slug: "stima-yetu-sacco",
    treasuryTargetKes: 2_000_000,
  });

  // ==========================================================================
  // 3. LIVE INFRASTRUCTURE VENDORS (3 REAL PROBED VENDORS)
  // ==========================================================================
  console.log("📡 Upserting Live Infrastructure Vendors...");
  await prisma.vendor.deleteMany({
    where: {
      slug: { notIn: ["stellar-horizon", "fintech-cbs", "ussd-gateway"] },
    },
  });

  const stellarVendor = await prisma.vendor.upsert({
    where: { slug: "stellar-horizon" },
    create: {
      name: "Stellar Horizon Network",
      slug: "stellar-horizon",
      category: "Blockchain Settlement Rail",
      status: VendorStatus.OPERATIONAL,
      slaContract: {
        create: {
          uptimeTarget: 99.99,
          maxLatencyMs: 2500,
        },
      },
    },
    update: {
      name: "Stellar Horizon Network",
      category: "Blockchain Settlement Rail",
      status: VendorStatus.OPERATIONAL,
      slaContract: {
        upsert: {
          create: { uptimeTarget: 99.99, maxLatencyMs: 2500 },
          update: { uptimeTarget: 99.99, maxLatencyMs: 2500 },
        },
      },
    },
  });

  const cbsVendor = await prisma.vendor.upsert({
    where: { slug: "fintech-cbs" },
    create: {
      name: "Fintech CBS Core",
      slug: "fintech-cbs",
      category: "Core Banking System",
      status: VendorStatus.OPERATIONAL,
      slaContract: {
        create: {
          uptimeTarget: 99.99,
          maxLatencyMs: 2000,
        },
      },
    },
    update: {
      name: "Fintech CBS Core",
      category: "Core Banking System",
      status: VendorStatus.OPERATIONAL,
      slaContract: {
        upsert: {
          create: { uptimeTarget: 99.99, maxLatencyMs: 2000 },
          update: { uptimeTarget: 99.99, maxLatencyMs: 2000 },
        },
      },
    },
  });

  const ussdVendor = await prisma.vendor.upsert({
    where: { slug: "ussd-gateway" },
    create: {
      name: "USSD Gateway Node",
      slug: "ussd-gateway",
      category: "Telecom Aggregator",
      status: VendorStatus.OPERATIONAL,
      slaContract: {
        create: {
          uptimeTarget: 99.5,
          maxLatencyMs: 2000,
        },
      },
    },
    update: {
      name: "USSD Gateway Node",
      category: "Telecom Aggregator",
      status: VendorStatus.OPERATIONAL,
      slaContract: {
        upsert: {
          create: { uptimeTarget: 99.5, maxLatencyMs: 2000 },
          update: { uptimeTarget: 99.5, maxLatencyMs: 2000 },
        },
      },
    },
  });

  // ==========================================================================
  // 4. ISOLATED STAFF ACCOUNTS & WHITELIST PER SACCO
  // ==========================================================================
  console.log("👤 Upserting Staff Accounts & Whitelist...");
  const masterPasswordHash = await bcrypt.hash("password123", 10);

  const staffUsers = [
    {
      name: "Akiba System Admin",
      email: "admin@akibasacco.co.ke",
      employeeId: "EMP-1001",
      role: Role.ADMIN,
      saccoId: akiba.id,
    },
    {
      name: "Bob Developer",
      email: "bob@akibasacco.co.ke",
      employeeId: "EMP-1002",
      role: Role.DEVELOPER,
      saccoId: akiba.id,
    },
    {
      name: "Stima System Admin",
      email: "admin@stimasacco.co.ke",
      employeeId: "EMP-2001",
      role: Role.ADMIN,
      saccoId: stima.id,
    },
    {
      name: "Alice Developer",
      email: "alice@stimasacco.co.ke",
      employeeId: "EMP-2002",
      role: Role.DEVELOPER,
      saccoId: stima.id,
    },
  ];

  for (const staff of staffUsers) {
    await prisma.user.upsert({
      where: { email: staff.email },
      create: {
        name: staff.name,
        email: staff.email,
        password: masterPasswordHash,
        employeeId: staff.employeeId,
        role: staff.role,
        saccoId: staff.saccoId,
      },
      update: {
        name: staff.name,
        employeeId: staff.employeeId,
        role: staff.role,
        saccoId: staff.saccoId,
      },
    });
  }

  const whitelistEntries = [
    { employeeId: "EMP-1001", assignedRole: Role.ADMIN },
    { employeeId: "EMP-1002", assignedRole: Role.DEVELOPER },
    { employeeId: "EMP-2001", assignedRole: Role.ADMIN },
    { employeeId: "EMP-2002", assignedRole: Role.DEVELOPER },
    { employeeId: "EMP-9999", assignedRole: Role.ADMIN },
  ];

  for (const entry of whitelistEntries) {
    await prisma.staffWhitelist.upsert({
      where: { employeeId: entry.employeeId },
      create: {
        employeeId: entry.employeeId,
        assignedRole: entry.assignedRole,
        isActive: true,
      },
      update: {
        assignedRole: entry.assignedRole,
        isActive: true,
      },
    });
  }

  // ==========================================================================
  // 5. DEMO MEMBERS WITH LIVE ON-CHAIN STELLAR WALLETS
  // ==========================================================================
  console.log("💳 Reconciling Demo Member Stellar Wallets...");
  await ensureSeedMember({
    name: "John Kamau",
    email: "john@akibasacco.co.ke",
    phoneNumber: "+254712345601",
    passwordHash: masterPasswordHash,
    saccoId: akiba.id,
    issuerPublicKey: kesIssuer.stellarPublicKey,
    withdrawableBalance: 5000,
    depositsBalance: 15000,
    shareCapitalBalance: 2500,
  });

  await ensureSeedMember({
    name: "Mary Wanjiku",
    email: "mary@stimasacco.co.ke",
    phoneNumber: "+254712345602",
    passwordHash: masterPasswordHash,
    saccoId: stima.id,
    issuerPublicKey: kesIssuer.stellarPublicKey,
    withdrawableBalance: 8000,
    depositsBalance: 20000,
    shareCapitalBalance: 3500,
  });

  // ==========================================================================
  // 6. REGULATORY FRAMEWORKS, SYSTEM TELEMETRY & COMPLIANCE REPORTS
  // ==========================================================================
  console.log("⚖️  Upserting Compliance Frameworks, Telemetry & Reports...");
  const sasra = await prisma.regulatoryFramework.upsert({
    where: { abbreviation: "SASRA" },
    create: {
      name: "SASRA Prudential Guidelines",
      abbreviation: "SASRA",
      description:
        "Statutory requirements governing deposit-taking savings and credit cooperatives in Kenya.",
    },
    update: {
      name: "SASRA Prudential Guidelines",
      description:
        "Statutory requirements governing deposit-taking savings and credit cooperatives in Kenya.",
    },
  });

  const cbk = await prisma.regulatoryFramework.upsert({
    where: { abbreviation: "CBK" },
    create: {
      name: "CBK Cybersecurity Guidelines",
      abbreviation: "CBK",
      description:
        "Mandates 24-hour incident reporting and strict liquidity reserve ratios for payment gateways.",
    },
    update: {
      name: "CBK Cybersecurity Guidelines",
      description:
        "Mandates 24-hour incident reporting and strict liquidity reserve ratios for payment gateways.",
    },
  });

  const dpa = await prisma.regulatoryFramework.upsert({
    where: { abbreviation: "DPA" },
    create: {
      name: "Data Protection Act 2019",
      abbreviation: "DPA",
      description:
        "Regulates data sovereignty, encryption, and mandates 72-hour breach notifications.",
    },
    update: {
      name: "Data Protection Act 2019",
      description:
        "Regulates data sovereignty, encryption, and mandates 72-hour breach notifications.",
    },
  });

  const telemetryFlags = [
    { key: "DATA_LOCALIZATION", value: "KENYA (TIER 3 DC)" },
    { key: "ENCRYPTION_STANDARD", value: "AES-256 GCM" },
    { key: "RETENTION_POLICY", value: "7 YEARS STATUTORY" },
    { key: "SETTLEMENT_RAIL", value: "STELLAR HORIZON TESTNET (KES)" },
  ];

  for (const flag of telemetryFlags) {
    await prisma.systemTelemetry.upsert({
      where: { key: flag.key },
      create: flag,
      update: { value: flag.value },
    });
  }

  const frameworks = [sasra, cbk, dpa];
  const akibaStatuses: ComplianceReportStatus[] = [
    ComplianceReportStatus.COMPLIANT,
    ComplianceReportStatus.FLAGGED,
    ComplianceReportStatus.AUDIT_READY,
    ComplianceReportStatus.NON_COMPLIANT,
    ComplianceReportStatus.VERIFIED_SIGNED,
    ComplianceReportStatus.FLAGGED,
    ComplianceReportStatus.COMPLIANT,
    ComplianceReportStatus.AUDIT_READY,
    ComplianceReportStatus.NON_COMPLIANT,
  ];
  const stimaStatuses: ComplianceReportStatus[] = [
    ComplianceReportStatus.COMPLIANT,
    ComplianceReportStatus.VERIFIED_SIGNED,
    ComplianceReportStatus.AUDIT_READY,
    ComplianceReportStatus.COMPLIANT,
    ComplianceReportStatus.VERIFIED_SIGNED,
    ComplianceReportStatus.COMPLIANT,
    ComplianceReportStatus.AUDIT_READY,
    ComplianceReportStatus.VERIFIED_SIGNED,
    ComplianceReportStatus.COMPLIANT,
  ];

  const saccoReportConfigs = [
    { sacco: akiba, statuses: akibaStatuses },
    { sacco: stima, statuses: stimaStatuses },
  ];

  for (const { sacco, statuses } of saccoReportConfigs) {
    for (let i = 1; i <= statuses.length; i += 1) {
      const fw = frameworks[(i - 1) % frameworks.length];
      const reportCode = `REP-2026-${String(i).padStart(3, "0")}`;
      const status = statuses[i - 1];

      await prisma.complianceReport.upsert({
        where: {
          saccoId_reportCode: {
            saccoId: sacco.id,
            reportCode,
          },
        },
        create: {
          saccoId: sacco.id,
          reportCode,
          title: `${sacco.name} — ${fw.abbreviation} Quarterly Assurance Report ${i}`,
          description: `Routine compliance filing generated for internal auditing against ${fw.name}.`,
          clause: `${fw.abbreviation} Sec. ${i + 10}`,
          status,
          frameworkId: fw.id,
        },
        update: {
          title: `${sacco.name} — ${fw.abbreviation} Quarterly Assurance Report ${i}`,
          clause: `${fw.abbreviation} Sec. ${i + 10}`,
          status,
          frameworkId: fw.id,
        },
      });
    }
  }

  // ==========================================================================
  // 7. PER-SACCO SASRA LIQUIDITY METRICS & DIVIDEND HISTORY
  // ==========================================================================
  console.log("📉 Upserting Per-SACCO Liquidity Metrics & Dividend History...");
  const liquidityConfigs = [
    { saccoId: akiba.id, value: 14.2, isBelowTarget: true },
    { saccoId: stima.id, value: 18.6, isBelowTarget: false },
  ];

  for (const metric of liquidityConfigs) {
    await prisma.financialMetric.deleteMany({
      where: {
        saccoId: metric.saccoId,
        metricType: "LIQUIDITY_RATIO",
      },
    });
    await prisma.financialMetric.create({
      data: {
        saccoId: metric.saccoId,
        metricType: "LIQUIDITY_RATIO",
        value: metric.value,
        isBelowTarget: metric.isBelowTarget,
      },
    });
  }

  const dividendRows = [
    { saccoId: akiba.id, financialYear: 2023, shareCapitalRate: 0.1, depositInterestRate: 0.07 },
    { saccoId: akiba.id, financialYear: 2024, shareCapitalRate: 0.12, depositInterestRate: 0.08 },
    { saccoId: akiba.id, financialYear: 2025, shareCapitalRate: 0.115, depositInterestRate: 0.082 },
    { saccoId: stima.id, financialYear: 2023, shareCapitalRate: 0.085, depositInterestRate: 0.065 },
    { saccoId: stima.id, financialYear: 2024, shareCapitalRate: 0.095, depositInterestRate: 0.072 },
    { saccoId: stima.id, financialYear: 2025, shareCapitalRate: 0.09, depositInterestRate: 0.075 },
  ];

  for (const row of dividendRows) {
    await prisma.dividendHistory.upsert({
      where: {
        saccoId_financialYear: {
          saccoId: row.saccoId,
          financialYear: row.financialYear,
        },
      },
      create: row,
      update: {
        shareCapitalRate: row.shareCapitalRate,
        depositInterestRate: row.depositInterestRate,
      },
    });
  }

  // ==========================================================================
  // 8. ISOLATED SECURITY & OPERATIONS INCIDENT TICKETS
  // ==========================================================================
  console.log("🚨 Ensuring Per-SACCO Incident Tickets...");
  const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);
  const fourDaysAgo = new Date(Date.now() - 96 * 60 * 60 * 1000);
  const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000);

  await ensureSeedTicket({
    saccoId: akiba.id,
    vendorId: stellarVendor.id,
    severity: TicketSeverity.CRITICAL,
    summary: "Unauthorized Horizon API Access Detected",
    description:
      "Suspicious IPs attempting unauthorized settlement API calls against the Akiba Smart SACCO switch.",
    status: TicketStatus.IN_PROGRESS,
    createdAt: twoDaysAgo,
    isSecurityIncident: true,
    cbkReportedAt: null,
    containsPII: false,
  });

  await ensureSeedTicket({
    saccoId: akiba.id,
    vendorId: cbsVendor.id,
    severity: TicketSeverity.CRITICAL,
    summary: "Database Exfiltration Attempt",
    description:
      "Members PII records in Akiba Smart SACCO were potentially exposed during an anomalous query burst.",
    status: TicketStatus.OPEN,
    createdAt: fourDaysAgo,
    isSecurityIncident: true,
    cbkReportedAt: null,
    containsPII: true,
    dpaNotifiedAt: null,
  });

  await ensureSeedTicket({
    saccoId: stima.id,
    vendorId: ussdVendor.id,
    severity: TicketSeverity.HIGH,
    summary: "USSD Gateway Latency Spike Investigation",
    description:
      "Elevated USSD session latency observed for Stima Yetu SACCO balance inquiries; under developer review.",
    status: TicketStatus.OPEN,
    createdAt: twelveHoursAgo,
    isSecurityIncident: false,
    containsPII: false,
  });

  console.log("✅ Phase 4 Multi-SACCO + Stellar seeding completed successfully!");
}

main()
  .catch((e) => {
    console.error("❌ Seeding error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
