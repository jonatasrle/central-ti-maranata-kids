"use client";
import { PRINT_PAPERS } from "../lib/print-request";
export default function PaperField() {
  return (
    <div className="paper-field">
      <label className="field">
        <span>Tipo de papel</span>
        <select name="paper" defaultValue="A4 comum" required>
          {PRINT_PAPERS.map(paper => <option key={paper}>{paper}</option>)}
        </select>
      </label>
    </div>
  );
}
