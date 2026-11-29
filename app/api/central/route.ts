import { configured, centralCall } from "../../../lib/central-server";
import { encryptPassword, validPassword } from "../../../lib/passwords";
import { encryptVaultSecret, validVaultSecret } from "../../../lib/vault-secrets";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const response = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function GET() {
  return response({
    configured: configured(),
    preview: !configured() && process.env.VERCEL_ENV !== "production",
  });
}
export async function POST(request: Request) {
  if (!configured())
    return response(
      { error: "As integrações ainda não foram conectadas.", configured: false, preview: process.env.VERCEL_ENV !== "production" },
      503,
    );
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return response({ error: "Origem não autorizada." }, 403);
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 4400000)
      return response(
        { error: "Envio muito grande. Atualize a página para enviar os anexos separadamente." },
        413,
      );
    let body;
    try { body = JSON.parse(raw); } catch { return response({ error: "Requisição inválida." }, 400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return response({ error: "Requisição inválida." }, 400);
    if (
      ![
        "bootstrap",
        "requestUpdates",
        "publicInfo",
        "publicRequest",
        "publicRequestUpload",
        "publicRequestUploadStart",
        "publicRequestUploadChunk",
        "profileUpdate",
        "schedulePublish",
        "upsert",
        "delete",
      ].includes(body.action)
    )
      return response({ error: "Operação inválida." }, 400);
    // Identidade e autorização são conferidas no servidor da Vercel.
    if (body.action === "upsert" && body.collection === "vault") {
      const record = body.record;
      if (!record || typeof record !== "object") return response({ error: "Credencial inválida." }, 400);
      const password = record.password;
      delete record.password;
      delete record.secretCiphertext;
      if (password !== undefined && password !== "") {
        if (!validVaultSecret(password)) return response({ error: "Informe uma senha de até 512 caracteres." }, 400);
        record.secretCiphertext = encryptVaultSecret(password);
      }
    }
    if (body.action === "upsert" && body.collection === "members") {
      const record = body.record;
      if (!record || typeof record !== "object") return response({ error: "Integrante inválido." }, 400);
      const password = record.password;
      delete record.password;
      delete record.passwordCiphertext;
      if (password !== undefined && password !== "") {
        if (!validPassword(password)) return response({ error: "A senha deve ter entre 8 e 128 caracteres." }, 400);
        record.passwordCiphertext = encryptPassword(password);
      }
    }
    const result = await centralCall(
      body.action,
      body.payload,
      body.collection,
      body.record,
      body.returnState === true,
    );
    return response(result, result.error ? result.code || 400 : 200);
  } catch {
    return response(
      {
        error:
          "Não foi possível concluir. Confira a conexão e tente novamente.",
      },
      502,
    );
  }
}
