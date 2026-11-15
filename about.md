# SACCO Connect: System Analysis & Design

## 1. How the System Works
SACCO Connect is a hybrid web application that merges a **Member Financial Portal** with an internal **IT Service Management (ITSM) Command Center**. 
- **From a User Perspective:** A SACCO member logs into a sleek, secure portal to view their savings (BOSA), manage their spendable liquidity (FOSA), and instantly transact via M-Pesa. If an error occurs, they can click a button to directly escalate the failed transaction.
- **From a Technical Perspective:** The system is built on a Next.js 14/15 App Router architecture. It utilizes a PostgreSQL database managed by Prisma ORM for ACID-compliant financial ledgers. When third-party services (like Safaricom M-Pesa) experience downtime, the system's webhook listeners capture the failure, automatically generate a high-priority IT ticket, and start an SLA (Service Level Agreement) countdown timer to ensure the IT team resolves the issue before regulatory compliance is breached.

## 2. System Users (Actors)
1. **SACCO Members (Customers):** The end-users depositing funds, withdrawing to M-Pesa, applying for loans, and reporting transaction disputes.
2. **System Administrators (Staff):** Compliance officers and managers who oversee all member activity, track the overall health of vendor SLAs, and escalate unresolved IT tickets.
3. **Developers / IT Support:** The technical team responsible for resolving API failures, managing the Kanban workflow board, and communicating directly with members regarding technical disputes.

## 3. System Modules
1. **Transaction & Loan Engine:** Handles the internal math of the cooperative, segregating funds into BOSA (Savings) and FOSA (Liquidity), and automatically calculating borrowing power based on a 3x multiplier.
2. **ITSM Helpdesk & SLA Tracker:** An automated ticketing system that routes issues to specific engineers and visually tracks the time remaining before a vendor SLA is breached.
3. **Vendor Telemetry & Webhooks:** A listening module that captures incoming payloads from external APIs (like Safaricom Daraja) and logs HTTP status codes and error messages.

## 4. Inputs, Outputs, and Major Processes
- **Inputs:** 
  - Member transactions (amounts, phone numbers).
  - Webhook payloads (JSON data from M-Pesa confirming success/failure).
  - Manual IT support messages from members and developers.
