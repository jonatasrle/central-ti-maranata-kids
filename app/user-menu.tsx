"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, LogOut, UserRound, Users } from "lucide-react";
import Avatar from "./avatar";

export default function UserMenu({ name, role, photo, onProfile, onLogout, onPreview }: { name: string; role: string; photo?: string; onProfile: () => void; onLogout: () => void; onPreview?: () => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  const activate = (action: () => void) => { setOpen(false); trigger.current?.focus(); action(); };
  return (
    <div className="kids-account" ref={root} onKeyDown={event => {
      if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); }
      if (!open || !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const items = Array.from(root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') || []);
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      items[event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
    }}>
      <button className="kids-user" ref={trigger} aria-label={"Menu do usuário: " + name} aria-haspopup="menu" aria-expanded={open} aria-controls="user-account-menu" onClick={() => setOpen(value => !value)} onKeyDown={event => { if (!open && ["ArrowDown", "ArrowUp"].includes(event.key)) { event.preventDefault(); setOpen(true); } }}>
        <Avatar name={name} photo={photo} small />
        <span><b>{name}</b><small>{role}</small></span>
        <ChevronDown size={15} />
      </button>
      {open && <div className="kids-user-menu" id="user-account-menu" role="menu" aria-label="Minha conta">
        <button role="menuitem" onClick={() => activate(onProfile)}><UserRound size={18} /> Configurar perfil</button>
        {onPreview && <button role="menuitem" onClick={() => activate(onPreview)}><Users size={18} /> Trocar perfil de teste</button>}
        <button role="menuitem" onClick={() => activate(onLogout)}><LogOut size={18} /> Sair</button>
      </div>}
    </div>
  );
}
