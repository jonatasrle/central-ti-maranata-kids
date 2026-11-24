# Conectar a conta da secretaria

A Central permanece em prévia até concluir esta configuração. Use a conta Google dedicada ao sistema como proprietária do Apps Script, planilha, pastas, backups e envio de avisos. Os integrantes entram com usuário e senha próprios do site e não precisam autenticar uma conta Google.

## 1. Planilha e pastas

Na conta dedicada **ti.mkidscg@gmail.com**, a função `prepareCentralInfrastructure` de `Setup.gs` cria uma pasta privada da Central, uma planilha operacional e as pastas **Anexos da Central** e **Backups**. Ela guarda os IDs nas propriedades do script e pode ser reexecutada sem recriar recursos já configurados. A Biblioteca de Materiais está pausada e não exige uma pasta agora. Caso seja reativada, use uma pasta de Materiais separada da de Anexos, sem aninhamento.

## 2. Apps Script

O projeto **Central T.I. · Maranata Kids Campo Grande** foi criado na conta dedicada. ID: `1bRQkmc05g-h5FYFHPwVs6zy-fglslx2jGpvCNARywLsBk1dKOdIUf1oC`. Use esse projeto; não crie outro ao retomar a configuração. Copie `Code.gs` e `Setup.gs` (podem ficar juntos no mesmo arquivo) e, na exibição do manifesto, `appsscript.json`. Execute `prepareCentralInfrastructure` para preparar os recursos; depois configure o acesso inicial e execute `initializeCentral`.

Antes da primeira implantação, execute `npm run auth:setup` em um terminal. Informe o usuário e a senha iniciais do administrador. O assistente fornecerá `CENTRAL_PASSWORD_KEY` para a Vercel e `ADMIN_USERNAME` / `ADMIN_PASSWORD_ENCRYPTED` para o Apps Script. A senha original não é impressa nem salva pelo assistente.

Alternativamente, para uma base nova, configure `CENTRAL_PASSWORD_KEY` (32 bytes em base64) e `CENTRAL_SETUP_TOKEN` (32 bytes em base64url) como segredos de produção na Vercel. Execute `prepareCentralConnection` para gerar o segredo da ponte sem sobrescrever um existente. Depois de publicar e conectar o Apps Script, abra `/primeiro-acesso#token=TOKEN_DE_CONFIGURACAO` para o administrador definir pessoalmente o primeiro usuário e senha. O fragmento é removido da barra de endereço e não é enviado ao servidor ao abrir a página. A API exige o token, a ponte exige seu segredo, e o backend bloqueia novas configurações assim que existir qualquer acesso ou integrante. Remova `CENTRAL_SETUP_TOKEN` da Vercel após concluir o primeiro cadastro.

Infraestrutura criada em 24/11/2026: pasta `18kcwGAtKkW9_5tU9RqPnjaOKSJIbh3B_`; planilha `11JCMDU3miUu2v58-ls_wH2qlIX4Uv-KhqQlnpM3pxxg`. As pastas de anexos e backups são filhas da pasta da Central, com IDs nas propriedades do projeto.

Para uma nova configuração de um sistema já existente, execute o assistente com a chave atual em `CENTRAL_PASSWORD_KEY`; não substitua a chave usada pelas credenciais existentes.

Em Configurações do projeto → Propriedades do script, defina:

| Propriedade               | Valor                                                       |
| ------------------------- | ----------------------------------------------------------- |
| `SPREADSHEET_ID`          | Planilha operacional                                        |
| `CENTRAL_SCRIPT_SECRET`   | Segredo aleatório de pelo menos 32 bytes; o mesmo da Vercel |
| `ADMIN_EMAIL`             | E-mail do Jônatas para avisos e identificação do primeiro administrador |
| `ADMIN_USERNAME`          | Usuário inicial fornecido pelo assistente `auth:setup` |
| `ADMIN_PASSWORD_ENCRYPTED` | Senha inicial criptografada fornecida pelo assistente |
| `MATERIALS_FOLDER_ID`     | Opcional enquanto pausada; pasta autorizada ao reativar a Biblioteca |
| `ATTACHMENTS_FOLDER_ID`   | Pasta separada de anexos                                    |
| `BACKUP_FOLDER_ID`        | Pasta dos backups JSON                                      |
| `APP_URL`                 | URL de produção da Central                                  |
| `TEAM_GROUP_EMAIL`        | Opcional: grupo do T.I. para comunicados gerais             |
| `CALENDAR_SPREADSHEET_ID` | Opcional: planilha de calendário existente                  |
| `CALENDAR_SHEET_NAME`     | Nome da aba de calendário                                   |

Gere um segredo com `openssl rand -base64 32`; não o salve em arquivos versionados.

Execute **initializeCentral** e autorize os acessos na conta da secretaria. A função cria as abas ausentes, o primeiro administrador com seu acesso por usuário/senha, processamento de e-mails a cada cinco minutos e backup semanal. Reexecutar não apaga registros existentes. Confira os acessos Google declarados no manifesto antes de autorizar.

