import { centralCall } from "../../../lib/central-server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id || !/^[-_a-zA-Z0-9]+$/.test(id))
      return new Response("Arquivo inválido.", { status: 400 });
    const r = await centralCall("fileGet", { id, stream: true });
    if (r.error) return new Response(r.error, { status: r.code || 403 });
    const filename = String(r.name).replace(/[\r\n"\\]/g, "_");
    const disposition = new URL(request.url).searchParams.has("download")
      ? "attachment"
      : "inline";
    return new Response(r.body, {
      headers: {
        "Content-Type": r.mime,
        "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(filename)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
      },
    });
  } catch {
    return new Response("Não foi possível abrir o arquivo.", { status: 502 });
  }
}