- **Outputs:** 
  - SMS notifications (via Africa's Talking).
  - Real-time financial ledgers (Statements).
  - SLA Compliance Reports for SASRA audits.
- **Major Processes:**
  1. **Idempotent Money Movement:** Ensuring that a transaction is only credited once, even if external APIs send multiple delayed success notifications.
  2. **Automated Incident Routing:** Identifying an API failure, parsing the error, and creating an assigned ticket with attached raw diagnostic evidence.
  3. **Role-Based Access Control (RBAC) Verification:** Strictly blocking users from accessing unauthorized data (e.g., preventing a developer from viewing another developer's private tickets).

---

## 5. Context Diagram

```mermaid
graph TD
    %% Define the core system
    System((SACCO Connect<br/>Core System))

    %% Define External Entities
    Member[SACCO Member]
    Admin[System Administrator]
    Developer[IT Support / Developer]
    Safaricom[Safaricom Daraja API]
    AfricasTalking[Africa's Talking API]

    %% Interactions with Member
    Member -- "Makes Deposits & Withdrawals<br/>Applies for Loans<br/>Reports IT Issues" --> System
    System -- "Shows Financial Ledgers<br/>Ticket Status Updates" --> Member

    %% Interactions with Admin
    Admin -- "Oversees Compliance<br/>Escalates IT Tickets<br/>Manages Users" --> System
    System -- "Provides Audit Reports<br/>SLA Breach Alerts" --> Admin

    %% Interactions with Developer
    Developer -- "Resolves API Errors<br/>Updates Ticket Status" --> System
    System -- "Assigns Technical Incidents<br/>Shows Raw Webhook Logs" --> Developer

    %% Interactions with External APIs
    System -- "Triggers STK Push<br/>B2C Disbursements" --> Safaricom
    Safaricom -- "Returns Webhooks & Payment Status" --> System

    System -- "Triggers SMS Requests" --> AfricasTalking
    AfricasTalking -- "Delivers SMS to User's Phone" --> Member
```

---

## 6. Entity Relationship (ER) Diagram

The diagram below models **every entity** from the Prisma schema, including primary keys (PK), foreign keys (FK), key attributes, and all inter-entity relationships.

```mermaid
erDiagram

    %% ===================== CORE ENTITIES =====================

    User {
        string id PK
        string email UK
        string password
        string name
        string phoneNumber UK
        Role role
        string employeeId UK
        boolean alertInAppCritical
        boolean alertEmailCritical
        boolean alertInAppHigh
        boolean alertEmailHigh
        boolean alertInAppMedium
        boolean alertEmailMedium
        boolean alertInAppLow
        boolean alertEmailLow
    }

    StaffWhitelist {
        string id PK
        string employeeId UK
        Role assignedRole
        boolean isActive
        datetime createdAt
    }

    %% ===================== VENDOR & ITSM =====================

    Vendor {
        string id PK
        string name
        string slug UK
        string category
        VendorStatus status
        datetime createdAt
        datetime updatedAt
    }

    SlaContract {
        string id PK
        string vendorId FK
        float uptimeTarget
        int maxLatencyMs
    }

    TelemetryLog {
        string id PK
        string vendorId FK
        datetime timestamp
        int latencyMs
        int statusCode
        boolean isDegraded
    }

    WebhookLog {
        string id PK
        string vendorId FK
        datetime timestamp
        string eventType
        string targetEndpoint
        json payload
        string errorMessage
        string statusCode
        boolean resolved
    }

    Ticket {
        string id PK
        string vendorId FK
        string memberId FK
        string assigneeId FK
        TicketSource source
        string category
        TicketSeverity severity
        string summary
        string description
        TicketStatus status
        json metadata
        datetime resolvedAt
        datetime slaBreachAt
        boolean isSecurityIncident
        datetime cbkReportedAt
        boolean containsPII
        datetime dpaNotifiedAt
        boolean escalationRequested
        datetime createdAt
        datetime updatedAt
    }

    TicketActivity {
        string id PK
        string ticketId FK
        string userId FK
        ActivityType type
        string content
        boolean isPublic
        datetime createdAt
    }

    %% ===================== MEMBER FINANCIALS =====================

    MemberWallet {
        string id PK
        string userId FK
        float depositsBalance
        float shareCapitalBalance
        float withdrawableBalance
        DividendPreference dividendPreference
        datetime updatedAt
    }

    LoanAccount {
        string id PK
        string userId FK
        float principalAmount
        float outstandingBalance
        datetime nextInstallmentDate
        float nextInstallmentAmount
        LoanStatus status
        datetime createdAt
        datetime updatedAt
    }

    Transaction {
        string id PK
        string userId FK
        float amount
        TransactionType type
        TransactionStatus status
        string mpesaReceiptNumber UK
        datetime timestamp
        string loanAccountId
        json metadata
    }

    %% ===================== LOAN ENGINE =====================

    LoanApplication {
        string id PK
        string userId FK
        float requestedAmount
        string purpose
        int durationMonths
        LoanApplicationStatus status
        datetime createdAt
        datetime updatedAt
    }

    GuarantorRequest {
        string id PK
        string loanApplicationId FK
        string guarantorId FK
        float guaranteedAmount
        GuarantorStatus status
        datetime createdAt
        datetime updatedAt
    }

    %% ===================== DIVIDENDS =====================

    DividendHistory {
        string id PK
        int financialYear UK
        float shareCapitalRate
        float depositInterestRate
        datetime declaredAt
    }

    %% ===================== COMPLIANCE & REGULATORY =====================

    RegulatoryFramework {
        string id PK
        string name
        string abbreviation UK
        string description
        datetime createdAt
        datetime updatedAt
    }

    ComplianceReport {
        string id PK
        string reportCode UK
        string title
        string description
        string clause
        ComplianceReportStatus status
        datetime auditDate
        string frameworkId FK
        datetime createdAt
        datetime updatedAt
    }

    FinancialMetric {
        string id PK
        datetime date
        string metricType
        float value
        boolean isBelowTarget
    }

    SystemTelemetry {
        string key PK
        string value
    }

    SystemConfiguration {
        string id PK
        boolean forceCriticalSms
        boolean forceCriticalEmail
        boolean forceHighEmail
        int apiRateLimitPerMinute
        boolean maintenanceMode
        string africasTalkingUsername
        string africasTalkingApiKey
        string sendGridApiKey
        datetime updatedAt
        string updatedBy
    }

    %% ===================== RELATIONSHIPS =====================

    User ||--o| MemberWallet : "has wallet"
    User ||--o{ LoanAccount : "owns"
    User ||--o{ Transaction : "initiates"
    User ||--o{ LoanApplication : "applies for"
    User ||--o{ GuarantorRequest : "guarantees"
    User ||--o{ Ticket : "reports (member)"
    User ||--o{ Ticket : "is assigned (dev)"
    User ||--o{ TicketActivity : "performs"

    Vendor ||--o| SlaContract : "governed by"
    Vendor ||--o{ TelemetryLog : "monitored via"
    Vendor ||--o{ WebhookLog : "logs webhooks"
    Vendor ||--o{ Ticket : "triggers"

    Ticket ||--o{ TicketActivity : "has trail"

    LoanApplication ||--o{ GuarantorRequest : "requires"

    RegulatoryFramework ||--o{ ComplianceReport : "produces"
```

---

## 7. Data Flow Diagram (DFD)

### 7.1 Level 0 — Context Diagram

*(Refer to Section 5 above for the Context Diagram.)*

### 7.2 Level 1 — Detailed Data Flow Diagram

The Level 1 DFD decomposes the core system into its major processes, showing how data moves between external entities, internal processes, and data stores.

```mermaid
flowchart TB
    %% =========== EXTERNAL ENTITIES ===========
    Member([fa:fa-user SACCO Member])
    Admin([fa:fa-user-shield System Administrator])
    Developer([fa:fa-code IT Support / Developer])
    Safaricom([fa:fa-mobile Safaricom Daraja API])
    AfricasTalking([fa:fa-comment-sms Africa's Talking API])

    %% =========== DATA STORES ===========
    DS_Users[(D1: Users)]
    DS_Wallets[(D2: MemberWallets)]
    DS_Transactions[(D3: Transactions)]
    DS_Loans[(D4: LoanAccounts &\nLoanApplications)]
    DS_Guarantors[(D5: GuarantorRequests)]
    DS_Vendors[(D6: Vendors &\nSlaContracts)]
    DS_Telemetry[(D7: TelemetryLogs)]
    DS_Webhooks[(D8: WebhookLogs)]
    DS_Tickets[(D9: Tickets &\nTicketActivities)]
    DS_Compliance[(D10: RegulatoryFrameworks\n& ComplianceReports)]
    DS_Dividends[(D11: DividendHistory)]
    DS_Config[(D12: SystemConfiguration\n& SystemTelemetry)]

    %% =========== PROCESSES ===========
    P1[["P1: Authentication\n& RBAC Engine"]]
    P2[["P2: Transaction &\nLedger Engine"]]
    P3[["P3: M-Pesa\nIntegration Layer"]]
    P4[["P4: Loan & Guarantor\nProcessing Engine"]]
    P5[["P5: ITSM Helpdesk\n& SLA Tracker"]]
    P6[["P6: Vendor Telemetry\n& Webhook Listener"]]
    P7[["P7: Compliance &\nRegulatory Engine"]]
    P8[["P8: Notification\nDispatch Engine"]]
    P9[["P9: Dividend &\nReinvestment Engine"]]

    %% =========== MEMBER DATA FLOWS ===========
    Member -- "Login Credentials" --> P1
    P1 -- "Session Token / Access Denied" --> Member
    P1 -- "Validate / Create User" --> DS_Users
    DS_Users -- "User Record & Role" --> P1

    Member -- "Deposit / Withdrawal\nRequest" --> P2
    P2 -- "Updated Balance &\nReceipt" --> Member
    P2 -- "Read / Write Wallet" --> DS_Wallets
    P2 -- "Write Transaction\nLedger Entry" --> DS_Transactions
    DS_Wallets -- "Current Balance" --> P2
    DS_Transactions -- "Transaction History" --> P2

    Member -- "Loan Application\n& Guarantor Nomination" --> P4
    P4 -- "Loan Status &\nBorrowing Power" --> Member
    P4 -- "Read Deposits for\n3x Multiplier" --> DS_Wallets
    P4 -- "Write Loan Record" --> DS_Loans
    P4 -- "Write Guarantor\nRequest" --> DS_Guarantors
    DS_Loans -- "Existing Loan Data" --> P4
    DS_Guarantors -- "Guarantor Status" --> P4

    Member -- "Report IT Issue" --> P5
    P5 -- "Ticket Status Update" --> Member

    %% =========== M-PESA INTEGRATION FLOWS ===========
    P2 -- "STK Push / B2C\nDisbursement Request" --> P3
    P3 -- "Payment Confirmation\nor Failure" --> P2
    P3 -- "STK Push / B2C API Call" --> Safaricom
    Safaricom -- "Callback / Result\nPayload" --> P6
    P6 -- "Parsed Webhook Event" --> P3
    P3 -- "Update Transaction\nStatus" --> DS_Transactions

    %% =========== VENDOR TELEMETRY FLOWS ===========
    P6 -- "Write Telemetry Ping" --> DS_Telemetry
    P6 -- "Write Webhook Log" --> DS_Webhooks
    P6 -- "Read Vendor &\nSLA Rules" --> DS_Vendors
    DS_Vendors -- "Vendor & SLA Data" --> P6
    P6 -- "Auto-Create Ticket\non API Failure" --> P5

    %% =========== ITSM & TICKET FLOWS ===========
    Admin -- "Escalate Ticket /\nManage Users" --> P5
    Developer -- "Resolve Ticket /\nUpdate Status" --> P5
    P5 -- "Assigned Incidents &\nWebhook Logs" --> Developer
    P5 -- "SLA Breach Alerts &\nAudit Reports" --> Admin
    P5 -- "Read / Write Tickets" --> DS_Tickets
    DS_Tickets -- "Ticket Records &\nActivity Trail" --> P5

    %% =========== COMPLIANCE FLOWS ===========
    P7 -- "Read Financial\nMetrics" --> DS_Wallets
    P7 -- "Read SLA &\nIncident Data" --> DS_Tickets
    P7 -- "Read / Write\nReports" --> DS_Compliance
    DS_Compliance -- "Compliance Reports" --> P7
    P7 -- "Audit Reports &\nCompliance Status" --> Admin

    %% =========== NOTIFICATION FLOWS ===========
    P5 -- "Trigger Alert" --> P8
    P6 -- "Trigger Alert" --> P8
    P8 -- "Read User\nPreferences" --> DS_Users
    P8 -- "Read Global\nAlert Overrides" --> DS_Config
    P8 -- "Send SMS Request" --> AfricasTalking
    AfricasTalking -- "SMS Delivered" --> Member
    P8 -- "In-App Notification" --> Member
    P8 -- "In-App Notification" --> Developer

    %% =========== DIVIDEND FLOWS ===========
    P9 -- "Read Share Capital\n& Deposits" --> DS_Wallets
    P9 -- "Read / Write\nDividend Records" --> DS_Dividends
    DS_Dividends -- "Historical Rates" --> P9
    P9 -- "Dividend Payout /\nReinvest Credit" --> DS_Wallets
    P9 -- "Dividend Summary" --> Member

    %% =========== ADMIN CONFIG FLOWS ===========
    Admin -- "Update System Config\n& Maintenance Mode" --> DS_Config
    DS_Config -- "System Status &\nRate Limits" --> P6
```

---

## CHAPTER 6: Conclusions & Recommendation

### 6.0 Conclusions
The SACCO Connect project successfully achieved its core objective of bridging the gap between member-facing financial services and backend IT service management. By implementing a Next.js multi-tenant architecture with a PostgreSQL database, the system effectively replaced fragmented, informal communication channels with a robust, auditable ITSM helpdesk. The objectives were met by providing a secure, role-based environment where members can instantly manage liquidity and escalate failed transactions, while system administrators and developers can track API anomalies, enforce vendor Service Level Agreements (SLAs), and maintain strict compliance with regulatory mandates.

### 6.2 Recommendation
To further enhance the system's capabilities in the future, the following improvements are recommended:
1. **Live Core Banking Integration:** Transition from the current sandbox simulation to live integrations with physical Core Banking Systems and production mobile money APIs (such as Safaricom Daraja).
2. **Dynamic Financial Engine:** Upgrade the transaction engine to actively monitor real-time FOSA balances before approving simulated or live transactions to prevent overdrafts.
3. **AI-Driven Triage:** Incorporate Machine Learning algorithms to automatically categorize, prioritize, and assign incoming IT tickets based on historical resolution data and severity.
4. **Data Sovereignty Compliance:** Ensure the production environment is deployed on localized, East African cloud infrastructure to fully comply with the Kenya Data Protection Act 2019 and SASRA cybersecurity directives.

### 6.3 References
1. Central Bank of Kenya (CBK). (2025). *Kenya National Financial Inclusion Strategy (NFIS) 2025–2028: The CBK’s Strategy to Reshape Digital Finance.*
2. Sacco Societies Regulatory Authority (SASRA). (2024). *SACCO Supervision Annual Report 2024.*
3. Committee of Experts Review Report (2026). *Review of the Legislative and Regulatory Framework of the SACCO System in Kenya.* Ministry of Co-operatives and MSMEs Development.
4. Sacco Societies Regulatory Authority (SASRA). (2023). *Circular No. SASRA/GG/1/2023: Minimum Requirements for Engagement with Third-Party System Integrators and Vendors.*
5. Chege, S. M. (2024). *IT Service Management System Practices in Kenya.* The International Journal of Management Science and Business Administration, 10(3), 47-64.

### 6.4 Appendices

#### Appendix A: System Context Diagram
This diagram illustrates the boundaries of the SACCO Connect Core System and its interactions with external entities.

![Context Diagram](/home/ernest-mumo/.gemini/antigravity-ide/brain/98f66c25-20ad-4d7f-883d-f049cbb3209d/context_diagram_1791368760531.png)

#### Appendix B: Entity Relationship (ER) Diagram
*(See Section 6 of this document for the complete database schema and entity relationships).*

#### Appendix C: Data Flow Diagrams
*(See Section 7 of this document for the Level 0 Context and Level 1 Detailed Data Flow Diagrams).*
