import { centralCall } from "../../../lib/central-server";
import { decryptVaultSecret } from "../../../lib/vault-secrets";
export const runtime = "nodejs";
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return reply({ error: "Origem não autorizada." }, 403);
  try {
    const raw = await request.text();
    if (raw.length > 1024) return reply({ error: "Credencial inválida." }, 400);
    const { id } = JSON.parse(raw);
    if (typeof id !== "string" || !id || id.length > 150) return reply({ error: "Credencial inválida." }, 400);
    const result = await centralCall("vaultReveal", { id });
    if (result.error) return reply({ error: result.error }, result.code || 403);
    return reply({ password: decryptVaultSecret(result.secretCiphertext) });
  } catch {
    return reply({ error: "Não foi possível consultar a credencial." }, 503);
  }
}
