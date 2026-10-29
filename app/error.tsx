"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="loading">
      <img src="/assets/maranata-kids.png" alt="Maranata Kids Campo Grande" />
      <h1>Erro ao carregar a Central</h1>
      <p>Não foi possível abrir a Central neste momento.</p>
      <button className="btn primary" onClick={reset}>
        Recarregar a página
      </button>
    </main>
  );
}
