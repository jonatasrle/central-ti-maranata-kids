"use client";
import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
export default function SecretInput({ required }: { required: boolean }) {
  const [visible, setVisible] = useState(false), id = useId();
  return <div className="field secret-editor"><label htmlFor={id}><span>{required ? "Senha" : "Nova senha"}</span></label><div className="vault-secret"><input id={id} name="password" type={visible ? "text" : "password"} required={required} maxLength={512} autoComplete="new-password" /><button type="button" className="icon-button" aria-label={visible ? "Ocultar senha digitada" : "Mostrar senha digitada"} aria-pressed={visible} onClick={() => setVisible(value => !value)}>{visible ? <EyeOff size={19} /> : <Eye size={19} />}</button></div>{!required && <small>Deixe em branco para manter a senha atual.</small>}</div>;
}
