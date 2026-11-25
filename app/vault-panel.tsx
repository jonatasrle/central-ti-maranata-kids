"use client";
import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, KeyRound, Loader2, Pencil, Plus, Search } from "lucide-react";
import type { Row } from "../lib/central";

export default function VaultPanel({ entries, isAdmin, onEdit, onReveal, onMessage }: { entries: Row[]; isAdmin: boolean; onEdit: (entry?: Row) => void; onReveal: (id: string) => Promise<string>; onMessage: (message: string) => void }) {
  const [search, setSearch] = useState(""), [revealed, setRevealed] = useState<Record<string, string>>({}), [loading, setLoading] = useState("");
  const revision = useRef(0);
  useEffect(() => { revision.current++; setRevealed({}); }, [entries]);
  async function toggle(entry: Row) {
    if (Object.hasOwn(revealed, entry.id)) { setRevealed(current => { const copy = { ...current }; delete copy[entry.id]; return copy; }); return; }
    const currentRevision = revision.current; setLoading(entry.id);
    try { const password = await onReveal(entry.id); if (currentRevision === revision.current) setRevealed(current => ({ ...current, [entry.id]: password })); }
    catch (err) { onMessage((err as Error).message); }
    finally { setLoading(""); }
  }
  const filtered = entries.filter(entry => entry.name.toLowerCase().includes(search.toLowerCase()));
  return <>
    <div className="toolbar">
      <div className="search-input"><Search size={18} /><input placeholder="Buscar credencial" aria-label="Buscar credencial" value={search} onChange={event => setSearch(event.target.value)} /></div>
      {isAdmin && <button className="btn primary" onClick={() => onEdit()}><Plus size={17} /> Adicionar credencial</button>}
    </div>
    <div className="vault-grid">
      {filtered.map(entry => {
        const visible = Object.hasOwn(revealed, entry.id);
        return <section className="panel vault-entry" key={entry.id}>
          <div className="vault-entry-heading"><span className="vault-entry-icon"><KeyRound size={22} /></span><h2>{entry.name}</h2>{isAdmin && <button className="icon-button" aria-label={"Editar credencial " + entry.name} onClick={() => onEdit(entry)}><Pencil size={17} /></button>}</div>
          <div className="vault-secret"><input aria-label={"Senha de " + entry.name} type={visible ? "text" : "password"} value={visible ? revealed[entry.id] : "••••••••"} readOnly autoComplete="off" spellCheck={false} /><button className="icon-button" disabled={!!loading} aria-label={(visible ? "Ocultar senha de " : "Mostrar senha de ") + entry.name} aria-pressed={visible} onClick={() => toggle(entry)}>{loading === entry.id ? <Loader2 size={19} className="spin" /> : visible ? <EyeOff size={19} /> : <Eye size={19} />}</button></div>
        </section>;
      })}
    </div>
    {!filtered.length && <section className="panel"><div className="empty"><span className="empty-icon"><KeyRound size={30} /></span><h3>{entries.length ? "Nenhuma credencial encontrada" : "Nenhuma credencial cadastrada"}</h3><p>{entries.length ? "Confira o nome pesquisado." : isAdmin ? "Adicione o nome e a senha para consultar nesta página." : "As credenciais cadastradas pelo administrador aparecerão aqui."}</p></div></section>}
  </>;
}
