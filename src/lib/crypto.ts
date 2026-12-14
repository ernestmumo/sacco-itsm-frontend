import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { StrKey } from "@stellar/stellar-sdk";

const ALGORITHM = "aes-256-gcm" as const;
const PAYLOAD_VERSION = "v1" as const;
const IV_BYTE_LENGTH = 12;
const AUTH_TAG_BYTE_LENGTH = 16;
const MASTER_KEY_HEX_REGEX = /^[0-9a-fA-F]{64}$/;
const HEX_REGEX = /^[0-9a-fA-F]+$/;

function getMasterEncryptionKey(): Buffer {
  const rawHex = process.env.STELLAR_MASTER_ENCRYPTION_KEY?.trim();

  if (!rawHex) {
    throw new Error("STELLAR_MASTER_ENCRYPTION_KEY environment variable is not set.");
  }

  if (!MASTER_KEY_HEX_REGEX.test(rawHex)) {
    throw new Error(
      "STELLAR_MASTER_ENCRYPTION_KEY must be exactly 64 hexadecimal characters (32 bytes)."
    );
  }

  return Buffer.from(rawHex, "hex");
}

export function encryptStellarSecret(plainSeed: string): string {
  if (typeof plainSeed !== "string" || !StrKey.isValidEd25519SecretSeed(plainSeed)) {
    throw new Error("Invalid Stellar Ed25519 secret seed.");
  }

  const key = getMasterEncryptionKey();
  const iv = randomBytes(IV_BYTE_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_BYTE_LENGTH,
  });

  const ciphertext = Buffer.concat([cipher.update(plainSeed, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${PAYLOAD_VERSION}:${iv.toString("hex")}:${authTag.toString("hex")}:${ciphertext.toString("hex")}`;
}

export function decryptStellarSecret(encryptedPayload: string): string {
  if (typeof encryptedPayload !== "string") {
    throw new Error("Invalid encrypted Stellar secret payload.");
  }

  const parts = encryptedPayload.split(":");
  if (parts.length !== 4) {
    throw new Error("Malformed encrypted Stellar secret payload format.");
  }

  const [version, ivHex, authTagHex, cipherHex] = parts;

  if (version !== PAYLOAD_VERSION) {
    throw new Error(
      `Unsupported encrypted Stellar secret payload version: ${version || "empty"}.`
    );
  }

  if (!HEX_REGEX.test(ivHex) || ivHex.length !== IV_BYTE_LENGTH * 2) {
    throw new Error("Invalid IV encoding or length in Stellar secret payload.");
  }

  if (!HEX_REGEX.test(authTagHex) || authTagHex.length !== AUTH_TAG_BYTE_LENGTH * 2) {
    throw new Error("Invalid authentication tag encoding or length in Stellar secret payload.");
  }

  if (!HEX_REGEX.test(cipherHex) || cipherHex.length === 0 || cipherHex.length % 2 !== 0) {
    throw new Error("Invalid ciphertext encoding in Stellar secret payload.");
  }

  const key = getMasterEncryptionKey();
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  const ciphertext = Buffer.from(cipherHex, "hex");

  let decrypted: Buffer;
  try {
    const decipher = createDecipheriv(ALGORITHM, key, iv, {
      authTagLength: AUTH_TAG_BYTE_LENGTH,
    });
    decipher.setAuthTag(authTag);
    decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    throw new Error("Failed to decrypt or authenticate Stellar secret payload.");
  }

  const plainSeed = decrypted.toString("utf8");
  if (!StrKey.isValidEd25519SecretSeed(plainSeed)) {
    throw new Error("Decrypted payload is not a valid Stellar Ed25519 secret seed.");
  }

  return plainSeed;
}
