import Link from "next/link";
import type { ReactNode } from "react";
import PublicLinks from "./public-links";
import styles from "./information.module.css";

export default function InformationPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.identity} href="/sobre">
          <img src="/assets/maranata-kids.png" alt="Maranata Kids Campo Grande" />
          <span>Central T.I.<small>Maranata Kids Campo Grande</small></span>
        </Link>
        <Link className={styles.enter} href="/entrar">Entrar</Link>
      </header>
      <main className={styles.content}>
        <h1>{title}</h1>
        {children}
      </main>
      <footer className={styles.footer}>
        <PublicLinks />
        <a href="mailto:ti.mkidscg@gmail.com">ti.mkidscg@gmail.com</a>
      </footer>
    </div>
  );
}
