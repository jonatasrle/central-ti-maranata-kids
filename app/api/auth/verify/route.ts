import { cookies } from "next/headers";
import { googleCall } from "../../../../lib/google-bridge";
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return Response.json({ error: "Origem não autorizada." }, { status: 403 });
  try {
    const { email, code } = await request.json();
    if (
      typeof email !== "string" ||
      typeof code !== "string" ||
      !/^\d{6}$/.test(code)
    )
      return Response.json({ error: "Código inválido." }, { status: 400 });
    const r = await googleCall("loginVerify", {
      email: email.toLowerCase().trim(),
      code,
    });
    if (r.error) return Response.json({ error: r.error }, { status: 401 });
    if (!r.token)
      return Response.json({ error: "Sessão inválida." }, { status: 502 });
    const jar = await cookies();
    jar.set("central_session", r.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 8 * 60 * 60,
      path: "/",
    });
    return Response.json({ ok: true });
  } catch {
    return Response.json(
      { error: "Não foi possível entrar." },
      { status: 502 },
    );
  }
}
