import type { Metadata } from "next";
import Link from "next/link";
import InformationPage from "../information-page";
import styles from "../information.module.css";

export const metadata: Metadata = { title: "Termos de Uso · Central T.I. Maranata Kids" };

export default function TermsPage() {
  return (
    <InformationPage title="Termos de Uso">
      <p className={styles.updated}>Atualizados em 25 de novembro de 2026.</p>
      <p>A Central T.I. é uma ferramenta de uso operacional do Maranata Kids Campo Grande, destinada à organização das atividades de sua equipe de tecnologia e ao recebimento de solicitações relacionadas ao ministério.</p>
      <h2>Contas e permissões</h2>
      <p>O administrador cria as contas e define suas permissões. Cada integrante deve usar a conta atribuída a ele e preservar suas credenciais. Solicitações de acesso, mudanças de permissão e recuperação de senha devem ser encaminhadas à administração do T.I.</p>
      <h2>Registros e anexos</h2>
      <p>Informe dados corretos e pertinentes à atividade registrada. Envie apenas arquivos que você tenha autorização para utilizar e que sejam necessários ao pedido ou à ocorrência. A administração pode corrigir registros e gerenciar contas e arquivos para manter a organização das atividades.</p>
      <h2>Uso das integrações</h2>
      <p>As integrações com Google Sheets, Drive e Gmail utilizam a conta dedicada do sistema e dependem de sua autorização e da disponibilidade desses serviços e da hospedagem. Falhas de conexão ou manutenção podem interromper consultas, gravações, acesso a anexos e envio de avisos.</p>
      <h2>Privacidade e contato</h2>
      <p>O tratamento dos dados está descrito na <Link href="/privacidade">Política de Privacidade</Link>. Para dúvidas sobre o uso da Central ou solicitações à administração, escreva para <a href="mailto:ti.mkidscg@gmail.com">ti.mkidscg@gmail.com</a>.</p>
    </InformationPage>
  );
}
