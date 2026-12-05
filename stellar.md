### 3. Where Stellar Fits Into Your Existing Codebase

Because you already separated `src/lib/vendors/safaricom.ts` and `cbs.ts`, you won't have to tear up your whole app to swap out Daraja for Stellar.

  

Think of it like this:

  

- **PostgreSQL handles multi-tenancy and business logic** (which SACCO owns which members, devs, tickets, loans, and shares).
    
- **A new `src/lib/vendors/stellar.ts` adapter replaces live M-Pesa money movement** inside your existing `/api/transactions/*`, `/api/utilities/p2p`, and `/api/admin/members/[id]/refund` routes.
    
- **Each SACCO gets its own Stellar Treasury Wallet** upon registration, and **each Member gets their own Stellar Wallet** upon signup (auto-funded for free via Friendbot on Testnet).
    
- When a member deposits, transfers P2P, or gets refunded by an Admin, it actually settles on the Stellar Testnet and stores a real **transaction hash** in your database. If a transfer fails or gets disputed via `ReportTransactionButton`, that exact transaction hash attaches to the ticket so that SACCO's developers can audit it.
    

### 4. Three Decisions to Lock Down Before Touching Code

Before we inspect `prisma/schema.prisma` or plan any changes, it helps to decide on these three things so you don't overbuild:

  

1. **How should SACCOs be separated in the UI?** Do you want a simple **SACCO selector on Login/Signup** (fastest to build, keeps your existing `/member`, `/developer`, and `/` URLs intact), or **per-SACCO URLs** like `/[saccoSlug]/member` (looks more like a real multi-tenant SaaS, slightly more routing work)?
    
2. **Do you want a Super-Admin portal?** Even a lightweight `/platform` dashboard where you can click **"Register New SACCO"** during your presentation makes the multi-SACCO concept immediately obvious to your lecturer.
    
3. **Should we keep or simplify the extra member modules?** You already built loans, dividends, utilities, and shares—keeping them working while scoping them to each SACCO makes the app look massive, OR we can make sure only the core **Wallet Transfers + Dispute Ticketing + Refunds** hit Stellar first so you don't get bogged down rewriting every single financial route.
    

Which direction feels right to you—and if you want me to look at your current database setup next, just paste `prisma/schema.prisma` here.

---
**No—your customers will never touch Stellar Lab, generate keys, or even know they are using a blockchain unless you choose to show them a receipt link.** And for your services (loans, shares, utilities), you do **not** need a separate wallet for every single SACCO product—you only need a small, clean set of **Entity & Biller Wallets** paired with your PostgreSQL database.

  

### 1. How Customer Wallets Work (Zero Crypto Friction)

Your app uses a **Custodial Wallet** model, where your backend creates, stores, and signs with the keys on behalf of each user. From the member's perspective, it feels identical to a normal Kenyan fintech app:

  

1. **Normal Signup:** The member enters their Name, Email, Phone, Password, and picks their SACCO.
    
2. **Silent Wallet Creation:** Inside `/api/auth/signup`, your Next.js server automatically calls `Keypair.random()`, encrypts the Secret Key (`S...`) using AES-256, and stores both keys on the `User` record in PostgreSQL.
    
3. **Automatic Activation:** Stellar requires every new account to hold a minimum reserve of **1 XLM** to exist on the ledger. Your backend automatically activates the new member's wallet (using Friendbot or a small transfer from their SACCO's Treasury wallet).
    
4. **One-Click Transactions:** When the member clicks **Transfer**, **Buy Shares**, or **Pay Bill**, your Next.js API route decrypts their secret key in server memory, builds + signs + submits the Stellar transaction, and saves the returned `stellarTxHash` in PostgreSQL.
    

_(Optional UX touch: You can display their Public Key `G...` as a read-only "Ledger Account ID" in their profile and put a **"Verify on Stellar Explorer"** link next to each transaction—while keeping the Secret Key `S...` strictly hidden on your server.)_

  

### 2. Which Services Get Wallets vs. Database Buckets

Do **not** create separate Stellar wallets for every internal SACCO bucket (Share Capital, BOSA Savings, School Fees Goal, Emergency Fund) per member. Creating 5–6 wallets per user locks up extra XLM reserves and turns key management into a headache.

  

Instead, use the standard fintech **Entity Wallets + PostgreSQL Sub-Ledgers** pattern:

  

- **Wallets You Actually Create on Stellar:**
    
    - **1 Wallet per SACCO (Treasury Wallet):** Created when a SACCO tenant is onboarded (e.g., _Akiba Smart SACCO Treasury_, _Stima SACCO Treasury_). Holds that SACCO's pooled deposits, loan capital, and share payments.
        
    - **1 Wallet per Member (Member Wallet):** Holds the member's liquid FOSA balance for deposits, P2P transfers, and bill payments.
        
    - **2–3 Shared Mock Service Wallets (Seeded Once):** One wallet each for external billers you already built in `UtilityEngine.tsx`—for example, a **KPLC / Paybill Merchant Wallet**, an **Airtime Provider Wallet**, and an **External Top-Up Liquidity Wallet** (to simulate cash/M-Pesa coming into the system from outside).
        
- **Services Tracked in PostgreSQL (Tagged via Stellar Memos):**
    
    - **BOSA Savings, Share Capital, Loans, Fixed Deposits, Dividends, and Savings Goals** stay as columns/tables in PostgreSQL, just like you already built them.
        
    - Whenever money moves into or out of one of those services, Stellar moves the funds between the **Member Wallet** and the **SACCO Treasury Wallet** with a **Text Memo** (up to 28 bytes) tagging the exact service.
        

### How Your Existing App Features Map to Stellar Wallets

|**App Action (Your Existing Routes)**|**From Wallet**|**To Wallet**|**Stellar Memo Example**|**What PostgreSQL Updates**|
|---|---|---|---|---|
|**Top Up / Deposit**|External Liquidity Wallet|Member Wallet|`DEP-FOSA-001`|Credits member FOSA balance|
|**Deposit to BOSA / Buy Shares**|Member Wallet|SACCO Treasury Wallet|`BUY-SHARES` / `BOSA-DEP`|Deducts FOSA, increments `shareCapital` or `bosaDeposits`|
|**Loan Disbursement**|SACCO Treasury Wallet|Member Wallet|`LOAN-DISB-104`|Marks loan `ACTIVE`, credits member wallet|
|**Loan Repayment**|Member Wallet|SACCO Treasury Wallet|`LOAN-REPAY-104`|Reduces remaining loan balance|
|**P2P Transfer (`/api/utilities/p2p`)**|Sender Member Wallet|Receiver Member Wallet|`P2P-MEMBER-TX`|Logs transfer for both members inside the same SACCO|
|**Paybill / KPLC / Airtime**|Member Wallet|Mock Biller Wallet|`KPLC-4510293` / `AIRTIME`|Logs utility receipt + `stellarTxHash`|
|**Admin Refund (`/api/admin/.../refund`)**|SACCO Treasury Wallet|Member Wallet|`REFUND-TKT-88`|Marks dispute ticket `RESOLVED` with on-chain proof|

Because every single one of those actions produces a real, verifiable **Transaction Hash** tied to a `sacco_id`, your ticketing system becomes rock-solid: if a member disputes a KPLC payment, a failed loan repayment, or a P2P transfer, that exact hash goes straight onto the ticket for their SACCO's developers to inspect on Stellar.Expert.

  

If this wallet layout makes sense for your app, paste your `prisma/schema.prisma` next and we can map out the exact multi-tenant (`Sacco`) and Stellar fields to add without breaking your existing portals.   