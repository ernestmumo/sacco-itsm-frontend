import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  Memo,
  NetworkError,
  Networks,
  NotFoundError,
  Operation,
  StrKey,
  TransactionBuilder,
  TransactionFailedError,
  xdr,
} from "@stellar/stellar-sdk";
import type { Transaction, TransactionSource } from "@stellar/stellar-sdk";
import { prisma } from "@/lib/prisma";
import { decryptStellarSecret, encryptStellarSecret } from "@/lib/crypto";
import { configureNodeNetworkDefaults } from "@/lib/node-network";

configureNodeNetworkDefaults();

// ============================================================================
// SUBPHASE 3A: PURE PROTOCOL CORE, GLOBAL SINGLETONS, SIGNER COLLECTOR & PROBES
// ============================================================================

export const STELLAR_BASE_RESERVE_XLM = "3.0000000" as const;

const MIN_STELLAR_AMOUNT = 0.0000001; // 1 stroop
const MEMO_MAX_UTF8_BYTES = 28;
const LEDGER_FRESHNESS_MAX_AGE_MS = 30_000;
const SYSTEMIC_TX_RESULT_CODES = new Set<string>([
  "tx_too_late",
  "tx_insufficient_fee",
  "tx_internal_error",
]);

export interface StellarConfig {
  network: "TESTNET" | "PUBLIC";
  networkPassphrase: string;
  horizonUrl: string;
  explorerBaseUrl: string;
  assetCode: string;
}

export function getStellarConfig(): StellarConfig {
  const rawNetwork = (process.env.STELLAR_NETWORK || "TESTNET")
    .trim()
    .toUpperCase();
  const isPublic = rawNetwork === "PUBLIC" || rawNetwork === "MAINNET";
  const network: "TESTNET" | "PUBLIC" = isPublic ? "PUBLIC" : "TESTNET";

  const defaultHorizon = isPublic
    ? "https://horizon.stellar.org"
    : "https://horizon-testnet.stellar.org";
  const defaultExplorer = isPublic
    ? "https://stellar.expert/explorer/public"
    : "https://stellar.expert/explorer/testnet";

  const horizonUrl = (process.env.STELLAR_HORIZON_URL || defaultHorizon)
    .trim()
    .replace(/\/+$/, "");
  const explorerBaseUrl = (
    process.env.STELLAR_EXPLORER_BASE_URL || defaultExplorer
  )
    .trim()
    .replace(/\/+$/, "");
  const assetCode = (process.env.STELLAR_ASSET_CODE || "KES").trim();

  return {
    network,
    networkPassphrase: isPublic ? Networks.PUBLIC : Networks.TESTNET,
    horizonUrl,
    explorerBaseUrl,
    assetCode,
  };
}

export function getExplorerTxUrl(txHash: string): string {
  const { explorerBaseUrl } = getStellarConfig();
  return `${explorerBaseUrl}/tx/${encodeURIComponent(txHash)}`;
}

export function getExplorerAccountUrl(publicKey: string): string {
  const { explorerBaseUrl } = getStellarConfig();
  return `${explorerBaseUrl}/account/${encodeURIComponent(publicKey)}`;
}

// ----------------------------------------------------------------------------
// HMR-Safe globalThis Singletons (survives Next.js Turbopack hot reload)
// ----------------------------------------------------------------------------

const globalForStellar = globalThis as unknown as {
  horizonServer: Horizon.Server | undefined;
  walletLocks: Map<string, Promise<unknown>> | undefined;
  kesAssetCache: Asset | undefined;
};

export const horizonServer: Horizon.Server =
  globalForStellar.horizonServer ??
  new Horizon.Server(getStellarConfig().horizonUrl);

export const walletLocks: Map<string, Promise<unknown>> =
  globalForStellar.walletLocks ?? new Map<string, Promise<unknown>>();

if (process.env.NODE_ENV !== "production") {
  globalForStellar.horizonServer = horizonServer;
  globalForStellar.walletLocks = walletLocks;
}

export function clearKesAssetCache(): void {
  globalForStellar.kesAssetCache = undefined;
}

// ----------------------------------------------------------------------------
// Per-Account Sequence Concurrency Lock (FIFO per publicKey, parallel across keys)
// ----------------------------------------------------------------------------

export async function withWalletSequenceLock<T>(
  publicKey: string,
  fn: () => Promise<T>
): Promise<T> {
  const previous = walletLocks.get(publicKey) ?? Promise.resolve();

  // Swallow prior rejection so an earlier failed tx never poisons queued callers
  const runPromise = previous.catch(() => undefined).then(() => fn());

  // Non-rejecting tail marker prevents unhandledRejection while keeping strict ordering
  const tailPromise = runPromise.then(
    () => undefined,
    () => undefined
  );
  walletLocks.set(publicKey, tailPromise);

  try {
    return await runPromise;
  } finally {
    if (walletLocks.get(publicKey) === tailPromise) {
      walletLocks.delete(publicKey);
    }
  }
}

// ----------------------------------------------------------------------------
// Deterministic Amount Formatting & UTF-8 28-Byte Memo Clamping
// ----------------------------------------------------------------------------

export function formatStellarAmount(amount: number): string {
  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    throw new Error("Stellar amount must be a finite number.");
  }
  if (amount <= 0) {
    throw new Error("Stellar amount must be greater than zero.");
  }
  if (amount < MIN_STELLAR_AMOUNT) {
    throw new Error(
      `Stellar amount must be at least ${MIN_STELLAR_AMOUNT} (1 stroop).`
    );
  }
  const formatted = amount.toFixed(7);
  if (formatted === "0.0000000") {
    throw new Error("Stellar amount rounds to zero stroops.");
  }
  return formatted;
}

export function clampStellarMemo(raw: string): string {
  const sanitized = raw
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (Buffer.byteLength(sanitized, "utf8") <= MEMO_MAX_UTF8_BYTES) {
    return sanitized;
  }

  let output = "";
  let usedBytes = 0;

  // Iterate by Unicode code point so multi-byte glyphs/surrogate pairs are never split
  for (const char of Array.from(sanitized)) {
    const charBytes = Buffer.byteLength(char, "utf8");
    if (usedBytes + charBytes > MEMO_MAX_UTF8_BYTES) {
      break;
    }
    output += char;
    usedBytes += charBytes;
  }

  return output.trimEnd();
}

export function buildStellarMemo(prefix: string, ref: string): string {
  const cleanPrefix = prefix
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim();
  const cleanRef = ref
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim();

  const combined =
    cleanPrefix && cleanRef
      ? `${cleanPrefix}-${cleanRef}`
      : cleanPrefix || cleanRef;

  return clampStellarMemo(combined);
}

// ----------------------------------------------------------------------------
// SignerCollector: Enforces Exact Stellar Signature Minimality (Zero tx_bad_auth_extra)
// ----------------------------------------------------------------------------

export interface SignerCollectorOptions {
  fee?: string;
  timeoutSeconds?: number;
  memoText?: string;
}

export class SignerCollector {
  private readonly builder: TransactionBuilder;
  private readonly signers: Map<string, Keypair>;
  private readonly timeoutSeconds: number;
  private readonly memoText?: string;
  private opCount = 0;

  constructor(
    sourceAccount: TransactionSource,
    envelopeSigner: Keypair,
    options: SignerCollectorOptions = {}
  ) {
    if (sourceAccount.accountId() !== envelopeSigner.publicKey()) {
      throw new Error(
        "SignerCollector envelopeSigner public key does not match sourceAccount."
      );
    }

    const { networkPassphrase } = getStellarConfig();
    this.builder = new TransactionBuilder(sourceAccount, {
      fee: options.fee ?? BASE_FEE,
      networkPassphrase,
    });
    this.signers = new Map<string, Keypair>([
      [envelopeSigner.publicKey(), envelopeSigner],
    ]);
    this.timeoutSeconds = options.timeoutSeconds ?? 30;
    this.memoText = options.memoText;
  }

  addOperation(op: xdr.Operation, opSigner?: Keypair): this {
    this.builder.addOperation(op);
    this.opCount += 1;
    if (opSigner) {
      this.signers.set(opSigner.publicKey(), opSigner);
    }
    return this;
  }

  get operationCount(): number {
    return this.opCount;
  }

  get signerPublicKeys(): string[] {
    return Array.from(this.signers.keys());
  }

  buildAndSign(): Transaction {
    if (this.opCount === 0) {
      throw new Error(
        "SignerCollector cannot build a transaction with zero operations."
      );
    }

    if (this.memoText) {
      const clamped = clampStellarMemo(this.memoText);
      if (clamped.length > 0) {
        this.builder.addMemo(Memo.text(clamped));
      }
    }

    const tx = this.builder.setTimeout(this.timeoutSeconds).build();
    tx.sign(...Array.from(this.signers.values()));
    return tx;
  }
}

// ----------------------------------------------------------------------------
// XDR Fee Extraction & Error Taxonomy (SDK v17.5.0 Native Types)
// ----------------------------------------------------------------------------

export function extractFeeStroopsFromResultXdr(
  resultXdr?: string | null
): number | null {
  if (!resultXdr || typeof resultXdr !== "string") {
    return null;
  }

  try {
    const parsed = xdr.TransactionResult.fromXDR(resultXdr, "base64");
    const feeValue = parsed.feeCharged;
    const numeric = Number(feeValue);
    return Number.isSafeInteger(numeric) && numeric >= 0 ? numeric : null;
  } catch {
    return null;
  }
}

export interface StellarSettlementErrorDetails {
  txResultCode: string;
  opResultCodes: string[];
  resultXdr: string | null;
  httpStatus: number | null;
  isSystemic: boolean;
  cause?: unknown;
}

export class StellarSettlementError extends Error {
  readonly txResultCode: string;
  readonly opResultCodes: string[];
  readonly resultXdr: string | null;
  readonly httpStatus: number | null;
  readonly isSystemic: boolean;
  readonly cause?: unknown;

  constructor(message: string, details: StellarSettlementErrorDetails) {
    super(message);
    this.name = "StellarSettlementError";
    this.txResultCode = details.txResultCode;
    this.opResultCodes = details.opResultCodes;
    this.resultXdr = details.resultXdr;
    this.httpStatus = details.httpStatus;
    this.isSystemic = details.isSystemic;
    this.cause = details.cause;
  }
}

function isSystemicFailure(
  txResultCode: string,
  httpStatus: number | null
): boolean {
  if (SYSTEMIC_TX_RESULT_CODES.has(txResultCode)) {
    return true;
  }
  if (httpStatus === null || httpStatus >= 500 || httpStatus === 429) {
    return true;
  }
  return false;
}

export function normalizeStellarError(
  error: unknown,
  context?: string
): StellarSettlementError {
  if (error instanceof StellarSettlementError) {
    return error;
  }

  const prefix = context ? `${context}: ` : "";

  if (error instanceof TransactionFailedError) {
    const { transaction, operations } = error.getResultCodes();
    const txResultCode = String(transaction || "tx_failed");
    const opResultCodes = Array.isArray(operations)
      ? operations.map((code) => String(code))
      : [];
    const data = error.response?.data as
      | { extras?: { result_xdr?: string }; title?: string }
      | undefined;
    const resultXdr =
      typeof data?.extras?.result_xdr === "string"
        ? data.extras.result_xdr
        : null;
    const httpStatus =
      typeof error.response?.status === "number" ? error.response.status : 400;
    const opSummary =
      opResultCodes.length > 0 ? ` [${opResultCodes.join(", ")}]` : "";

    return new StellarSettlementError(
      `${prefix}Stellar transaction rejected (${txResultCode}${opSummary})`,
      {
        txResultCode,
        opResultCodes,
        resultXdr,
        httpStatus,
        isSystemic: isSystemicFailure(txResultCode, httpStatus),
        cause: error,
      }
    );
  }

  if (error instanceof NetworkError) {
    const httpStatus =
      typeof error.response?.status === "number" ? error.response.status : null;
    const data = error.response?.data as
      | {
          title?: string;
          extras?: {
            result_codes?: { transaction?: string; operations?: string[] };
            result_xdr?: string;
          };
        }
      | undefined;

    const txResultCode =
      data?.extras?.result_codes?.transaction ||
      (httpStatus !== null
        ? `horizon_http_${httpStatus}`
        : "horizon_network_error");
    const opResultCodes = Array.isArray(data?.extras?.result_codes?.operations)
      ? data.extras.result_codes.operations.map((code) => String(code))
      : [];
    const resultXdr =
      typeof data?.extras?.result_xdr === "string"
        ? data.extras.result_xdr
        : null;

    return new StellarSettlementError(
      `${prefix}${error.message || data?.title || "Horizon network error"}`,
      {
        txResultCode,
        opResultCodes,
        resultXdr,
        httpStatus,
        isSystemic: isSystemicFailure(txResultCode, httpStatus),
        cause: error,
      }
    );
  }

  const isTimeout =
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError");
  const txResultCode = isTimeout ? "horizon_timeout" : "horizon_network_error";
  const httpStatus = isTimeout ? 504 : null;
  const baseMessage =
    error instanceof Error ? error.message : "Unknown Stellar Horizon error";

  return new StellarSettlementError(`${prefix}${baseMessage}`, {
    txResultCode,
    opResultCodes: [],
    resultXdr: null,
    httpStatus,
    isSystemic: true,
    cause: error,
  });
}

// ----------------------------------------------------------------------------
// Read-Only Horizon Account Inspection & Health Probe
// ----------------------------------------------------------------------------

export interface HorizonAccountInspection {
  exists: boolean;
  hasKesTrustline: boolean;
  kesBalance: number;
  kesBalanceRaw: string;
  xlmBalance: number;
  xlmBalanceRaw: string;
  subentryCount: number;
  sequence: string | null;
}

export async function inspectHorizonAccount(
  publicKey: string,
  issuerPublicKey?: string
): Promise<HorizonAccountInspection> {
  if (!StrKey.isValidEd25519PublicKey(publicKey)) {
    throw new Error("Invalid Stellar Ed25519 public key.");
  }

  const { assetCode } = getStellarConfig();

  try {
    const account = await horizonServer.loadAccount(publicKey);

    let xlmBalanceRaw = "0.0000000";
    let kesBalanceRaw = "0.0000000";
    let hasKesTrustline = false;

    for (const line of account.balances) {
      if (line.asset_type === "native") {
        xlmBalanceRaw = line.balance;
      } else if (
        (line.asset_type === "credit_alphanum4" ||
          line.asset_type === "credit_alphanum12") &&
        line.asset_code === assetCode &&
        (!issuerPublicKey || line.asset_issuer === issuerPublicKey)
      ) {
        hasKesTrustline = true;
        kesBalanceRaw = line.balance;
      }
    }

    return {
      exists: true,
      hasKesTrustline,
      kesBalance: Number.parseFloat(kesBalanceRaw),
      kesBalanceRaw,
      xlmBalance: Number.parseFloat(xlmBalanceRaw),
      xlmBalanceRaw,
      subentryCount: account.subentry_count,
      sequence: account.sequence,
    };
  } catch (error) {
    if (error instanceof NotFoundError) {
      return {
        exists: false,
        hasKesTrustline: false,
        kesBalance: 0,
        kesBalanceRaw: "0.0000000",
        xlmBalance: 0,
        xlmBalanceRaw: "0.0000000",
        subentryCount: 0,
        sequence: null,
      };
    }

    throw normalizeStellarError(
      error,
      `Failed to inspect Horizon account ${publicKey}`
    );
  }
}

const HEALTH_PROBE_TOTAL_BUDGET_MS = 5_000;
const HEALTH_PROBE_PER_ATTEMPT_MAX_MS = 3_500;
const HEALTH_PROBE_RETRY_BACKOFF_MS = 250;

function summarizeNetworkError(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }
  const cause = (error as Error & { cause?: unknown }).cause;
  if (cause && typeof cause === "object") {
    const causeObj = cause as {
      code?: string;
      message?: string;
      errors?: Array<{ code?: string; address?: string; port?: number }>;
    };
    if (Array.isArray(causeObj.errors) && causeObj.errors.length > 0) {
      const details = causeObj.errors
        .map((e) =>
          `${e.code ?? "ERR"}(${e.address ?? "?"}:${e.port ?? "?"})`
        )
        .join(", ");
      return `${error.message} [${causeObj.code ?? "AggregateError"}: ${details}]`;
    }
    if (causeObj.code || causeObj.message) {
      return `${error.message} [${causeObj.code ?? "ERR"}: ${causeObj.message ?? ""}]`;
    }
  }
  return `${error.name}: ${error.message}`;
}

export async function stellarHealthProbe(): Promise<{
  statusCode: number;
  latencyMs: number;
}> {
  configureNodeNetworkDefaults();

  const { horizonUrl } = getStellarConfig();
  const targetUrl = `${horizonUrl}/ledgers?order=desc&limit=1`;
  const startTime = performance.now();
  const deadline = startTime + HEALTH_PROBE_TOTAL_BUDGET_MS;

  let statusCode = 504;
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const remainingMs = Math.floor(deadline - performance.now());
    if (remainingMs <= 200) {
      break;
    }

    const attemptTimeoutMs = Math.min(
      HEALTH_PROBE_PER_ATTEMPT_MAX_MS,
      remainingMs
    );

    try {
      const response = await fetch(targetUrl, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(attemptTimeoutMs),
        cache: "no-store",
      });

      statusCode = response.status;

      if (response.ok) {
        const payload = (await response.json()) as {
          _embedded?: { records?: Array<{ closed_at?: string }> };
        };
        const closedAt = payload?._embedded?.records?.[0]?.closed_at;
        const closedAtMs = closedAt ? Date.parse(closedAt) : Number.NaN;

        if (
          !Number.isFinite(closedAtMs) ||
          Date.now() - closedAtMs > LEDGER_FRESHNESS_MAX_AGE_MS
        ) {
          statusCode = 503;
        }
      }

      lastError = null;
      break; // Received an HTTP response (healthy or 4xx/5xx/stale) — do not retry
    } catch (error) {
      lastError = error;
      statusCode = 504;

      const timeLeftAfterError = deadline - performance.now();
      if (
        attempt < 2 &&
        timeLeftAfterError > HEALTH_PROBE_RETRY_BACKOFF_MS + 400
      ) {
        await new Promise((resolve) =>
          setTimeout(resolve, HEALTH_PROBE_RETRY_BACKOFF_MS)
        );
        continue;
      }
      break;
    }
  }

  if (lastError) {
    console.error(
      `❌ Stellar Horizon Health Probe Failed: ${summarizeNetworkError(lastError)}`
    );
  }

  const latencyMs = Math.floor(performance.now() - startTime);
  return { statusCode, latencyMs };
}

// ============================================================================
// SUBPHASE 3B: CUSTODIAL VAULT BRIDGE, SEQUENCE GUARD & ACCOUNT LIFECYCLE
// ============================================================================

export type SystemWalletSlug =
  | "KES_ISSUER"
  | "EXTERNAL_LIQUIDITY"
  | "BILLER_UTILITIES"
  | "BILLER_AIRTIME";

const MAX_FEE_FLOOR_STROOPS = 1000;
const MAX_FEE_CAP_STROOPS = 100_000;
const BAD_SEQ_BASE_BACKOFF_MS = 350;
const BAD_SEQ_JITTER_MS = 150;

export async function getSystemWalletPublicKey(
  slug: SystemWalletSlug
): Promise<string> {
  const wallet = await prisma.systemWallet.findUnique({
    where: { slug },
    select: { stellarPublicKey: true },
  });

  if (!wallet) {
    throw new Error(
      `SystemWallet '${slug}' not found. Run database seeding (Phase 4) first.`
    );
  }

  return wallet.stellarPublicKey;
}

export async function getKesAsset(): Promise<Asset> {
  if (globalForStellar.kesAssetCache) {
    return globalForStellar.kesAssetCache;
  }

  const issuerPublicKey = await getSystemWalletPublicKey("KES_ISSUER");
  const { assetCode } = getStellarConfig();
  const asset = new Asset(assetCode, issuerPublicKey);

  globalForStellar.kesAssetCache = asset;
  return asset;
}

export async function loadCustodialKeypair(publicKey: string): Promise<Keypair> {
  if (!StrKey.isValidEd25519PublicKey(publicKey)) {
    throw new Error("Invalid Stellar Ed25519 public key.");
  }

  const record = await prisma.custodialSecret.findUnique({
    where: { stellarPublicKey: publicKey },
    select: { secretKeyEncrypted: true },
  });

  if (!record) {
    throw new Error(
      `Custodial signing secret not found for public key ${publicKey}.`
    );
  }

  const plainSeed = decryptStellarSecret(record.secretKeyEncrypted);
  const keypair = Keypair.fromSecret(plainSeed);

  if (keypair.publicKey() !== publicKey) {
    throw new Error(
      `Custodial secret mismatch: decrypted keypair does not match ${publicKey}.`
    );
  }

  return keypair;
}

export interface OnChainBalanceSummary {
  exists: boolean;
  hasKesTrustline: boolean;
  kesBalance: number;
  kesBalanceRaw: string;
  xlmBalance: number;
  xlmBalanceRaw: string;
}

export async function getOnChainBalances(
  publicKey: string
): Promise<OnChainBalanceSummary> {
  const kesAsset = await getKesAsset();
  const inspection = await inspectHorizonAccount(
    publicKey,
    kesAsset.getIssuer()
  );

  return {
    exists: inspection.exists,
    hasKesTrustline: inspection.hasKesTrustline,
    kesBalance: inspection.kesBalance,
    kesBalanceRaw: inspection.kesBalanceRaw,
    xlmBalance: inspection.xlmBalance,
    xlmBalanceRaw: inspection.xlmBalanceRaw,
  };
}

export async function fundViaFriendbot(publicKey: string): Promise<void> {
  if (!StrKey.isValidEd25519PublicKey(publicKey)) {
    throw new Error("Invalid Stellar Ed25519 public key.");
  }

  const { network } = getStellarConfig();
  if (network !== "TESTNET") {
    throw new Error("Friendbot funding is only available on Stellar TESTNET.");
  }

  try {
    await horizonServer.friendbot(publicKey).call();
  } catch (error) {
    const responseData =
      error instanceof NetworkError
        ? (error.response?.data as { detail?: string; title?: string } | undefined)
        : undefined;
    const combinedText = `${error instanceof Error ? error.message : ""} ${responseData?.detail ?? ""} ${responseData?.title ?? ""}`;

    if (/createAccountAlreadyExist/i.test(combinedText)) {
      return;
    }

    if (error instanceof NetworkError && error.response?.status === 429) {
      throw new StellarSettlementError(
        "Stellar Testnet Friendbot rate limit exceeded (HTTP 429). Wait briefly and retry.",
        {
          txResultCode: "friendbot_rate_limited",
          opResultCodes: [],
          resultXdr: null,
          httpStatus: 429,
          isSystemic: true,
          cause: error,
        }
      );
    }

    throw normalizeStellarError(
      error,
      `Friendbot funding failed for ${publicKey}`
    );
  }
}

export async function resolveMaxFeeStroops(): Promise<string> {
  try {
    const baseFee = await horizonServer.fetchBaseFee();
    if (Number.isFinite(baseFee) && baseFee > 0) {
      const doubled = Math.ceil(baseFee * 2);
      const bounded = Math.min(
        Math.max(doubled, MAX_FEE_FLOOR_STROOPS),
        MAX_FEE_CAP_STROOPS
      );
      return String(bounded);
    }
  } catch {
    // Fall back safely to default max fee bid
  }

  return String(MAX_FEE_FLOOR_STROOPS);
}

export interface SequenceGuardedSubmitDeps {
  loadAccount?: (publicKey: string) => Promise<TransactionSource>;
  submitTransaction?: (
    tx: Transaction
  ) => Promise<Horizon.HorizonApi.SubmitTransactionResponse>;
  resolveMaxFee?: () => Promise<string>;
  sleep?: (ms: number) => Promise<void>;
}

export interface SequenceGuardedSubmitParams {
  envelopeSourcePublicKey: string;
  envelopeSigner: Keypair;
  buildOperations: (collector: SignerCollector) => void | Promise<void>;
  memoText?: string;
  timeoutSeconds?: number;
  _deps?: SequenceGuardedSubmitDeps;
}

export interface GuardedSubmitResult {
  submitted: boolean;
  txHash: string | null;
  ledger: number | null;
  feeStroops: number;
  operationsSubmitted: number;
  resultXdr: string | null;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function submitWithSequenceGuard(
  params: SequenceGuardedSubmitParams
): Promise<GuardedSubmitResult> {
  const {
    envelopeSourcePublicKey,
    envelopeSigner,
    buildOperations,
    memoText,
    timeoutSeconds = 30,
    _deps,
  } = params;

  const loadAccount =
    _deps?.loadAccount ?? ((pub: string) => horizonServer.loadAccount(pub));
  const submitTransaction =
    _deps?.submitTransaction ??
    ((tx: Transaction) => horizonServer.submitTransaction(tx));
  const resolveMaxFee = _deps?.resolveMaxFee ?? resolveMaxFeeStroops;
  const sleep = _deps?.sleep ?? defaultSleep;

  return withWalletSequenceLock(envelopeSourcePublicKey, async () => {
    const maxAttempts = 2;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        const [fee, sourceAccount] = await Promise.all([
          resolveMaxFee(),
          loadAccount(envelopeSourcePublicKey),
        ]);

        const collector = new SignerCollector(sourceAccount, envelopeSigner, {
          fee,
          timeoutSeconds,
          memoText,
        });

        await buildOperations(collector);

        if (collector.operationCount === 0) {
          return {
            submitted: false,
            txHash: null,
            ledger: null,
            feeStroops: 0,
            operationsSubmitted: 0,
            resultXdr: null,
          };
        }

        const signedTx = collector.buildAndSign();
        const response = await submitTransaction(signedTx);
        const feeStroops =
          extractFeeStroopsFromResultXdr(response.result_xdr) ?? 0;

        return {
          submitted: true,
          txHash: response.hash,
          ledger: response.ledger,
          feeStroops,
          operationsSubmitted: collector.operationCount,
          resultXdr: response.result_xdr,
        };
      } catch (error) {
        const normalized = normalizeStellarError(
          error,
          `Stellar submission failed for ${envelopeSourcePublicKey}`
        );

        const canRetryBadSeq =
          attempt === 0 && normalized.txResultCode === "tx_bad_seq";
        if (canRetryBadSeq) {
          const backoffMs =
            BAD_SEQ_BASE_BACKOFF_MS +
            Math.floor(Math.random() * BAD_SEQ_JITTER_MS);
          await sleep(backoffMs);
          continue;
        }

        throw normalized;
      }
    }

    throw new StellarSettlementError(
      `Stellar submission exhausted retries for ${envelopeSourcePublicKey}`,
      {
        txResultCode: "tx_bad_seq",
        opResultCodes: [],
        resultXdr: null,
        httpStatus: 400,
        isSystemic: false,
      }
    );
  });
}

export interface IssuerOverride {
  publicKey: string;
  keypair: Keypair;
}

async function resolveIssuerContext(override?: IssuerOverride): Promise<{
  issuerPublicKey: string;
  issuerKeypair: Keypair;
  kesAsset: Asset;
}> {
  const { assetCode } = getStellarConfig();

  if (override) {
    if (!StrKey.isValidEd25519PublicKey(override.publicKey)) {
      throw new Error("Invalid issuerOverride public key.");
    }
    if (override.keypair.publicKey() !== override.publicKey) {
      throw new Error("issuerOverride keypair does not match publicKey.");
    }
    return {
      issuerPublicKey: override.publicKey,
      issuerKeypair: override.keypair,
      kesAsset: new Asset(assetCode, override.publicKey),
    };
  }

  const kesAsset = await getKesAsset();
  const issuerPublicKey = kesAsset.getIssuer();
  if (!issuerPublicKey) {
    throw new Error("Configured KES asset is missing an issuer public key.");
  }
  const issuerKeypair = await loadCustodialKeypair(issuerPublicKey);

  return { issuerPublicKey, issuerKeypair, kesAsset };
}

export interface ReconcileWalletParams {
  publicKey: string;
  keypair: Keypair;
  targetKesBalance: number;
  isIssuer?: boolean;
  memoText?: string;
  issuerOverride?: IssuerOverride;
}

export interface ReconcileWalletResult {
  action: "ALREADY_FUNDED" | "FRIENDBOT_FUNDED" | "PROVISIONED" | "TOPPED_UP";
  txHash: string | null;
  ledger: number | null;
  feeStroops: number;
  operationsSubmitted: number;
  explorerUrl: string | null;
}

export async function reconcileOrProvisionWallet(
  params: ReconcileWalletParams
): Promise<ReconcileWalletResult> {
  const {
    publicKey,
    keypair,
    targetKesBalance,
    isIssuer = false,
    memoText,
    issuerOverride,
  } = params;

  if (!StrKey.isValidEd25519PublicKey(publicKey)) {
    throw new Error("Invalid target Stellar Ed25519 public key.");
  }
  if (keypair.publicKey() !== publicKey) {
    throw new Error("Provided keypair does not match target publicKey.");
  }
  if (
    typeof targetKesBalance !== "number" ||
    !Number.isFinite(targetKesBalance) ||
    targetKesBalance < 0
  ) {
    throw new Error("targetKesBalance must be a finite non-negative number.");
  }

  // Issuer accounts cannot create themselves or hold a trustline to their own asset
  if (isIssuer) {
    const state = await inspectHorizonAccount(publicKey);
    if (!state.exists) {
      await fundViaFriendbot(publicKey);
      return {
        action: "FRIENDBOT_FUNDED",
        txHash: null,
        ledger: null,
        feeStroops: 0,
        operationsSubmitted: 0,
        explorerUrl: getExplorerAccountUrl(publicKey),
      };
    }

    return {
      action: "ALREADY_FUNDED",
      txHash: null,
      ledger: null,
      feeStroops: 0,
      operationsSubmitted: 0,
      explorerUrl: getExplorerAccountUrl(publicKey),
    };
  }

  const { issuerPublicKey, issuerKeypair, kesAsset } =
    await resolveIssuerContext(issuerOverride);

  let provisionedStructure = false;

  const submitResult = await submitWithSequenceGuard({
    envelopeSourcePublicKey: issuerPublicKey,
    envelopeSigner: issuerKeypair,
    memoText,
    buildOperations: async (collector) => {
      provisionedStructure = false;
      const state = await inspectHorizonAccount(publicKey, issuerPublicKey);

      if (!state.exists) {
        provisionedStructure = true;
        collector.addOperation(
          Operation.createAccount({
            destination: publicKey,
            startingBalance: STELLAR_BASE_RESERVE_XLM,
          })
        );
      }

      if (!state.hasKesTrustline) {
        provisionedStructure = true;
        collector.addOperation(
          Operation.changeTrust({
            asset: kesAsset,
            source: publicKey,
          }),
          keypair
        );
      }

      const delta = Number((targetKesBalance - state.kesBalance).toFixed(7));
      if (delta >= MIN_STELLAR_AMOUNT) {
        collector.addOperation(
          Operation.payment({
            destination: publicKey,
            asset: kesAsset,
            amount: formatStellarAmount(delta),
          })
        );
      }
    },
  });

  if (!submitResult.submitted) {
    return {
      action: "ALREADY_FUNDED",
      txHash: null,
      ledger: null,
      feeStroops: 0,
      operationsSubmitted: 0,
      explorerUrl: null,
    };
  }

  return {
    action: provisionedStructure ? "PROVISIONED" : "TOPPED_UP",
    txHash: submitResult.txHash,
    ledger: submitResult.ledger,
    feeStroops: submitResult.feeStroops,
    operationsSubmitted: submitResult.operationsSubmitted,
    explorerUrl: submitResult.txHash
      ? getExplorerTxUrl(submitResult.txHash)
      : null,
  };
}

