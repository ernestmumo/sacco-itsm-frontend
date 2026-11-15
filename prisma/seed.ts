import { PrismaClient, VendorStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
    console.log("🌱 Starting database seeding...");

    // Clear existing data
    await prisma.ticket.deleteMany();
    await prisma.webhookLog.deleteMany();
    await prisma.telemetryLog.deleteMany();
    await prisma.slaContract.deleteMany();
    await prisma.vendor.deleteMany();
    await prisma.user.deleteMany(); 
    await prisma.staffWhitelist.deleteMany(); // Added Whitelist cleanup

    // PHASE 1 & 2: Clean up compliance & financial tables
    await prisma.complianceReport.deleteMany();
    await prisma.regulatoryFramework.deleteMany();
    await prisma.systemTelemetry.deleteMany();
    await prisma.financialMetric.deleteMany();


    // 1. Create Safaricom M-Pesa Vendor
    const safaricom = await prisma.vendor.create({
        data: {
            name: "Safaricom M-Pesa B2C",
            slug: "safaricom-mpesa",
            category: "Mobile Money Gateway",
            status: VendorStatus.OPERATIONAL,
            slaContract: {
                create: {
                    uptimeTarget: 99.98,
                    maxLatencyMs: 2000,
                },
            },
        },
    });

    // 2. Create Fintech CBS Core Vendor
    const cbs = await prisma.vendor.create({
        data: {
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
    });

    // 3. Create USSD Gateway Vendor
    const ussd = await prisma.vendor.create({
        data: {
            name: "USSD Gateway Node",
            slug: "ussd-gateway",
            category: "Telecom Aggregator",
            status: VendorStatus.OPERATIONAL,
            slaContract: {
                create: {
                    uptimeTarget: 99.50,
                    maxLatencyMs: 2000,
                },
            },
        },
    });

    // 4. Create Mock Users (Admin & Developer)
    const masterPasswordHash = await bcrypt.hash("password123", 10);

    const adminUser = await prisma.user.create({
        data: {
            name: "System Admin",
            email: "admin@saccoconnect.co.ke",
            password: masterPasswordHash,
            employeeId: "EMP-1001",
            role: "ADMIN",
        }
    });

    const devUser = await prisma.user.create({
        data: {
            name: "Bob Developer",
            email: "bob@saccoconnect.co.ke",
            password: masterPasswordHash,
            employeeId: "EMP-1002",
            role: "DEVELOPER",
        }
    });

    // 4.5 Seed the Staff Whitelist 
    await prisma.staffWhitelist.createMany({
        data: [
            { employeeId: "EMP-1001", assignedRole: "ADMIN" },
            { employeeId: "EMP-1002", assignedRole: "DEVELOPER" },
            { employeeId: "EMP-9999", assignedRole: "ADMIN" } // Extra for testing signup
        ]
    });

    console.log(`👤 Created Users: ${adminUser.name} & ${devUser.name}`);

    // ==========================================
    // PHASE 1: COMPLIANCE ARCHITECTURE SEEDING
    // ==========================================

    // 5. Create Regulatory Frameworks
    const sasra = await prisma.regulatoryFramework.create({
        data: {
            name: "SASRA Prudential Guidelines",
            abbreviation: "SASRA",
            description: "Statutory requirements governing deposit-taking savings and credit cooperatives in Kenya.",
        }
    });

    const cbk = await prisma.regulatoryFramework.create({
        data: {
            name: "CBK Cybersecurity Guidelines",
            abbreviation: "CBK",
            description: "Mandates 24-hour incident reporting and strict liquidity reserve ratios for payment gateways.",
        }
    });

    const dpa = await prisma.regulatoryFramework.create({
        data: {
            name: "Data Protection Act 2019",
            abbreviation: "DPA",
            description: "Regulates data sovereignty, encryption, and mandates 72-hour breach notifications.",
        }
    });

    // 6. Create System Telemetry Flags
    await prisma.systemTelemetry.createMany({
        data: [
            { key: "DATA_LOCALIZATION", value: "KENYA (TIER 3 DC)" },
            { key: "ENCRYPTION_STANDARD", value: "AES-256 GCM" },
            { key: "RETENTION_POLICY", value: "7 YEARS STATUTORY" }
        ]
    });

    // 7. Create 15 Mock Compliance Reports
    const statuses = ["COMPLIANT", "AUDIT_READY", "VERIFIED_SIGNED", "FLAGGED", "NON_COMPLIANT"] as any;
    const frameworks = [sasra, cbk, dpa];
    
    for (let i = 1; i <= 15; i++) {
        const fw = frameworks[i % 3];
        const randomStatus = statuses[Math.floor(Math.random() * statuses.length)];
        
        await prisma.complianceReport.create({
            data: {
                reportCode: `REP-2026-${String(i).padStart(3, '0')}`,
                title: `${fw.abbreviation} Quarterly Audit & Assurance Report ${i}`,
                description: `Routine compliance filing generated for internal auditing against ${fw.name}.`,
                clause: `${fw.abbreviation} Sec. ${i + 10}`,
                status: randomStatus,
                frameworkId: fw.id,
            }
        });
    }

    console.log("⚖️  Created Compliance Frameworks, Telemetry, and Reports!");

    // ==========================================
    // PHASE 2: COMPLIANCE SCORING SEED DATA
    // ==========================================
    
    // 8. Financial Metric (SASRA Liquidity Drop below 15%)
    await prisma.financialMetric.create({
        data: {
            metricType: "LIQUIDITY_RATIO",
            value: 14.2, // Below 15% target
            isBelowTarget: true,
        }
    });

    // 9. Security Incident Tickets (Breaching CBK 24h & DPA 72h)
    const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000); // 48 hours ago
    const fourDaysAgo = new Date(Date.now() - 96 * 60 * 60 * 1000); // 96 hours ago

    await prisma.ticket.create({
        data: {
            vendorId: safaricom.id,
            severity: "CRITICAL",
            summary: "Unauthorized API Access Detected",
            description: "Suspicious IPs accessing the core banking switch.",
            status: "IN_PROGRESS",
            createdAt: twoDaysAgo,
            isSecurityIncident: true,
            cbkReportedAt: null, // Breaches 24h CBK rule
            containsPII: false,
        }
    });

    await prisma.ticket.create({
        data: {
            vendorId: cbs.id,
            severity: "CRITICAL",
            summary: "Database Exfiltration Attempt",
            description: "Members PII data was potentially exposed.",
            status: "OPEN",
            createdAt: fourDaysAgo,
            isSecurityIncident: true,
            cbkReportedAt: null, // Breaches 24h CBK rule
            containsPII: true,
            dpaNotifiedAt: null, // Breaches 72h DPA rule
        }
    });

    console.log("📉 Created Phase 2 Audit Scoring Data (Financials & Security Incidents)!");

    console.log("✅ Database seeding completed successfully!");
}

main()
    .catch((e) => {
        console.error("❌ Seeding error:", e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });