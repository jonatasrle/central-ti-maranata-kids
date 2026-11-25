import type { Metadata } from "next";
import InformationPage from "../information-page";
import styles from "../information.module.css";

export const metadata: Metadata = { title: "Política de Privacidade · Central T.I. Maranata Kids" };

export default function PrivacyPage() {
  return (
    <InformationPage title="Política de Privacidade">
      <p className={styles.updated}>Atualizada em 25 de novembro de 2026.</p>
      <p>Esta política descreve o tratamento de dados na Central T.I. do Maranata Kids Campo Grande, ferramenta administrada pela equipe de T.I. do ministério. Contato para dúvidas e solicitações: <a href="mailto:ti.mkidscg@gmail.com">ti.mkidscg@gmail.com</a>.</p>
      <h2>Dados utilizados</h2>
      <ul>
        <li><strong>Contas da equipe:</strong> nome, e-mail para avisos, usuário, senha protegida por criptografia, permissões e situação da conta.</li>
        <li><strong>Atividades:</strong> solicitações, escalas, disponibilidades, presenças registradas nos checks, verificações técnicas, inventário, compras, comunicados e histórico de alterações.</li>
        <li><strong>Arquivos enviados:</strong> conteúdo dos anexos, nome, tipo, tamanho e vínculo com a solicitação ou check correspondente.</li>
        <li><strong>Funcionamento e segurança:</strong> sessões, tentativas de acesso e dados técnicos das requisições processadas pela hospedagem e pelos mecanismos de proteção.</li>
      </ul>
      <p>Esses dados são usados para organizar as atividades do T.I., controlar o acesso, acompanhar pedidos, registrar ocorrências e enviar os avisos relacionados ao sistema.</p>
      <h2>Dados e permissões do Google</h2>
      <p>A integração utiliza a conta dedicada ti.mkidscg@gmail.com, autorizada pelo responsável. As credenciais da integração ficam no servidor. O login dos integrantes usa contas próprias da Central.</p>
      <table>
        <thead><tr><th scope="col">Serviço</th><th scope="col">Finalidade</th></tr></thead>
        <tbody>
          <tr><th scope="row">Identidade Google</th><td>Confirmar que a autorização pertence à conta dedicada do sistema.</td></tr>
          <tr><th scope="row">Google Sheets</th><td>Ler e gravar os registros na planilha operacional configurada.</td></tr>
          <tr><th scope="row">Google Drive</th><td>Armazenar e acessar anexos e backups nas pastas configuradas da Central. A biblioteca geral de materiais está desativada.</td></tr>
          <tr><th scope="row">Gmail</th><td>Enviar avisos operacionais pela conta dedicada. A integração não solicita leitura da caixa de entrada.</td></tr>
        </tbody>
      </table>
      <p>O uso e a transferência de informações recebidas das APIs Google seguem a <a href="https://developers.google.com/terms/api-services-user-data-policy">Política de Dados do Usuário dos Serviços de API do Google</a>, incluindo os requisitos de Uso Limitado. Esses dados são utilizados para as funções descritas nesta política, sem venda, publicidade ou treinamento de modelos de inteligência artificial.</p>
      <h2>Armazenamento e acesso</h2>
      <p>A aplicação é hospedada na Vercel. Os registros ficam na planilha privada configurada no Google Sheets, e os arquivos e backups ficam no Google Drive da conta dedicada. Avisos por e-mail incluem as informações necessárias para os destinatários configurados. O acesso aos dados e anexos pelo site depende das permissões verificadas pelo servidor.</p>
      <p>As senhas das contas da Central são armazenadas com criptografia reversível, com a chave separada da planilha. O administrador pode consultar e alterar essas senhas para administrar o acesso; as consultas são registradas no histórico. Use uma senha exclusiva para este sistema.</p>
      <h2>Cookies e outros serviços</h2>
      <p>Um cookie de sessão mantém o integrante autenticado por até oito horas. A sessão também pode terminar com a saída da conta ou a alteração de seu acesso. A Central não integra ferramentas de publicidade ou análise de audiência.</p>
      <p>O carregamento de fontes utiliza o Google Fonts. Quando habilitada no formulário público, a verificação Cloudflare Turnstile processa dados técnicos da conexão para prevenir envios automatizados. A Vercel, o Google e a Cloudflare processam os dados necessários aos respectivos serviços, de acordo com suas políticas.</p>
      <h2>Conservação, correção e exclusão</h2>
      <p>Os registros operacionais permanecem na base até sua exclusão pela administração. Backups privados podem conter versões anteriores dos registros. Sessões e limites temporários de acesso são removidos pelas rotinas de manutenção após sua expiração.</p>
      <p>Para solicitar acesso aos seus dados, correção ou exclusão, entre em contato pelo e-mail acima. A administração avaliará o pedido considerando os registros operacionais relacionados e as cópias de segurança. A autorização da conta dedicada também pode ser revogada nas configurações de segurança do Google; isso interrompe as funções que dependem da integração.</p>
      <h2>Atualizações</h2>
      <p>Esta página será atualizada quando houver mudanças no tratamento de dados ou nas integrações do sistema.</p>
    </InformationPage>
  );
}