Use **Implantar → Nova implantação → Aplicativo da Web**. Execute como a conta da secretaria e permita acesso a qualquer pessoa. O endpoint continua exigindo o segredo compartilhado em todas as operações; ações internas também exigem sessão e autorização. Essa configuração permite receber pedidos públicos sem uma conta Google do professor.

Copie a URL `/exec`. Ao atualizar o código, publique uma nova versão da implantação. A aba `AcessosUsuarios` guarda somente senhas criptografadas; ela não é exposta nas respostas normais do site. Reexecutar `initializeCentral` preserva senhas já cadastradas.

## 3. Vercel

O projeto existente na Vercel está conectado a `jonatasrle/central-ti-maranata-kids`, com preset Next.js e Node.js 22. A branch `main` publica automaticamente. A configuração abaixo será feita nesse mesmo projeto.

Configure em Settings → Environment Variables:

- `CENTRAL_SCRIPT_URL`: URL `/exec`.
- `CENTRAL_SCRIPT_SECRET`: segredo igual ao do Apps Script.
- `CENTRAL_PASSWORD_KEY`: chave base64 fornecida pelo assistente, como variável protegida do servidor.
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`: chave pública de um widget Turnstile para o domínio do site.
- `TURNSTILE_SECRET_KEY`: chave secreta do mesmo widget, somente no servidor.

Cadastre o domínio no Turnstile. A ação validada é `teacher_request`. O formulário público conectado fica fechado sem essa proteção configurada. Faça redeploy após configurar as variáveis.

## 4. Primeiro acesso

Entre com `ADMIN_USERNAME` e a senha definida no assistente. Cadastre os integrantes, seus usuários, senhas e e-mails para avisos, classes reais, endereço do cofre e e-mail dos alertas. As classes e escalas de exemplo não entram na planilha. Peça as disponibilidades e publique a escala. Links e QR Codes por classe ficam em Configurações.

## 5. Calendário existente

O backend apenas lê a aba. Cabeçalhos padrão: `data`, `titulo`, `horario`, `ti`, `descricao`. Data e título são obrigatórios. Para preservar os cabeçalhos atuais, configure propriedades `CALENDAR_COLUMN_DATA`, `CALENDAR_COLUMN_TITULO`, `CALENDAR_COLUMN_HORARIO`, `CALENDAR_COLUMN_TI` e `CALENDAR_COLUMN_DESCRICAO` com os nomes reais.

A comparação ignora maiúsculas/minúsculas. Use células de data ou textos `AAAA-MM-DD`. A coluna `ti` aceita checkbox verdadeiro ou `Sim`.

## 6. Teste operacional

1. Entre com usuário e senha como administrador. Cadastre um integrante com usuário e senha próprios; confirme o login dele, a consulta da senha pelo administrador e a recusa dessa consulta para um integrante comum.
2. Envie um pedido público com anexo e confirme protocolo e registro.
3. Confirme que a Biblioteca não aparece e que anexos de pedidos e Checks continuam acessíveis apenas a integrantes autorizados. Ao reativar Materiais, teste também a restrição à pasta autorizada.
4. Envie um Check de teste como administrador, com defeito e falha de internet. Deve haver um alerta consolidado e uma entrada na fila de e-mails.
5. Execute `processEmailQueue` e confirme a entrega real. Falhas ficam registradas e são reenviadas pelo gatilho.
6. Confirme um backup JSON e teste a restauração em uma cópia da planilha.

Os testes do repositório usam serviços simulados. Login, entrega real de e-mail e permissões Google só podem ser comprovados após configurar a conta da secretaria.

## 7. Recuperação

Antes de restaurar, faça uma cópia da planilha. Cada chave do JSON corresponde à aba em `TABLES`; restaure linhas como `id`, `JSON.stringify(registro)` e data de atualização, primeiro em uma planilha de teste. Valide os vínculos em um projeto Apps Script separado antes de substituir a base operacional. Sessões e tickets de login são descartáveis e ficam fora dos backups. As senhas criptografadas ficam no backup, e a chave da Vercel deve ser guardada separadamente.

O JSON contém IDs/metadados, não os bytes dos arquivos. Mantenha cópias e recuperação das pastas Drive separadamente. O backup semanal só grava se `BACKUP_FOLDER_ID` estiver definido.

## Administração dos acessos

Em **Gestão → Integrantes**, o administrador define usuário e senha e pode usar **Consultar senha atual**. O campo **Nova senha** em branco mantém a senha existente. Alterar senha, usuário, permissão ou situação encerra as sessões anteriores do integrante. Não há botão de esqueci a senha nem envio de códigos de login por e-mail.

Ao migrar de uma implantação antiga com códigos por e-mail, atualize o Apps Script e configure a chave antes de liberar a nova versão do site. O administrador inicial é configurado pelo assistente; os demais integrantes existentes recebem usuário e senha pelo painel. Registros operacionais e a planilha antiga de códigos não são apagados.