export interface ReclaimWalletOptions {
  issuerOverride?: IssuerOverride;
  persistDeadLetterOnFailure?: boolean;
  memoText?: string;
}

export interface ReclaimWalletResult {
  reclaimed: boolean;
  status: "RECLAIMED" | "NOT_FOUND_ON_CHAIN" | "FAILED";
  txHash: string | null;
  ledger: number | null;
  feeStroops: number;
  deadLetterSaved: boolean;
  error?: StellarSettlementError;
}

export async function reclaimOrphanedStellarWallet(
  orphanKeypair: Keypair,
  options: ReclaimWalletOptions = {}
): Promise<ReclaimWalletResult> {
  const orphanPub = orphanKeypair.publicKey();
  const persistDeadLetterOnFailure =
    options.persistDeadLetterOnFailure !== false;

  try {
    const { issuerPublicKey, issuerKeypair, kesAsset } =
      await resolveIssuerContext(options.issuerOverride);

    const submitResult = await submitWithSequenceGuard({
      envelopeSourcePublicKey: issuerPublicKey,
      envelopeSigner: issuerKeypair,
      memoText: options.memoText ?? buildStellarMemo("RECLAIM", orphanPub.slice(-8)),
      buildOperations: async (collector) => {
        const state = await inspectHorizonAccount(orphanPub, issuerPublicKey);
        if (!state.exists) {
          return;
        }

        if (state.kesBalance > 0) {
          // Use exact Horizon balance string to avoid IEEE-754 dust blocking changeTrust(limit: "0")
          collector.addOperation(
            Operation.payment({
              destination: issuerPublicKey,
              asset: kesAsset,
              amount: state.kesBalanceRaw,
              source: orphanPub,
            }),
            orphanKeypair
          );
        }

        if (state.hasKesTrustline) {
          collector.addOperation(
            Operation.changeTrust({
              asset: kesAsset,
              limit: "0",
              source: orphanPub,
            }),
            orphanKeypair
          );
        }

        collector.addOperation(
          Operation.accountMerge({
            destination: issuerPublicKey,
            source: orphanPub,
          }),
          orphanKeypair
        );
      },
    });

    if (!submitResult.submitted) {
      return {
        reclaimed: true,
        status: "NOT_FOUND_ON_CHAIN",
        txHash: null,
        ledger: null,
        feeStroops: 0,
        deadLetterSaved: false,
      };
    }

    return {
      reclaimed: true,
      status: "RECLAIMED",
      txHash: submitResult.txHash,
      ledger: submitResult.ledger,
      feeStroops: submitResult.feeStroops,
      deadLetterSaved: false,
    };
  } catch (error) {
    const normalized = normalizeStellarError(
      error,
      `Failed to reclaim orphaned Stellar wallet ${orphanPub}`
    );
    let deadLetterSaved = false;

    if (persistDeadLetterOnFailure) {
      try {
        await prisma.custodialSecret.upsert({
          where: { stellarPublicKey: orphanPub },
          update: {},
          create: {
            stellarPublicKey: orphanPub,
            secretKeyEncrypted: encryptStellarSecret(orphanKeypair.secret()),
            ownerType: "ORPHAN_RECLAIM",
          },
        });
        deadLetterSaved = true;
      } catch (deadLetterError) {
        console.error(
          `❌ Failed to persist ORPHAN_RECLAIM dead-letter secret for ${orphanPub}:`,
          deadLetterError
        );
      }
    }

    return {
      reclaimed: false,
      status: "FAILED",
      txHash: null,
      ledger: null,
      feeStroops: 0,
      deadLetterSaved,
      error: normalized,
    };
  }
}

// ============================================================================
// SUBPHASE 3C: RUNTIME SETTLEMENT ENGINE & ITSM DIAGNOSTIC BRIDGE
// ============================================================================

export interface StellarSettlementParams {
  fromPublicKey: string;
  toPublicKey: string;
  amount: number;
  memoText: string;
  fromKeypairOverride?: Keypair;
  assetOverride?: Asset;
}

export interface StellarSettlementResult {
  txHash: string;
  ledger: number;
  feeStroops: number;
  memo: string;
  fromPublicKey: string;
  toPublicKey: string;
  assetCode: string;
  amountFormatted: string;
  resultXdr: string;
  explorerUrl: string;
}

