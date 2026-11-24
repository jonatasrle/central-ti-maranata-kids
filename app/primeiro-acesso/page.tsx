"use client";
import { useEffect, useState, type FormEvent } from "react";
export default function FirstAccess() {
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  useEffect(() => {
    setToken(new URLSearchParams(window.location.hash.slice(1)).get("token") || "");
    window.history.replaceState(null, "", window.location.pathname);
    setReady(true);
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !token) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    if (data.get("password") !== data.get("confirmation")) { setError("As senhas devem coincidir."); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, username: data.get("username"), email: data.get("email"), password: data.get("password") }) });
      const result = await response.json();
      if (!response.ok || result.error) throw new Error(result.error || "Não foi possível configurar.");
      form.reset(); setToken(""); setComplete(true);
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  return <main className="login-page"><section className="panel login-card">
    <img src="/assets/maranata-kids.png" alt="Maranata Kids Campo Grande" />
    <h1>Primeiro acesso</h1>
    {complete ? <><p>Administrador cadastrado. Entre com o usuário e a senha que você definiu.</p><a className="btn primary full" href="/entrar">Ir para o login</a></> : !ready ? <p>Carregando…</p> : !token ? <p>Abra o link de configuração fornecido para o administrador.</p> : <>
      <p>Defina seu acesso de administrador da Central T.I.</p>
      <form className="form-body" onSubmit={submit}>
        <label className="field"><span>E-mail para avisos</span><input name="email" type="email" autoComplete="email" defaultValue="jonatasrle@gmail.com" required maxLength={180} /></label>
        <label className="field"><span>Usuário</span><input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} defaultValue="jonatas" minLength={3} maxLength={40} pattern="[a-zA-Z0-9][a-zA-Z0-9._-]{2,39}" required /></label>
        <label className="field"><span>Senha</span><input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
        <label className="field"><span>Confirmar senha</span><input name="confirmation" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></label>
        {error && <div className="error-box" role="alert">{error}</div>}
        <button className="btn primary full" type="submit" disabled={busy}>{busy ? "Configurando…" : "Criar acesso de administrador"}</button>
      </form>
    </>}
  </section></main>;
}
