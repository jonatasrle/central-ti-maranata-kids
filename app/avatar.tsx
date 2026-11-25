import type { CSSProperties } from "react";
export default function Avatar({ name, photo = "", small = false }: { name: string; photo?: string; small?: boolean }) {
  const validPhoto = /^data:image\/jpeg;base64,/.test(photo);
  return (
    <span className={"avatar " + (small ? "small" : "")} style={{ "--avatar": ["#e5ecfa", "#fff0e5", "#e7f1de", "#e2f3fc"][(name.charCodeAt(0) || 0) % 4] } as CSSProperties}>
      {validPhoto ? <img src={photo} alt={"Foto de " + name} /> : name.split(" ").filter(Boolean).map(x => x[0]).slice(0, 2).join("")}
    </span>
  );
}
