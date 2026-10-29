import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Central T.I. · Maranata Kids Campo Grande",
  description:
    "Um lugar para organizar, cuidar e servir. Central da equipe de T.I. do Maranata Kids Campo Grande.",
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
