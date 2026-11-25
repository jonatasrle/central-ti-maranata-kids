import { timingSafeEqual } from "node:crypto";
import { maintenance } from "../../../lib/server/jobs.js";
import { googleConfigured } from "../../../lib/server/google-client.js";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const received = request.headers.get("authorization") || "";
  const expected = "Bearer " + secret;
  if (!secret || Buffer.byteLength(received) !== Buffer.byteLength(expected) || !timingSafeEqual(Buffer.from(received), Buffer.from(expected))) return Response.json({ error: "Não autorizado." }, { status: 401 });
  if (!googleConfigured()) return Response.json({ error: "Integração pendente." }, { status: 503 });
  try { return Response.json(await maintenance(), { headers: { "Cache-Control": "no-store" } }); }
  catch { return Response.json({ error: "Não foi possível concluir a manutenção." }, { status: 503 }); }
}
