import { googleCall } from "../../../lib/google-bridge";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (!id || !/^[-_a-zA-Z0-9]+$/.test(id))
      return new Response("Arquivo inválido.", { status: 400 });
    const r = await googleCall("fileGet", { id });
    if (r.error) return new Response(r.error, { status: r.code || 403 });
    const filename = String(r.name).replace(/[\r\n"\\]/g, "_");
    const disposition = new URL(request.url).searchParams.has("download")
      ? "attachment"
      : "inline";
    return new Response(Buffer.from(r.base64, "base64"), {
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
