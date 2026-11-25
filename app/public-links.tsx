import Link from "next/link";
import styles from "./information.module.css";

export default function PublicLinks() {
  return (
    <nav className={styles.links} aria-label="Informações do sistema">
      <Link href="/sobre">Sobre o sistema</Link>
      <Link href="/privacidade">Privacidade</Link>
      <Link href="/termos">Termos de uso</Link>
    </nav>
  );
}
