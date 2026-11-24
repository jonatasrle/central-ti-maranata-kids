# Central T.I. · Maranata Kids Campo Grande

Aplicação **Next.js**, versionada no GitHub e preparada para deploy na **Vercel**, com a logo original do ministério. **Google Sheets** é a base operacional; os arquivos ficam no **Google Drive da secretaria**.

## Estado da versão

A Biblioteca de Materiais está pausada; seu código foi preservado atrás da chave `MATERIALS_LIBRARY_ENABLED = false`, na interface e no Apps Script. As demais áreas continuam disponíveis, com formulários, edição, filtros e navegação responsiva. Sem configurar as variáveis Google, a aplicação abre uma **prévia explicitamente identificada**: dados ilustrativos e alterações ficam apenas no navegador, sem e-mail ou upload real. Esses dados não são inseridos na planilha real.

O backend operacional está em `integrations/Code.gs`. Para ativá-lo, implante o Apps Script na conta da secretaria seguindo [o guia](integrations/SETUP.md). Os testes automatizados usam serviços simulados; não comprovam uma integração Google ainda não configurada.

## Executar

Requer Node.js 22.13 ou superior.

```bash
npm ci
npm run dev
```

Abra `http://localhost:3000`. O formulário público é `/?publico=1`; links por classe acrescentam `&classe=ID`. Links e QR Codes são gerados em Configurações.

```bash
npm run typecheck
npm test
npm run build
```

Versione `package-lock.json`. Na Vercel, use preset Next.js, instalação `npm ci`, build `npm run build`. As funções usam a região de São Paulo.

## Publicação automática

O projeto existente `central-ti-maranata-kids` na Vercel está vinculado ao repositório privado `jonatasrle/central-ti-maranata-kids`. Cada push na branch `main` dispara o build e atualiza a produção após a conclusão bem-sucedida. O endereço permanece https://central-ti-maranata-kids.vercel.app/.

As alterações do backend Google Apps Script continuam exigindo a atualização da sua implantação, conforme `integrations/SETUP.md`.

## Áreas

| Área          | Comportamento                                                                                                                                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Visão geral   | Solicitações abertas, próxima escala, Check e comunicados. Sem situação dos equipamentos.                                                                                                            |
| Check do T.I. | Primeira tela para o escalado no domingo; presença, faltas, extras, caixas de som, quatro equipamentos, três conexões, falhas, evidências e observações. Um Check por domingo. Correção administrativa auditada. |
| Solicitações  | Formulário sem login, protocolo, anexos, quantidade, impressão, papel e data. Filtros por status, classe, data, prioridade e texto. Sem atribuição de responsável.                                               |
| Escalas       | Disponibilidade mensal, propostas substituíveis, distribuição de participações, edição e publicação pelo administrador. Sem classificação por experiência.                                                       |
| PCH           | Grade permanente de segunda a domingo, 07h–22h a cada 30 minutos. Checkbox significa indisponibilidade; cores mostram a compatibilidade da equipe.                                                               |
| Materiais (pausado) | Código preservado; sem menu, cards, consultas ou operações no Drive. Ao reativar: navegação e busca nas pastas autorizadas; prévia/download, upload, criação de pastas, renomeação, movimentação e acesso ao original no Drive. Sem duplicar armazenamento.                                        |
| Calendário    | Leitura da planilha existente; indicação de eventos com participação do T.I. Sem agenda paralela.                                                                                                                |
| Inventário    | Nome, SKU, quantidade e funcionamento. Sem patrimônio, série, localização ou histórico de manutenção.                                                                                                            |
| Compras       | Material, quantidade, justificativa, aprovação e recebimento. Sem prioridade.                                                                                                                                    |
| Credenciais   | Link para cofre externo. Nenhuma senha dos equipamentos é guardada na aplicação.                                                                                                                                 |
| Integrantes   | Nome, e-mail, permissão, ativo/inativo; histórico de datas escaladas e presença quando há Check.                                                                                                                 |
| Notificações  | Recados, leitura por integrante, alerta consolidado por Check e fila de e-mails com novas tentativas após falhas.                                                                                                |
| Configurações | Nome, e-mail administrativo, cofre, classes, links/QR Codes, conexões e auditoria.                                                                                                                               |

## Código

