/**
 * Client-side Zero-Trust End-to-End Encryption (AES-256-GCM + PBKDF2-SHA256).
 * Keys and passphrases never leave the browser.
 */

export interface E2EEEnvelope {
  alg: "AES-256-GCM";
  kdf: "PBKDF2-SHA256";
  iterations: number;
  salt: string; // base64
  iv: string; // base64
  ciphertext: string; // base64
}

const PBKDF2_ITERATIONS = 100_000;

export function isCryptoSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.crypto !== "undefined" &&
    typeof window.crypto.subtle !== "undefined"
  );
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64.trim());
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptWithPassphrase(
  plainText: string,
  passphrase: string
): Promise<string> {
  if (!isCryptoSupported()) {
    throw new Error("Trình duyệt này không hỗ trợ Web Crypto API.");
  }
  if (!plainText) {
    throw new Error("Vui lòng nhập nội dung cần mã hóa.");
  }
  if (passphrase.length < 6) {
    throw new Error("Mật khẩu mã hóa cần tối thiểu 6 ký tự.");
  }

  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const enc = new TextEncoder();

  const cipherBuf = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    enc.encode(plainText)
  );

  const envelope: E2EEEnvelope = {
    alg: "AES-256-GCM",
    kdf: "PBKDF2-SHA256",
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
  };

  return JSON.stringify(envelope, null, 2);
}

export async function decryptWithPassphrase(
  envelopeJson: string,
  passphrase: string
): Promise<string> {
  if (!isCryptoSupported()) {
    throw new Error("Trình duyệt này không hỗ trợ Web Crypto API.");
  }
  if (!passphrase) {
    throw new Error("Vui lòng nhập mật khẩu giải mã.");
  }

  let parsed: E2EEEnvelope;
  try {
    parsed = JSON.parse(envelopeJson) as E2EEEnvelope;
  } catch {
    throw new Error("Dữ liệu mã hóa không đúng định dạng JSON E2EE.");
  }

  if (parsed.alg !== "AES-256-GCM" || !parsed.salt || !parsed.iv || !parsed.ciphertext) {
    throw new Error("Thiếu thông tin chữ ký/mã hóa hợp lệ.");
  }

  const salt = base64ToBytes(parsed.salt);
  const iv = base64ToBytes(parsed.iv);
  const ciphertext = base64ToBytes(parsed.ciphertext);
  const key = await deriveKey(passphrase, salt);

  try {
    const plainBuf = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    throw new Error("Sai mật khẩu hoặc dữ liệu mã hóa đã bị thay đổi.");
  }
}
