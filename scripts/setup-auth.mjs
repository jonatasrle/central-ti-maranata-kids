import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { encryptPassword, passwordKey, validPassword } from "../lib/passwords.ts";

// Executado localmente pelo administrador. A senha original nunca é impressa.
if (!process.stdin.isTTY) throw new Error("Execute este assistente em um terminal interativo.");
let hidden = false;
const output = new Writable({ write(chunk, _encoding, done) { if (!hidden) process.stdout.write(chunk); done(); } });
const prompt = createInterface({ input: process.stdin, output, terminal: true });
try {
  const username = (await prompt.question("Usuário inicial do administrador: ")).trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username)) throw new Error("Usuário inválido: use 3 a 40 letras, números, pontos, hífens ou sublinhados.");
  process.stdout.write("Senha inicial (mínimo 8 caracteres): "); hidden = true;
  const password = await prompt.question("");
  process.stdout.write("\nConfirme a senha: ");
  const confirmation = await prompt.question("");
  hidden = false; process.stdout.write("\n");
  if (!validPassword(password) || password !== confirmation) throw new Error("As senhas devem coincidir e ter entre 8 e 128 caracteres.");
  const encodedKey = process.env.CENTRAL_PASSWORD_KEY || randomBytes(32).toString("base64");
  const encrypted = encryptPassword(password, passwordKey(encodedKey));
  console.log("\nConfigure na Vercel, como variável protegida:\nCENTRAL_PASSWORD_KEY=" + encodedKey);
  console.log("\nConfigure nas propriedades do Apps Script:\nADMIN_USERNAME=" + username + "\nADMIN_PASSWORD_ENCRYPTED=" + encrypted);
  console.log("\nGuarde a chave fora da planilha. Use a mesma chave em futuras configurações deste sistema.");
} finally { prompt.close(); }
