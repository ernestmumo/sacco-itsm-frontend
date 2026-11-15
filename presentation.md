# SACCO Connect: Project Presentation

---

## Slide 1: Title Slide
**SACCO CONNECT: A MULTI-TENANT WEB-BASED IT SUPPORT AND SLA TRACKING SYSTEM FOR MICROFINANCE INSTITUTIONS AND SACCOS**

**NAME:** Ernest Mumo
**ADMNO:** 23-2813
**SUPERVISOR:** [Insert Supervisor Name]

---

## Slide 2: PRESENTATION OUTLINE
- Introduction
- Problem Statement
- Solution
- System Architecture and Technology Stack
- Conclusion and Recommendation
- Live Demonstration

---

## Slide 3: INTRODUCTION
- SACCOs and MFIs manage over KES 1.08 trillion in assets, driving financial inclusion in Kenya.
- They heavily rely on external software vendors for Core Banking Systems (CBS) and mobile payments (USSD/M-Pesa).
- Currently, IT support relies on informal channels like WhatsApp, emails, and phone calls.
- Regulatory bodies like SASRA and the CBK demand strict compliance, data security, and audit trails that these informal channels lack.

---

## Slide 4: PROBLEM STATEMENT
- High-stakes IT incidents (like M-Pesa downtime) get lost in messy communication.
- There is zero SLA tracking or audit trails, violating SASRA and CBK regulations.
- Existing tools (e.g., Zendesk, Jira) are too expensive and store PII data abroad, violating the Kenya Data Protection Act.
- If unsolved, cooperatives face regulatory fines, financial loss, and severe downtime.

```mermaid
%% Diagram Instruction: A visual representation of the problem
graph LR
    A[IT Incident / Downtime] --> B(WhatsApp/Emails)
    B --> C{Lost Tickets}
    C --> D[SLA Breaches]
    C --> E[Compliance Violations]
```

---

## Slide 5: SOLUTION
- **SACCO Connect:** A locally hosted, multi-tenant Next.js ITSM platform tailored for Kenyan cooperatives.
- **Features:**
  - Real-time SLA countdowns and incident tracking.
  - Automated ticket routing to specific developers.
  - Member financial hub & digital loan engine.
  - Strict Role-Based Access Control (RBAC).
  - Compliant with SASRA & DPA 2019.

---

## Slide 6: SOLUTION..
- To Design the Solution, the **Agile (Scrum) Methodology** was used.
- Agile Methodology was preferred due to the need for rapid sprints, continuous testing, and real user feedback loops for modern web development.

```mermaid
%% Diagram Instruction: Agile Development Methodology Cycle
graph circular
    A[Planning] --> B[Req Analysis]
    B --> C[Designing]
    C --> D[Implementation]
    D --> E[Testing]
    E --> F[Deployment]
    F -.-> A
```

---

## Slide 7: SYSTEM ARCHITECTURE AND TECHNOLOGY STACK
- **Frontend:**
  Used Next.js & React: preferred due to its ability to use Server-Side Rendering (SSR) for fast loading on unreliable connections. Tailwind CSS used for UI.
- **Backend:**
  Used Next.js API Routes: preferred due to its ability to unify backend logic and frontend in one scalable platform.
- **Database: PostgreSQL (managed by Prisma ORM)**
  Because it ensures strict relational data integrity and secure multi-tenant data separation.

---

## Slide 8: SYSTEM ARCHITECTURE AND TECHNOLOGY STACK...

```mermaid
%% Diagram Instruction: System architecture showing user features and admin features connecting to the core system
graph LR
    subgraph Admin / Developer Features
        A1[Manage Members]
        A2[Approve Loans]
        A3[Monitor Webhooks]
        A4[Track SLAs & Incidents]
    end

    subgraph Member Features
        M1[View Ledger]
        M2[M-Pesa Transactions]
        M3[Apply for Loans]
        M4[Report Issues]
    end

    C((SACCO Connect Core))

    A1 --- C
    A2 --- C
    A3 --- C
    A4 --- C
    
    C --- M1
    C --- M2
    C --- M3
    C --- M4

    C -.- D1[Safaricom Daraja API]
    C -.- D2[Africa's Talking SMS]
```

---

## Slide 9: CONCLUSION AND RECOMMENDATION
- SACCO Connect transforms traditional cooperatives into agile, tech-driven financial institutions.
- Multi-tenancy drastically reduces operational costs while keeping data localized and compliant.
- **Recommendation:** Member and staff training is required at the launch of the solution to ensure smooth onboarding.
- **Future Enhancements:** Direct bank integrations (EFT/RTGS) and dedicated mobile applications will be added.

---

## Slide 10: SCREENSHOTS
*(Placeholder: Insert screenshots of the Member Portal, Transaction Ledger, and Digital Loan Engine)*

---

## Slide 11: SCREENSHOTS
*(Placeholder: Insert screenshots of the Admin Dashboard, Developer ITSM Portal, SLA Timers, and Incident Tracking)*

---

## Slide 12: LIVE DEMO
*(Placeholder: Live Demonstration of the SACCO Connect Platform)*

---

## Slide 13: THE END
**THANK YOU**

---

## Slide 14: S.N.A.P. SUMMARY
- **S: Story/Introduction** 
  SACCOs manage billions but rely on informal IT support, risking compliance.
- **N: Need/Problem** 
  A secure, localized way to track IT SLAs and financial errors without foreign data exposure.
- **A: Answer/Solution** 
  A multi-tenant, web-based ITSM platform built on Next.js.
- **P: Proof** 
  Working platform with real-time Daraja integrations, SLA countdowns, and automated ticketing.
