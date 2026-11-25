import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
// Utilitário local do proprietário; não solicita senhas pelo chat.
if (!process.argv[2]) throw new Error("Uso: npm run google:connect -- /caminho/cliente-oauth.json");
const credentials = JSON.parse(await readFile(process.argv[2], "utf8")).installed;
if (!credentials?.client_id || !credentials.client_secret) throw new Error("Use o JSON de um cliente OAuth do tipo Aplicativo para computador.");
const scopes = ["openid", "https://www.googleapis.com/auth/userinfo.email", "https://www.googleapis.com/auth/spreadsheets", "https://www.googleapis.com/auth/drive", "https://www.googleapis.com/auth/gmail.send"];
const state = randomBytes(32).toString("base64url"), verifier = randomBytes(48).toString("base64url");
let resolveCode, rejectCode;
const codePromise = new Promise((resolve, reject) => { resolveCode = resolve; rejectCode = reject; });
const server = createServer((request, response) => {
  const url = new URL(request.url, "http://127.0.0.1"), received = url.searchParams.get("state") || "";
  if (Buffer.byteLength(received) !== Buffer.byteLength(state) || !timingSafeEqual(Buffer.from(received), Buffer.from(state))) { response.writeHead(403).end("Solicitação inválida."); return; }
  if (!url.searchParams.get("code")) { response.writeHead(400).end("Autorização não concluída."); rejectCode(new Error("Google não concedeu autorização.")); return; }
  response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" }).end("Autorização recebida. Volte ao terminal para conferir o resultado.");
  resolveCode(url.searchParams.get("code"));
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const redirect = `http://127.0.0.1:${server.address().port}`;
const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
url.search = new URLSearchParams({ client_id: credentials.client_id, redirect_uri: redirect, response_type: "code", scope: scopes.join(" "), access_type: "offline", prompt: "consent", login_hint: "ti.mkidscg@gmail.com", state, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" }).toString();
console.log("Abra o endereço no navegador e use somente ti.mkidscg@gmail.com:\n" + url);
const timeout = setTimeout(() => rejectCode(new Error("A autorização expirou.")), 10 * 60000);
try {
  const code = await codePromise;
  const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ client_id: credentials.client_id, client_secret: credentials.client_secret, code, code_verifier: verifier, redirect_uri: redirect, grant_type: "authorization_code" }), signal: AbortSignal.timeout(15000) });
  const token = await response.json();
  if (!response.ok || !token.refresh_token || !scopes.filter(scope => scope !== "openid").every(scope => token.scope?.split(" ").includes(scope))) throw new Error("A autorização não incluiu todos os acessos necessários.");
  const profileResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", { headers: { Authorization: "Bearer " + token.access_token }, signal: AbortSignal.timeout(15000) });
  const profile = await profileResponse.json();
  if (!profileResponse.ok || profile.email !== "ti.mkidscg@gmail.com" || !profile.verified_email) throw new Error("Foi usada outra conta Google. Nenhuma configuração foi salva.");
  const env = { GOOGLE_ACCOUNT_EMAIL: profile.email, GOOGLE_CLIENT_ID: credentials.client_id, GOOGLE_CLIENT_SECRET: credentials.client_secret, GOOGLE_REFRESH_TOKEN: token.refresh_token };
  await writeFile(".env.google.local", Object.entries(env).map(([key, value]) => key + "=" + JSON.stringify(value)).join("\n") + "\n", { mode: 0o600, flag: "wx" });
  console.log("Configuração salva em .env.google.local, ignorado pelo Git. Importe na Vercel como segredos de produção. Não envie o arquivo pelo chat nem o versione.");
} finally { clearTimeout(timeout); server.close(); }
