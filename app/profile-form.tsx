"use client";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, Loader2, Save, Trash2 } from "lucide-react";
import Avatar from "./avatar";
import type { Row } from "../lib/central";

export type ProfileValues = { name: string; username: string; avatar: string };
async function thumbnail(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) throw new Error("Escolha uma imagem JPG, PNG ou WEBP de até 5 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = new window.Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 80000000) throw new Error("Escolha uma imagem menor.");
    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Não foi possível preparar a foto.");
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    for (const size of [256, 192, 128]) {
      canvas.width = size; canvas.height = size;
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, size, size);
      ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, size, size);
      for (const quality of [.86, .7, .5]) {
        const result = canvas.toDataURL("image/jpeg", quality);
        if (result.length <= 32000) return result;
      }
    }
    throw new Error("Não foi possível reduzir a foto. Escolha outra imagem.");
  } finally { URL.revokeObjectURL(url); }
}

export default function ProfileForm({ member, onSave, onCancel }: { member: Row; onSave: (values: ProfileValues) => Promise<void>; onCancel: () => void }) {
  const [avatar, setAvatar] = useState(member.avatar || ""), [photoBusy, setPhotoBusy] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = "";
    if (!file) return;
    setError(""); setPhotoBusy(true);
    try { setAvatar(await thumbnail(file)); } catch (err) { setError((err as Error).message || "Não foi possível abrir a foto."); }
    finally { setPhotoBusy(false); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy || photoBusy) return;
    const form = new FormData(event.currentTarget); setBusy(true); setError("");
    try { await onSave({ name: String(form.get("name") || "").trim(), username: String(form.get("username") || "").trim().toLowerCase(), avatar }); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  return <form className="form-body profile-form" onSubmit={submit}>
    <div className="profile-photo-editor">
      <Avatar name={member.name} photo={avatar} />
      <div>
        <label className="btn subtle photo-picker">
          {photoBusy ? <Loader2 size={17} className="spin" /> : <Camera size={17} />} {photoBusy ? "Preparando foto…" : "Escolher foto"}
          <input className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={choosePhoto} disabled={busy || photoBusy} aria-label="Escolher foto de perfil" />
        </label>
        <p className="hint">JPG, PNG ou WEBP. Até 5 MB.</p>
        {avatar && <button type="button" className="text-button" disabled={busy || photoBusy} onClick={() => setAvatar("")}><Trash2 size={15} /> Remover foto</button>}
      </div>
    </div>
    <label className="field"><span>Nome</span><input name="name" defaultValue={member.name} required maxLength={120} autoComplete="name" /></label>
    <label className="field"><span>Usuário de login</span><input name="username" defaultValue={member.username || ""} required minLength={3} maxLength={40} pattern={"[A-Za-z0-9][A-Za-z0-9._\\-]{2,39}"} autoComplete="username" autoCapitalize="none" spellCheck={false} /><small>Use este usuário para entrar na Central.</small></label>
    {error && <p className="error-box" role="alert">{error}</p>}
    <footer className="form-footer"><button type="button" className="btn subtle" onClick={onCancel} disabled={busy}>Cancelar</button><button className="btn primary" disabled={busy || photoBusy}>{busy ? <Loader2 size={17} className="spin" /> : <Save size={17} />} Salvar perfil</button></footer>
  </form>;
}
