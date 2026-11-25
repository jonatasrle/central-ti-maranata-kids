import { timingSafeEqual } from "node:crypto";
import { centralCall } from "../../../lib/central-server";
import { encryptPassword, validPassword } from "../../../lib/passwords";
export const runtime = "nodejs";
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return reply({ error: "Origem não autorizada." }, 403);
  try {
    const raw = await request.text();
    if (raw.length > 4096) return reply({ error: "Configuração inválida." }, 400);
    const body = JSON.parse(raw);
    const expected = process.env.CENTRAL_SETUP_TOKEN;
    if (!expected || expected.length < 40 || typeof body.token !== "string" || Buffer.byteLength(body.token) !== Buffer.byteLength(expected) || !timingSafeEqual(Buffer.from(body.token), Buffer.from(expected)))
      return reply({ error: "Link de configuração inválido ou indisponível." }, 404);
    if (typeof body.username !== "string" || !/^[a-z0-9][a-z0-9._-]{2,39}$/.test(body.username.trim().toLowerCase()) || !validPassword(body.password) || typeof body.email !== "string" || body.email.length > 180 || !/^\S+@\S+\.\S+$/.test(body.email.trim()))
      return reply({ error: "Confira os dados. A senha deve ter entre 8 e 128 caracteres." }, 400);
    const result = await centralCall("initialAccountSetup", { username: body.username.trim().toLowerCase(), email: body.email.trim().toLowerCase(), passwordCiphertext: encryptPassword(body.password) });
    return reply(result, result.error ? result.code || 400 : 200);
  } catch {
    return reply({ error: "Não foi possível concluir a configuração. Tente novamente." }, 503);
  }
}