export async function executeStellarSettlement(
  params: StellarSettlementParams
): Promise<StellarSettlementResult> {
  const {
    fromPublicKey,
    toPublicKey,
    amount,
    memoText,
    fromKeypairOverride,
    assetOverride,
  } = params;

  if (!StrKey.isValidEd25519PublicKey(fromPublicKey)) {
    throw new Error("Invalid source Stellar Ed25519 public key.");
  }
  if (!StrKey.isValidEd25519PublicKey(toPublicKey)) {
    throw new Error("Invalid destination Stellar Ed25519 public key.");
  }
  if (fromPublicKey === toPublicKey) {
    throw new Error("Source and destination Stellar wallets must be different.");
  }
  if (fromKeypairOverride && fromKeypairOverride.publicKey() !== fromPublicKey) {
    throw new Error("fromKeypairOverride public key does not match fromPublicKey.");
  }

  const amountFormatted = formatStellarAmount(amount);
  const memo = clampStellarMemo(memoText);

  const [sourceKeypair, asset] = await Promise.all([
    fromKeypairOverride
      ? Promise.resolve(fromKeypairOverride)
      : loadCustodialKeypair(fromPublicKey),
    assetOverride ? Promise.resolve(assetOverride) : getKesAsset(),
  ]);

  const submitResult = await submitWithSequenceGuard({
    envelopeSourcePublicKey: fromPublicKey,
    envelopeSigner: sourceKeypair,
    memoText: memo,
    buildOperations: (collector) => {
      collector.addOperation(
        Operation.payment({
          destination: toPublicKey,
          asset,
          amount: amountFormatted,
        })
      );
    },
  });

  if (
    !submitResult.submitted ||
    !submitResult.txHash ||
    submitResult.ledger === null
  ) {
    throw new StellarSettlementError(
      "Stellar settlement did not return a confirmed transaction hash.",
      {
        txResultCode: "settlement_incomplete",
        opResultCodes: [],
        resultXdr: submitResult.resultXdr,
        httpStatus: 500,
        isSystemic: true,
      }
    );
  }

  return {
    txHash: submitResult.txHash,
    ledger: submitResult.ledger,
    feeStroops: submitResult.feeStroops,
    memo,
    fromPublicKey,
    toPublicKey,
    assetCode: asset.getCode(),
    amountFormatted,
    resultXdr: submitResult.resultXdr ?? "",
    explorerUrl: getExplorerTxUrl(submitResult.txHash),
  };
}

export interface StellarFailureTelemetryParams {
  error: StellarSettlementError;
  saccoId: string;
  targetEndpoint: string;
  memo?: string;
  fromPublicKey?: string;
  toPublicKey?: string;
  amount?: number;
}

const SYSTEMIC_TICKET_SLA_MS = 60 * 60 * 1000; // 1-hour SLA window

export async function logStellarFailureTelemetry(
  params: StellarFailureTelemetryParams
): Promise<void> {
  const {
    error,
    saccoId,
    targetEndpoint,
    memo,
    fromPublicKey,
    toPublicKey,
    amount,
  } = params;

  try {
    const vendor = await prisma.vendor.findUnique({
      where: { slug: "stellar-horizon" },
      select: { id: true, name: true },
    });

    if (!vendor) {
      return;
    }

    await prisma.webhookLog.create({
      data: {
        vendorId: vendor.id,
        saccoId,
        eventType: error.txResultCode,
        targetEndpoint,
        errorMessage: error.message,
        statusCode: String(error.httpStatus ?? 500),
        resolved: false,
        payload: {
          txResultCode: error.txResultCode,
          opResultCodes: error.opResultCodes,
          resultXdr: error.resultXdr,
          memo: memo ?? null,
          fromPublicKey: fromPublicKey ?? null,
          toPublicKey: toPublicKey ?? null,
          amount: amount ?? null,
          isSystemic: error.isSystemic,
        },
      },
    });

    if (error.isSystemic) {
      const existingTicket = await prisma.ticket.findFirst({
        where: {
          vendorId: vendor.id,
          saccoId,
          status: { in: ["OPEN", "IN_PROGRESS"] },
        },
        select: { id: true },
      });

      if (!existingTicket) {
        await prisma.ticket.create({
          data: {
            saccoId,
            vendorId: vendor.id,
            source: "SYSTEM",
            category: "STELLAR_SETTLEMENT_FAILURE",
            severity: "CRITICAL",
            status: "OPEN",
            summary: `Systemic Stellar Horizon failure (${error.txResultCode}) on ${targetEndpoint}`,
            description: `Automated 1-hour SLA alert triggered by systemic ${vendor.name} settlement error (${error.txResultCode}, HTTP ${error.httpStatus ?? "N/A"}): ${error.message}`,
            slaBreachAt: new Date(Date.now() + SYSTEMIC_TICKET_SLA_MS),
            metadata: {
              txResultCode: error.txResultCode,
              opResultCodes: error.opResultCodes,
              httpStatus: error.httpStatus,
              targetEndpoint,
              memo: memo ?? null,
            },
          },
        });
      }
    }
  } catch (telemetryError) {
    console.error(
      "❌ Failed to record Stellar failure telemetry:",
      telemetryError
    );
  }
}
