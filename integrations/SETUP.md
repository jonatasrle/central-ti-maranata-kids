# Conectar a conta da secretaria

A Central permanece em prévia até concluir esta configuração. Utilize a conta da secretaria para hospedar o Apps Script e os recursos Google.

## 1. Planilha e pastas

Crie uma planilha privada para a operação e pastas privadas para **Anexos da Central** e **Backups**. A Biblioteca de Materiais está pausada e não exige uma pasta agora. Caso seja reativada, use uma pasta de Materiais separada da de Anexos, sem aninhamento. Copie os IDs das URLs e mantenha os recursos privados.

## 2. Apps Script

Crie um projeto na conta da secretaria. Copie `Code.gs` e, na exibição do manifesto, `appsscript.json`.

Em Configurações do projeto → Propriedades do script, defina:

| Propriedade               | Valor                                                       |
| ------------------------- | ----------------------------------------------------------- |
| `SPREADSHEET_ID`          | Planilha operacional                                        |
| `CENTRAL_SCRIPT_SECRET`   | Segredo aleatório de pelo menos 32 bytes; o mesmo da Vercel |
| `ADMIN_EMAIL`             | E-mail do Jônatas, primeiro administrador                   |
| `MATERIALS_FOLDER_ID`     | Opcional enquanto pausada; pasta autorizada ao reativar a Biblioteca |
| `ATTACHMENTS_FOLDER_ID`   | Pasta separada de anexos                                    |
| `BACKUP_FOLDER_ID`        | Pasta dos backups JSON                                      |
| `APP_URL`                 | URL de produção da Central                                  |
| `TEAM_GROUP_EMAIL`        | Opcional: grupo do T.I. para comunicados gerais             |
| `CALENDAR_SPREADSHEET_ID` | Opcional: planilha de calendário existente                  |
| `CALENDAR_SHEET_NAME`     | Nome da aba de calendário                                   |

Gere um segredo com `openssl rand -base64 32`; não o salve em arquivos versionados.

Execute **initializeCentral** e autorize os acessos na conta da secretaria. A função cria as abas ausentes, o primeiro administrador, processamento de e-mails a cada cinco minutos e backup semanal. Reexecutar não apaga registros existentes. Confira os acessos Google declarados no manifesto antes de autorizar.

Use **Implantar → Nova implantação → Aplicativo da Web**. Execute como a conta da secretaria e permita acesso a qualquer pessoa. O endpoint continua exigindo o segredo compartilhado em todas as operações; ações internas também exigem sessão e autorização. Essa configuração permite receber pedidos públicos sem uma conta Google do professor.

Copie a URL `/exec`. Ao atualizar o código, publique uma nova versão da implantação.

## 3. Vercel

Importe `Zagalu/central-ti-maranata-kids` com preset Next.js e Node.js 22. Se o novo repositório não aparecer, a integração GitHub da Vercel precisa ter acesso a ele.

Configure em Settings → Environment Variables:

- `CENTRAL_SCRIPT_URL`: URL `/exec`.
- `CENTRAL_SCRIPT_SECRET`: segredo igual ao do Apps Script.
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`: chave pública de um widget Turnstile para o domínio do site.
- `TURNSTILE_SECRET_KEY`: chave secreta do mesmo widget, somente no servidor.

Cadastre o domínio no Turnstile. A ação validada é `teacher_request`. O formulário público conectado fica fechado sem essa proteção configurada. Faça redeploy após configurar as variáveis.

## 4. Primeiro acesso

Solicite um código para `ADMIN_EMAIL`. Cadastre os integrantes e seus e-mails, classes reais, endereço do cofre e e-mail dos alertas. As classes e escalas de exemplo não entram na planilha. Peça as disponibilidades e publique a escala. Links e QR Codes por classe ficam em Configurações.

## 5. Calendário existente

O backend apenas lê a aba. Cabeçalhos padrão: `data`, `titulo`, `horario`, `ti`, `descricao`. Data e título são obrigatórios. Para preservar os cabeçalhos atuais, configure propriedades `CALENDAR_COLUMN_DATA`, `CALENDAR_COLUMN_TITULO`, `CALENDAR_COLUMN_HORARIO`, `CALENDAR_COLUMN_TI` e `CALENDAR_COLUMN_DESCRICAO` com os nomes reais.

A comparação ignora maiúsculas/minúsculas. Use células de data ou textos `AAAA-MM-DD`. A coluna `ti` aceita checkbox verdadeiro ou `Sim`.

## 6. Teste operacional

1. Entre como administrador e como integrante de teste. Verifique as permissões.
2. Envie um pedido público com anexo e confirme protocolo e registro.
3. Confirme que a Biblioteca não aparece e que anexos de pedidos e Checks continuam acessíveis apenas a integrantes autorizados. Ao reativar Materiais, teste também a restrição à pasta autorizada.
4. Envie um Check de teste como administrador, com defeito e falha de internet. Deve haver um alerta consolidado e uma entrada na fila de e-mails.
5. Execute `processEmailQueue` e confirme a entrega real. Falhas ficam registradas e são reenviadas pelo gatilho.
6. Confirme um backup JSON e teste a restauração em uma cópia da planilha.

Os testes do repositório usam serviços simulados. Login, entrega real de e-mail e permissões Google só podem ser comprovados após configurar a conta da secretaria.

## 7. Recuperação

Antes de restaurar, faça uma cópia da planilha. Cada chave do JSON corresponde à aba em `TABLES`; restaure linhas como `id`, `JSON.stringify(registro)` e data de atualização, primeiro em uma planilha de teste. Valide os vínculos em um projeto Apps Script separado antes de substituir a base operacional. Sessões e códigos de acesso são descartáveis e ficam fora dos backups.

O JSON contém IDs/metadados, não os bytes dos arquivos. Mantenha cópias e recuperação das pastas Drive separadamente. O backup semanal só grava se `BACKUP_FOLDER_ID` estiver definido.
