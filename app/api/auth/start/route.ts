import { googleCall } from "../../../../lib/google-bridge";
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return Response.json({ error: "Origem não autorizada." }, { status: 403 });
  try {
    const { email } = await request.json();
    if (
      typeof email !== "string" ||
      !/^\S+@\S+\.\S+$/.test(email) ||
      email.length > 180
    )
      return Response.json(
        { error: "Informe um e-mail válido." },
        { status: 400 },
      );
    const r = await googleCall("loginStart", {
      email: email.toLowerCase().trim(),
    });
    return Response.json(r, { status: r.error ? 400 : 200 });
  } catch {
    return Response.json(
      { error: "Não foi possível solicitar o código." },
      { status: 502 },
    );
  }
}
