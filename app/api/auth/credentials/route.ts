import { googleCall } from "../../../../lib/google-bridge";
import { decryptPassword } from "../../../../lib/passwords";
export const runtime = "nodejs";
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return reply({ error: "Origem não autorizada." }, 403);
  try {
    const { memberId } = await request.json();
    if (typeof memberId !== "string" || memberId.length > 150) return reply({ error: "Integrante inválido." }, 400);
    // Apps Script checks the actual session and administrator role before returning any credential.
    const result = await googleCall("credentialGet", { memberId });
    if (result.error) return reply({ error: result.error }, result.code || 403);
    return reply({ password: decryptPassword(result.passwordCiphertext) });
  } catch {
    return reply({ error: "Não foi possível consultar a senha." }, 503);
  }
}
