import crypto from "node:crypto";
import config from "../config/config.js";

const PREFIX = "enc:v1:";
const IV_LENGTH = 12;

function getEncryptionKey() {
  const raw = String(
    config?.TOKEN_ENCRYPTION_KEY || process.env.TOKEN_ENCRYPTION_KEY || ""
  ).trim();
  if (!raw) return null;
  if (/^[0-9a-f]{64}$/i.test(raw)) {
    return Buffer.from(raw, "hex");
  }
  return crypto.createHash("sha256").update(raw).digest();
}

/**
 * Encrypt a sensitive token at rest using AES-256-GCM when TOKEN_ENCRYPTION_KEY is set.
 * Falls back cleanly to plaintext if no encryption key is configured (local dev).
 */
export const encryptToken = (plaintext) => {
  if (!plaintext || typeof plaintext !== "string") return "";
  if (plaintext.startsWith(PREFIX)) return plaintext;

  const key = getEncryptionKey();
  if (!key) return plaintext;

  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
};

/**
 * Decrypt a token previously encrypted by encryptToken.
 * Transparently returns legacy plaintext tokens so existing connections keep working.
 */
export const decryptToken = (stored) => {
  if (!stored || typeof stored !== "string") return "";
  if (!stored.startsWith(PREFIX)) return stored;

  const key = getEncryptionKey();
  if (!key) return "";

  try {
    const parts = stored.slice(PREFIX.length).split(":");
    if (parts.length !== 3) return "";
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivHex, "hex")
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return "";
  }
};

export default {
  encryptToken,
  decryptToken,
};
