import { cookies } from "next/headers";
import { googleCall } from "../../../../lib/google-bridge";
import { passwordKey, decryptPassword, passwordsMatch } from "../../../../lib/passwords";
export const runtime = "nodejs";
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return reply({ error: "Origem não autorizada." }, 403);
  try {
    const raw = await request.text();
    if (raw.length > 2048) return reply({ error: "Usuário ou senha inválidos." }, 400);
    const { username, password } = JSON.parse(raw);
    if (typeof username !== "string" || !/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username.trim().toLowerCase()) || typeof password !== "string" || password.length < 1 || password.length > 128) return reply({ error: "Usuário ou senha inválidos." }, 401);
    const key = passwordKey();
    const prepared = await googleCall("passwordLoginPrepare", { username: username.trim().toLowerCase() });
    if (prepared.error) return reply({ error: prepared.error }, prepared.code || 401);
    let verified = false;
    if (prepared.passwordCiphertext) verified = passwordsMatch(password, decryptPassword(prepared.passwordCiphertext, key));
    const result = await googleCall("passwordLoginFinish", { ticket: prepared.ticket, verified });
    if (result.error || !result.token) return reply({ error: result.error || "Usuário ou senha inválidos." }, result.code || 401);
    const jar = await cookies();
    jar.set("central_session", result.token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 8 * 60 * 60, path: "/" });
    return reply({ ok: true });
  } catch {
    return reply({ error: "Não foi possível entrar. Confira com o administrador se o acesso já foi configurado." }, 503);
  }
}
