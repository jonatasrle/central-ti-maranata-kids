import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { passwordKey } from "./passwords.ts";

const context = Buffer.from("central-ti.vault.v1");
export function validVaultSecret(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 512;
}
export function encryptVaultSecret(value: string, key = passwordKey()): string {
  if (!validVaultSecret(value)) throw new Error("Informe uma senha de até 512 caracteres.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  cipher.setAAD(context);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), encrypted.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
}
export function decryptVaultSecret(value: string, key = passwordKey()): string {
  if (typeof value !== "string" || value.length > 3000) throw new Error("Credencial inválida.");
  const parts = value.split(".");
  if (parts.length !== 4 || parts[0] !== "v1" || !parts.slice(1).every(part => /^[A-Za-z0-9_-]+$/.test(part))) throw new Error("Credencial inválida.");
  const iv = Buffer.from(parts[1], "base64url"), tag = Buffer.from(parts[3], "base64url");
  if (iv.length !== 12 || tag.length !== 16) throw new Error("Credencial inválida.");
  const decipher = createDecipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  decipher.setAAD(context);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(Buffer.from(parts[2], "base64url")), decipher.final()]).toString("utf8");
}
