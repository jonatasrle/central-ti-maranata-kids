import { createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from "node:crypto";

const context = Buffer.from("central-ti.credentials.v1");
export function passwordKey(encoded = process.env.CENTRAL_PASSWORD_KEY): Buffer {
  if (!encoded || !/^[A-Za-z0-9+/]{43}=$/.test(encoded)) throw new Error("Chave de senhas não configurada.");
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32) throw new Error("Chave de senhas inválida.");
  return key;
}
export function validPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 8 && value.length <= 128;
}
export function encryptPassword(password: string, key = passwordKey()): string {
  if (!validPassword(password)) throw new Error("A senha deve ter entre 8 e 128 caracteres.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  cipher.setAAD(context);
  const encrypted = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), encrypted.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
}
export function decryptPassword(value: string, key = passwordKey()): string {
  if (typeof value !== "string" || value.length > 800) throw new Error("Credencial inválida.");
  const parts = value.split(".");
  if (parts.length !== 4 || parts[0] !== "v1" || !parts.slice(1).every((part) => /^[A-Za-z0-9_-]+$/.test(part))) throw new Error("Credencial inválida.");
  const iv = Buffer.from(parts[1], "base64url"), tag = Buffer.from(parts[3], "base64url");
  if (iv.length !== 12 || tag.length !== 16) throw new Error("Credencial inválida.");
  const decipher = createDecipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  decipher.setAAD(context);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(Buffer.from(parts[2], "base64url")), decipher.final()]).toString("utf8");
}
export function passwordsMatch(candidate: string, original: string): boolean {
  const a = Buffer.from(candidate, "utf8"), b = Buffer.from(original, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
