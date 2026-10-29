import { configured, googleCall } from "../../../lib/google-bridge";
export const dynamic = "force-dynamic";
const response = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function GET() {
  return response({
    configured: configured(),
    siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "",
  });
}
export async function POST(request: Request) {
  if (!configured())
    return response(
      { error: "As integrações ainda não foram conectadas." },
      503,
    );
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return response({ error: "Origem não autorizada." }, 403);
  try {
    const raw = await request.text();
    if (raw.length > 5800000)
      return response(
        { error: "Os arquivos devem somar no máximo 4 MB." },
        413,
      );
    const body = JSON.parse(raw);
    if (
      ![
        "bootstrap",
        "publicInfo",
        "publicRequest",
        "upsert",
        "delete",
      ].includes(body.action)
    )
      return response({ error: "Operação inválida." }, 400);
    // Identity and authorization are checked against the opaque, HttpOnly session in Apps Script.
    if (body.action === "publicRequest") {
      if (!process.env.TURNSTILE_SECRET_KEY)
        return response(
          {
            error:
              "O formulário público ainda aguarda configuração de segurança.",
          },
          503,
        );
      const token = body.payload?.turnstileToken;
      if (typeof token !== "string" || token.length > 2048)
        return response({ error: "Conclua a verificação de segurança." }, 400);
      const verification = (await fetch(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        {
          method: "POST",
          body: new URLSearchParams({
            secret: process.env.TURNSTILE_SECRET_KEY,
            response: token,
          }),
          signal: AbortSignal.timeout(10000),
        },
      ).then((r) => r.json())) as any;
      if (!verification.success || verification.action !== "teacher_request")
        return response(
          {
            error:
              "A verificação expirou. Atualize a página e tente novamente.",
          },
          400,
        );
    }
    const result = await googleCall(
      body.action,
      body.payload,
      body.collection,
      body.record,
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
