# Conexão direta ao Google

O backend roda na Vercel. Ele acessa diretamente Sheets, Drive e Gmail, usando a conta dedicada **ti.mkidscg@gmail.com**. A autorização Google é apenas da infraestrutura; os integrantes usam usuário e senha próprios do site.

## Recursos já criados

- Pasta privada da Central: `18kcwGAtKkW9_5tU9RqPnjaOKSJIbh3B_`.
- Planilha operacional: `11JCMDU3miUu2v58-ls_wH2qlIX4Uv-KhqQlnpM3pxxg`.
- Anexos da Central: `1lx66kZpZtODQlI0BD2LBZ5LDbNC-BSul`.
- Backups: `10uEy5C2d7pK6N17byVXvCMISRkrOjRLY`.

Use esses recursos, mantendo-os privados. A Biblioteca está pausada. Nenhum dado ilustrativo será inserido na base.

## Credenciais das APIs

Somente **ti.mkidscg@gmail.com** autoriza as APIs usadas pelo servidor. Nenhuma conta Google dos integrantes é conectada ao sistema. Para essa autorização de uma única conta, o Google disponibiliza o tipo de público **Personal (Pessoal)**. Esse modo não tem publicação, verificação de marca ou expiração de teste de sete dias. Isso não elimina outras causas de revogação de tokens.

