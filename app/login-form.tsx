"use client";
import { useState, type FormEvent } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import PublicLinks from "./public-links";
export default function LoginForm({ onSuccess, message = "" }: { onSuccess?: () => Promise<void>; message?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(message);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: String(data.get("username") || "").trim().toLowerCase(), password: String(data.get("password") || "") }) });
      const result = await response.json();
      if (!response.ok || result.error) throw new Error(result.error || "Não foi possível entrar.");
      form.reset();
      if (onSuccess) await onSuccess(); else window.location.assign("/");
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  return (
    <main className="login-page">
      <section className="panel login-card">
        <img src="/assets/maranata-kids.png" alt="Maranata Kids Campo Grande" />
        <h1>Entrar na Central T.I.</h1>
        <p>Use o usuário e a senha cadastrados pelo administrador.</p>
        <form className="form-body" onSubmit={submit}>
          <label className="field"><span>Usuário</span><input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={40} /></label>
          <label className="field"><span>Senha</span><input name="password" type="password" autoComplete="current-password" required maxLength={128} /></label>
          {error && <div className="error-box" role="alert">{error}</div>}
          <button className="btn primary full" disabled={busy} type="submit">
            {busy ? <Loader2 className="spin" size={17} /> : <KeyRound size={17} />} Entrar
          </button>
        </form>
        <small className="hint">Se precisar recuperar o acesso, fale com o administrador.</small>
        <PublicLinks />
      </section>
    </main>
  );
}
