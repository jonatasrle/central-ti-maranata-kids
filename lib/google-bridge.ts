import { cookies, headers } from "next/headers";
import { createHash } from "node:crypto";
export function configured() {
  return !!(
    process.env.CENTRAL_SCRIPT_URL && process.env.CENTRAL_SCRIPT_SECRET
  );
}
export async function googleCall(
  action: string,
  payload?: unknown,
  collection?: string,
  record?: unknown,
) {
  const url = process.env.CENTRAL_SCRIPT_URL,
    secret = process.env.CENTRAL_SCRIPT_SECRET;
  if (!url || !secret)
    throw new Error("As conexões Google ainda não foram configuradas.");
  if (
    !/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(
      url,
    )
  )
    throw new Error("Endereço da integração Google inválido.");
  const requestHeaders = await headers();
  const requestKey = createHash("sha256")
    .update(
      (requestHeaders.get("x-vercel-forwarded-for") ||
        requestHeaders.get("x-forwarded-for") ||
        "local") + secret,
    )
    .digest("hex");
  const jar = await cookies();
  const session = jar.get("central_session")?.value || "";
  const upstream = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      secret,
      session,
      action,
      requestKey,
      payload:
        payload && typeof payload === "object"
          ? { ...payload, requestKey }
          : payload,
      collection,
      record,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(55000),
  });
  if (!upstream.ok)
    throw new Error("Não foi possível acessar a integração Google.");
  return upstream.json() as Promise<any>;
}