1. Na conta dedicada, abra a [configuração de modo Pessoal](https://console.cloud.google.com/auth/overview/personal). Crie o projeto e um cliente **Aplicativo web**, com retorno autorizado `https://developers.google.com/oauthplayground`. O Google exige a aceitação de seus termos pelo responsável pela conta.
2. Confira se **Google Sheets API**, **Google Drive API** e **Gmail API** estão habilitadas nesse projeto. Não é necessário conceder leitura do Gmail.
3. Guarde o ID e o segredo do novo cliente em local protegido. O projeto **Central-TI** existente foi configurado como **External/Testing**; o Google não permite convertê-lo em Personal. É necessário um novo projeto, mas não criar outra planilha nem mover arquivos: os IDs dos recursos acima permanecem iguais, pois pertencem à mesma conta dedicada.
4. No [OAuth Playground](https://developers.google.com/oauthplayground/), selecione **Use your own OAuth credentials**, fluxo **Server-side** e acesso **Offline**. Informe o ID e o segredo desse cliente na própria ferramenta. Solicite `openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/gmail.send`, autorize a conta dedicada e troque o código pelos tokens.
5. Salve `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e o **Refresh token** em `GOOGLE_REFRESH_TOKEN` na Vercel somente em **Production**, como segredos. Não use o Access token nesse campo e não envie credenciais ou tokens pelo chat.

Alternativa para quem optar por um cliente separado do tipo **Aplicativo para computador**: `npm run google:connect -- /caminho/cliente-oauth.json`. Esse utilitário aceita somente o JSON de cliente Desktop, usa callback local, estado aleatório e PKCE, verifica a conta dedicada e salva `.env.google.local` com acesso restrito, sem exibir tokens no terminal.

O cliente precisa solicitar acesso offline. **Não trate um token do projeto External/Testing como conexão definitiva**: sua autorização expira em sete dias. Valide o tipo Personal no console, autorize com o novo cliente, substitua as três variáveis Google na Vercel e publique novamente. Só desative a autorização antiga após confirmar a nova conexão. A chave das senhas, a planilha e as pastas não devem ser substituídas.

O código do servidor já usa credenciais OAuth genéricas e confirma a identidade da conta dedicada após renovar o token, portanto a troca de cliente não exige mudar o login ou as regras do sistema. Para este Gmail pessoal, usamos autorização do proprietário: uma conta de serviço isolada não tem a cota pessoal de Drive necessária aos uploads. Dividir o Sheets em uma conta de serviço adicional não resolveria sozinho os acessos a Drive e Gmail.

Referências oficiais: [públicos e restrições do modo Pessoal](https://support.google.com/cloud/answer/15549945?hl=en) e [configuração inicial](https://support.google.com/cloud/answer/15544987).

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

Opcionais: `GOOGLE_CALENDAR_SPREADSHEET_ID`, `GOOGLE_CALENDAR_SHEET_NAME`, `TEAM_GROUP_EMAIL` e `CALENDAR_COLUMN_DATA`, `CALENDAR_COLUMN_TITULO`, `CALENDAR_COLUMN_HORARIO`, `CALENDAR_COLUMN_TI`, `CALENDAR_COLUMN_DESCRICAO`.

Após salvar variáveis, faça redeploy da versão atual. As tabelas ausentes são criadas por um único lote da API, sem apagar dados existentes. Cada entidade mantém o formato `id`, `dados_json`, `atualizado_em`. Não edite a aba técnica temporária `_CentralWriteLock`.

## Primeiro administrador

Abra `/primeiro-acesso#token=TOKEN_DE_CONFIGURACAO` no site publicado. O próprio administrador define usuário e senha. O fragmento é removido da barra de endereço. A API exige o token, e o backend recusa o procedimento assim que houver qualquer integrante ou credencial. Os três registros iniciais são gravados atomicamente. Remova `CENTRAL_SETUP_TOKEN` após concluir e publique novamente.

## Validação operacional

Confirmado em produção em **25/11/2026**: troca das três credenciais pelo cliente Pessoal; cadastro e login do primeiro administrador; leitura e gravação no Sheets; leitura dos metadados da pasta privada de anexos; criação de notificação para o administrador e envio pelo Gmail, com status persistido **Enviado**. O envio confirmado pela API não comprova a posição da mensagem na caixa de entrada do destinatário. `CENTRAL_SETUP_TOKEN` foi esvaziado e a configuração foi republicada para desativar o link de primeiro acesso.

O formulário público foi liberado sem CAPTCHA ou cadastro adicional em outro serviço, conforme solicitado pelo responsável. Mantém honeypot, limite de frequência no servidor, conferência de origem e validação dos campos e anexos. Permanecem para validação os fluxos completos de upload/download de anexos, falhas no Check, recuperação de backup e concorrência de gravações. O acesso à pasta no Drive não deve ser apresentado como prova de upload concluído.

- Confirmar a identidade da conta dedicada e testar leitura/gravação na planilha real.
- Validar a exclusividade da escrita e a recusa de um identificador de posse já removido, com as APIs reais.
- Criar o administrador, entrar no site e criar um integrante; validar permissões, senha consultável e encerramento das sessões antigas após alteração.
- Enviar uma solicitação pública com anexo, confirmar o protocolo e abrir o arquivo protegido.
- Enviar Check com problema, confirmar notificação e entrega real do e-mail.
- Conferir backup privado e restaurar em uma cópia da planilha.

Os testes locais simulam as APIs e não substituem essas verificações em produção. Sem configurar as credenciais, o site continua identificado como prévia; credenciais inválidas são recusadas e não liberam dados de exemplo como se fossem dados reais.

## Agendamento e recuperação

O cron da Vercel chama `/api/cron` diariamente às 06:00 UTC (03:00 em São Paulo), com `Authorization: Bearer CRON_SECRET`. No Hobby, a execução pode ocorrer dentro da hora programada. O envio de avisos é iniciado em segundo plano logo após serem salvos; o cron é a retentativa diária e também gera o backup semanal. Pode haver duplicata de e-mail se a função parar após enviar e antes de confirmar.

Os backups incluem dados operacionais e senhas cifradas, excluem sessões e limites temporários, e precisam da chave `CENTRAL_PASSWORD_KEY` preservada separadamente. O JSON guarda metadados dos anexos; mantenha também recuperação dos arquivos no Drive. Antes de restaurar, copie a planilha e teste em uma base separada. O código e as configurações ficam no GitHub e são publicados juntos pela Vercel.

## Cofre, perfil e papel personalizado

A nova aba `CofreCredenciais` é criada automaticamente pela aplicação, sem limpar as abas existentes. O administrador cadastra nome e senha; integrantes ativos podem consultar a senha pelo olho. A senha não é incluída no bootstrap nem gravada no histórico em texto aberto. Sua cifra usa um contexto distinto das senhas de login e a chave existente `CENTRAL_PASSWORD_KEY`, que não deve ser substituída.

Fotos de perfil são miniaturas JPEG guardadas no JSON do integrante, sem uma integração adicional de arquivos. O próprio integrante pode alterar nome, usuário e foto pelo menu da conta. A alteração de usuário preserva a sessão em uso e encerra suas outras sessões, sem alterar a senha ou as permissões.

Pedidos com `paper: "Outro"` exigem o campo `paperOther`. A interface solicita o texto e o servidor valida antes de gravar. Pedidos antigos e alterações de status continuam compatíveis.
