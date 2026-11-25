import { cookies } from "next/headers";
import { centralCall } from "../../../../lib/central-server";
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return Response.json({ error: "Origem não autorizada." }, { status: 403 });
  try {
    await centralCall("logout");
  } catch {}
  const jar = await cookies();
  jar.delete("central_session");
  return Response.json({ ok: true });
}
