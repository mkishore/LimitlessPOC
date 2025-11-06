import { createDecipheriv, createHash, createCipheriv, randomBytes } from "node:crypto";

import { env } from "@/server/core/env";

const MASTER_KEY = createHash("sha256").update(env.DEV_MASTER_KEY).digest();

export function encrypt(plaintext: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", MASTER_KEY, iv);
  const cipherText = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return Buffer.concat([iv, authTag, cipherText]).toString("base64url");
}

export function decrypt(payload: string) {
  const buffer = Buffer.from(payload, "base64url");
  const iv = buffer.subarray(0, 12);
  const authTag = buffer.subarray(12, 28);
  const cipherText = buffer.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", MASTER_KEY, iv);
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(cipherText), decipher.final()]);
  return plaintext.toString("utf8");
}