- `app/central.tsx`: interface e fluxos dos módulos.
- `app/globals.css`: identidade visual e layouts responsivos; azul `#17396f`, laranja `#ff6c2e`, verde e azul claro.
- `lib/central.ts`: dados de exemplo, domingos e sugestões de escala.
- `app/api/`: ponte Google, login por usuário/senha, sessão HttpOnly e arquivos protegidos.
- `lib/google-bridge.ts`: comunicação exclusivamente no servidor; nunca expõe o segredo ao navegador.
- `integrations/Code.gs`: autorização, Sheets, Drive delimitado, fila de e-mails e backups.
- `tests/central.test.ts`: disponibilidade, autorização, último administrador, duplicidade de Check e alerta consolidado.

A planilha tem uma aba por entidade, com `id`, `dados_json` e `atualizado_em`. Relacionamentos usam IDs estáveis. Arquivos não ficam nas células. `LockService` serializa as escritas e impede dois Checks para o mesmo domingo.

O login usa usuário e senha próprios do site, sem login Google e sem recuperação automática de senha. O administrador cadastra, altera e consulta as senhas na área de Integrantes. As senhas são guardadas com criptografia reversível AES-256-GCM na aba privada `AcessosUsuarios`; a chave permanece na Vercel, fora da planilha. A consulta exige permissão administrativa no servidor e fica na auditoria sem registrar a senha. A sessão opaca dura oito horas; o cookie é HttpOnly/SameSite e só o hash do token de sessão fica no Sheets. Alterações de senha, usuário, permissão ou situação revogam as sessões desse integrante. Cada operação verifica o integrante ativo e suas permissões no servidor. A Coordenação tem acesso de integrante nesta versão; aprovações específicas podem ser detalhadas sem conceder administração.

## Limites e pendências

- O uso real depende de implantar o Apps Script, autorizar a conta Google e configurar as variáveis da Vercel. A publicação sem essas conexões continua em prévia.
- Até quatro anexos por envio, somando **3 MB**, para acomodar base64 dentro do limite HTTP da Vercel. Upload em partes não está implementado.
- A biblioteca carrega metadados de até 3.000 arquivos/pastas; baixa conteúdo somente ao abrir um arquivo. Arquivos maiores podem ser abertos no Drive conforme as permissões do Google.
- Turnstile é obrigatório para aceitar solicitações públicas em modo conectado. Há também honeypot, limite de frequência e validação de tipo, tamanho e assinatura dos arquivos.
- O calendário precisa do mapeamento de colunas descrito no guia; a planilha original não é alterada.
- O cofre precisa ser escolhido e configurado; suas permissões são verificadas pelo próprio serviço.
- Backups JSON dos dados e backups dos arquivos Drive são separados. Teste a recuperação antes do uso regular.
- Cotas de Sheets, Apps Script, Drive e e-mail continuam aplicáveis.

Nunca versione segredos nem use prefixo `NEXT_PUBLIC_` para credenciais.

## Contas e senhas

Use `npm run auth:setup` em um terminal para preparar o primeiro administrador. O assistente pede usuário e senha, gera a chave e fornece os valores de configuração sem imprimir a senha original. A configuração completa está em `integrations/SETUP.md`.

A conta Google dedicada ao sistema será proprietária do Apps Script, Sheets, Drive, backups e envio de e-mails. Ela não será usada para autenticar os integrantes. Os e-mails no cadastro servem para avisos.

No modo de prévia, senhas fictícias usadas para testar o cadastro ficam apenas na memória da sessão, sem ir para o armazenamento do navegador. A página de login pode ser consultada em `/entrar`; o acesso real depende da configuração Google e da chave de senhas.

A chave `CENTRAL_PASSWORD_KEY` é necessária para consultar e validar as senhas existentes. Mantenha uma cópia protegida separada dos backups da planilha. Não troque a chave de um sistema em uso sem migrar as credenciais.


## Retomar a Biblioteca de Materiais

O módulo está preservado, com comentários em seus pontos de entrada. Para retomá-lo:

1. Ative `MATERIALS_LIBRARY_ENABLED` em `lib/features.ts` e `integrations/Code.gs`.
2. Configure `MATERIALS_FOLDER_ID` e confira a separação entre a pasta de Materiais e a de Anexos.
3. Atualize a implantação do Apps Script e publique o site.

Enquanto a chave estiver desligada, o login não consulta a Biblioteca e sua pasta não é obrigatória. O acesso aos anexos de pedidos e Checks permanece protegido e independente. Nenhum arquivo ou dado existente é apagado.
