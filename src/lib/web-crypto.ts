/**
 * Zero-dependency Web Crypto API (crypto.subtle) helpers.
 * Works identically in Node.js 22+ and modern browsers (no native packages).
 */

const PBKDF2_ITERATIONS = 100_000;
const PBKDF2_PREFIX = "pbkdf2$";

const enc = new TextEncoder();
const dec = new TextDecoder();

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[a-f0-9]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(b64, "base64"));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function randomHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export function isPbkdf2Hash(stored: string | null | undefined): boolean {
  return typeof stored === "string" && stored.startsWith(PBKDF2_PREFIX);
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", enc.encode(input));
  return bytesToHex(new Uint8Array(digest));
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function derivePbkdf2Bits(
  secret: string,
  salt: Uint8Array,
  iterations = PBKDF2_ITERATIONS
): Promise<Uint8Array> {
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: toArrayBuffer(salt),
      iterations,
    },
    keyMaterial,
    256
  );
  return new Uint8Array(bits);
}

/** Returns `pbkdf2$<iterations>$<saltHex>$<hashHex>`. */
export async function hashWithPbkdf2(value: string, saltHex?: string): Promise<string> {
  const salt = saltHex ? hexToBytes(saltHex) : null;
  const effectiveSalt = salt || globalThis.crypto.getRandomValues(new Uint8Array(16));
  const derived = await derivePbkdf2Bits(value, effectiveSalt, PBKDF2_ITERATIONS);
  return `${PBKDF2_PREFIX}${PBKDF2_ITERATIONS}$${bytesToHex(effectiveSalt)}$${bytesToHex(derived)}`;
}

export async function verifyPbkdf2(value: string, stored: string): Promise<boolean> {
  if (!isPbkdf2Hash(stored)) return false;
  const parts = stored.split("$");
  if (parts.length !== 4) return false;
  const iterations = Number(parts[1]);
  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 600_000 || !salt || !expected) {
    return false;
  }
  const actual = await derivePbkdf2Bits(value, salt, iterations);
  return constantTimeEqualBytes(actual, expected);
}

export async function signHmacSha256(secret: string, payload: string): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await globalThis.crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return bytesToHex(new Uint8Array(sig));
}

export async function verifyHmacSha256(
  secret: string,
  payload: string,
  sigHex: string
): Promise<boolean> {
  const actualHex = await signHmacSha256(secret, payload);
  const a = hexToBytes(actualHex);
  const b = hexToBytes(sigHex);
  if (!a || !b) return false;
  return constantTimeEqualBytes(a, b);
}

// ============================================================================
// AES-256-GCM Encrypted JSON Backup Envelope (Web Crypto API)
// ============================================================================

export interface EncryptedBackupEnvelope {
  encrypted: true;
  alg: "AES-GCM-256";
  kdf: "PBKDF2-SHA256";
  iterations: number;
  salt: string; // base64
  iv: string; // base64
  ciphertext: string; // base64
  createdAt: string;
}

export function isEncryptedBackupEnvelope(obj: unknown): obj is EncryptedBackupEnvelope {
  if (!obj || typeof obj !== "object") return false;
  const rec = obj as Record<string, unknown>;
  return (
    rec.encrypted === true &&
    rec.alg === "AES-GCM-256" &&
    typeof rec.salt === "string" &&
    typeof rec.iv === "string" &&
    typeof rec.ciphertext === "string"
  );
}

async function deriveAesKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return globalThis.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: toArrayBuffer(salt),
      iterations,
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptJsonBackup(data: unknown, password: string): Promise<EncryptedBackupEnvelope> {
  if (!password || password.length < 4) {
    throw new Error("סיסמת ההצפנה חייבת להכיל לפחות 4 תווים.");
  }
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt, PBKDF2_ITERATIONS);
  const plaintext = enc.encode(JSON.stringify(data));
  const cipherBuf = await globalThis.crypto.subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv) },
    key,
    plaintext
  );
  return {
    encrypted: true,
    alg: "AES-GCM-256",
    kdf: "PBKDF2-SHA256",
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
    createdAt: new Date().toISOString(),
  };
}

export async function decryptJsonBackup(envelope: EncryptedBackupEnvelope, password: string): Promise<unknown> {
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const iterations =
    Number.isInteger(envelope.iterations) && envelope.iterations >= 10_000 && envelope.iterations <= 600_000
      ? envelope.iterations
      : PBKDF2_ITERATIONS;
  const key = await deriveAesKey(password, salt, iterations);
  try {
    const plainBuf = await globalThis.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(ciphertext)
    );
    return JSON.parse(dec.decode(new Uint8Array(plainBuf)));
  } catch {
    throw new Error("סיסמת הפענוח שגויה או שקובץ הגיבוי פגום.");
  }
}
