"use client";
import { useState } from "react";
export default function PaperField() {
  const [paper, setPaper] = useState("A4 comum");
  return <div className="paper-field">
    <label className="field"><span>Tipo de papel</span><select name="paper" value={paper} onChange={event => setPaper(event.target.value)}><option>A4 comum</option><option>Cartolina</option><option>Papel fotográfico</option><option>Outro</option></select></label>
    {paper === "Outro" && <label className="field"><span>Qual tipo de papel?</span><input name="paperOther" required maxLength={100} placeholder="Ex.: papel adesivo" /></label>}
  </div>;
}
