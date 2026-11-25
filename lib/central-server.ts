import { cookies, headers } from "next/headers";
import { createHash } from "node:crypto";
import { runCentral } from "./server/runtime.js";
import { googleConfigured } from "./server/google-client.js";
import { after } from "next/server";
import { drainEmailQueue } from "./server/jobs.js";
export const configured = googleConfigured;
export async function centralCall(action: string, payload?: unknown, collection?: string, record?: unknown, returnState = false) {
  if (!configured()) throw new Error("A conexão direta com o Google ainda não foi configurada.");
  const requestHeaders = await headers();
  const source = requestHeaders.get("x-vercel-forwarded-for") || requestHeaders.get("x-forwarded-for") || "local";
  const requestKey = createHash("sha256").update(source + process.env.CENTRAL_PASSWORD_KEY).digest("hex");
  const result = await runCentral(action, payload && typeof payload === "object" ? payload : {}, collection, record, (await cookies()).get("central_session")?.value || "", requestKey, returnState);
  if (result.emailQueued) after(async () => { try { await drainEmailQueue(); } catch { /* A fila persistida será retomada pela manutenção. */ } });
  return result;
}
