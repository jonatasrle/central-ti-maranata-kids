import type { Metadata } from "next";
import Link from "next/link";
import InformationPage from "../information-page";

export const metadata: Metadata = { title: "Sobre o sistema · Central T.I. Maranata Kids" };

export default function AboutPage() {
  return (
    <InformationPage title="Sobre a Central T.I.">
      <p>A Central T.I. é a ferramenta de organização da equipe de tecnologia do Maranata Kids Campo Grande. Seu uso é destinado à equipe e às pessoas que encaminham solicitações ao T.I. do ministério.</p>
      <h2>O que o sistema faz</h2>
      <ul>
        <li>Registra solicitações, prioridades, prazos e anexos de apoio.</li>
        <li>Organiza escalas, disponibilidade dos integrantes e verificações de equipamentos e conectividade.</li>
        <li>Mantém registros de inventário, compras, comunicados e histórico das atividades.</li>
        <li>Envia avisos operacionais aos destinatários configurados pelo administrador.</li>
      </ul>
      <h2>Acesso da equipe</h2>
      <p>Os integrantes entram com usuário e senha cadastrados pelo administrador. Cada conta recebe permissões para as funções autorizadas. Pedidos de acesso e recuperação de senha são tratados diretamente com a administração do T.I.</p>
      <h2>Integração com o Google</h2>
      <p>A conta dedicada <a href="mailto:ti.mkidscg@gmail.com">ti.mkidscg@gmail.com</a> autoriza a infraestrutura do sistema. O Google Sheets armazena os registros operacionais; o Google Drive guarda anexos e backups; e o Gmail é usado para enviar avisos. Os integrantes não precisam vincular uma conta Google para entrar na Central.</p>
      <p>Consulte a <Link href="/privacidade">Política de Privacidade</Link> para saber quais dados são utilizados e os <Link href="/termos">Termos de Uso</Link> para as condições de acesso.</p>
      <h2>Contato</h2>
      <p>Responsável pelo sistema: equipe de T.I. do Maranata Kids Campo Grande.<br />E-mail: <a href="mailto:ti.mkidscg@gmail.com">ti.mkidscg@gmail.com</a>.</p>
    </InformationPage>
  );
}
