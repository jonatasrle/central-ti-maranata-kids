import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Central T.I. · Maranata Kids Campo Grande",
  description:
    "Ferramenta da equipe de T.I. do Maranata Kids Campo Grande: solicitações, escalas, checks e inventário.",
  icons: { icon: "/favicon.svg" },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
