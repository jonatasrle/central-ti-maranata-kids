# Conexão direta ao Google

O backend roda na Vercel. Ele acessa diretamente Sheets, Drive e Gmail, usando a conta dedicada **ti.mkidscg@gmail.com**. A autorização Google é apenas da infraestrutura; os integrantes usam usuário e senha próprios do site.

## Recursos já criados

- Pasta privada da Central: `18kcwGAtKkW9_5tU9RqPnjaOKSJIbh3B_`.
- Planilha operacional: `11JCMDU3miUu2v58-ls_wH2qlIX4Uv-KhqQlnpM3pxxg`.
- Anexos da Central: `1lx66kZpZtODQlI0BD2LBZ5LDbNC-BSul`.
- Backups: `10uEy5C2d7pK6N17byVXvCMISRkrOjRLY`.

Use esses recursos, mantendo-os privados. A Biblioteca está pausada. Nenhum dado ilustrativo será inserido na base.

## Credenciais das APIs

1. Na conta dedicada, crie ou selecione um projeto Google Cloud e habilite **Google Sheets API**, **Google Drive API** e **Gmail API**.
2. Configure a tela de consentimento Google Auth para uso privado da conta dedicada. Scopes: `openid`, `userinfo.email`, `spreadsheets`, `drive` e `gmail.send`. Não é necessário conceder leitura do Gmail.
3. Reutilize o cliente OAuth existente do tipo **Aplicativo web** no projeto **Central-TI**. Acrescente `https://developers.google.com/oauthplayground` aos URIs de redirecionamento autorizados, preservando os outros endereços.
4. No [OAuth Playground](https://developers.google.com/oauthplayground/), selecione **Use your own OAuth credentials**, fluxo **Server-side** e acesso **Offline**. Informe o ID e o segredo desse cliente na própria ferramenta. Solicite `openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/gmail.send`, autorize a conta dedicada e troque o código pelos tokens.
5. Salve `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e o **Refresh token** em `GOOGLE_REFRESH_TOKEN` na Vercel somente em **Production**, como segredos. Não use o Access token nesse campo e não envie credenciais ou tokens pelo chat.

Alternativa para quem optar por um cliente separado do tipo **Aplicativo para computador**: `npm run google:connect -- /caminho/cliente-oauth.json`. Esse utilitário aceita somente o JSON de cliente Desktop, usa callback local, estado aleatório e PKCE, verifica a conta dedicada e salva `.env.google.local` com acesso restrito, sem exibir tokens no terminal.

O cliente precisa solicitar acesso offline. O modo de teste do consentimento Google pode expirar a autorização em sete dias; ajuste o status de publicação da aplicação para uso contínuo, respeitando as exigências mostradas pelo Google. Para este Gmail pessoal, usamos OAuth do proprietário: uma conta de serviço isolada não tem a cota pessoal de Drive necessária aos uploads.

### Branding e publicação no Google

O Google exige uma página pública que descreva o aplicativo e páginas reais de privacidade e termos para aplicativos externos em produção. Estas páginas estão disponíveis sem login:

| Campo no Branding | Endereço |
| --- | --- |
| Página inicial do aplicativo | `https://central-ti-maranata-kids.vercel.app/sobre` |
| Política de Privacidade | `https://central-ti-maranata-kids.vercel.app/privacidade` |
| Termos de Serviço | `https://central-ti-maranata-kids.vercel.app/termos` |

Use o nome **Central T.I. · Maranata Kids Campo Grande** e o e-mail dedicado como contato e suporte. Cadastre o domínio correspondente conforme a validação do console. Se o Google exigir comprovação de propriedade, conclua-a com a conta responsável pelo projeto; a existência das páginas não substitui essa verificação. Links entre as páginas também estão disponíveis no login e no formulário público.

Salvar o Branding, publicar o aplicativo em **Público-alvo** e verificar a marca ou os escopos são etapas distintas. Não prometa a liberação apenas pelo preenchimento de URLs: confira os avisos específicos do projeto. Após sair do modo de teste, gere nova autorização offline e substitua o refresh token de teste na Vercel, publicando novamente.

## Variáveis da Vercel

| Variável | Uso |
| --- | --- |
| `GOOGLE_ACCOUNT_EMAIL` | `ti.mkidscg@gmail.com`, conferida após cada renovação do token |
| `GOOGLE_CLIENT_ID` | Cliente OAuth |
| `GOOGLE_CLIENT_SECRET` | Segredo do cliente |
| `GOOGLE_REFRESH_TOKEN` | Autorização offline da conta dedicada |
| `GOOGLE_SPREADSHEET_ID` | Planilha acima |
| `GOOGLE_ATTACHMENTS_FOLDER_ID` | ID da pasta Anexos da Central |
| `GOOGLE_BACKUP_FOLDER_ID` | ID da pasta Backups |
| `CENTRAL_PASSWORD_KEY` | Chave existente das senhas; não substituir |
| `CENTRAL_SETUP_TOKEN` | Token de primeiro acesso; remover depois do cadastro |
| `CRON_SECRET` | Segredo aleatório do cron autenticado |
| `CENTRAL_APP_URL` | `https://central-ti-maranata-kids.vercel.app` |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Chave pública do formulário de professores |
| `TURNSTILE_SECRET_KEY` | Chave privada do mesmo widget |

Opcionais: `GOOGLE_CALENDAR_SPREADSHEET_ID`, `GOOGLE_CALENDAR_SHEET_NAME`, `TEAM_GROUP_EMAIL` e `CALENDAR_COLUMN_DATA`, `CALENDAR_COLUMN_TITULO`, `CALENDAR_COLUMN_HORARIO`, `CALENDAR_COLUMN_TI`, `CALENDAR_COLUMN_DESCRICAO`.

Após salvar variáveis, faça redeploy da versão atual. As tabelas ausentes são criadas por um único lote da API, sem apagar dados existentes. Cada entidade mantém o formato `id`, `dados_json`, `atualizado_em`. Não edite a aba técnica temporária `_CentralWriteLock`.

## Primeiro administrador

Abra `/primeiro-acesso#token=TOKEN_DE_CONFIGURACAO` no site publicado. O próprio administrador define usuário e senha. O fragmento é removido da barra de endereço. A API exige o token, e o backend recusa o procedimento assim que houver qualquer integrante ou credencial. Os três registros iniciais são gravados atomicamente. Remova `CENTRAL_SETUP_TOKEN` após concluir e publique novamente.

## Validação operacional

- Confirmar a identidade da conta dedicada e testar leitura/gravação na planilha real.
- Validar a exclusividade da escrita e a recusa de um identificador de posse já removido, com as APIs reais.
- Criar o administrador, entrar no site e criar um integrante; validar permissões, senha consultável e encerramento das sessões antigas após alteração.
- Configurar Turnstile para `teacher_request`; enviar uma solicitação com anexo, confirmar o protocolo e abrir o arquivo protegido.
- Enviar Check com problema, confirmar notificação e entrega real do e-mail.
- Conferir backup privado e restaurar em uma cópia da planilha.

Os testes locais simulam as APIs e não comprovam autorização ou entrega reais. Sem credenciais válidas, o site continua identificado como prévia.

## Agendamento e recuperação

O cron da Vercel chama `/api/cron` diariamente às 06:00 UTC (03:00 em São Paulo), com `Authorization: Bearer CRON_SECRET`. No Hobby, a execução pode ocorrer dentro da hora programada. O envio de avisos é iniciado em segundo plano logo após serem salvos; o cron é a retentativa diária e também gera o backup semanal. Pode haver duplicata de e-mail se a função parar após enviar e antes de confirmar.

Os backups incluem dados operacionais e senhas cifradas, excluem sessões e limites temporários, e precisam da chave `CENTRAL_PASSWORD_KEY` preservada separadamente. O JSON guarda metadados dos anexos; mantenha também recuperação dos arquivos no Drive. Antes de restaurar, copie a planilha e teste em uma base separada. O código e as configurações ficam no GitHub e são publicados juntos pela Vercel.
