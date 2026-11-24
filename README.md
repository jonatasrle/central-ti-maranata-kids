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
- `app/api/`: ponte Google, códigos de login, sessão HttpOnly e arquivos protegidos.
- `lib/google-bridge.ts`: comunicação exclusivamente no servidor; nunca expõe o segredo ao navegador.
- `integrations/Code.gs`: autorização, Sheets, Drive delimitado, fila de e-mails e backups.
- `tests/central.test.ts`: disponibilidade, autorização, último administrador, duplicidade de Check e alerta consolidado.

A planilha tem uma aba por entidade, com `id`, `dados_json` e `atualizado_em`. Relacionamentos usam IDs estáveis. Arquivos não ficam nas células. `LockService` serializa as escritas e impede dois Checks para o mesmo domingo.

O código de login expira em dez minutos, permite cinco tentativas e é usado uma única vez. A sessão opaca dura oito horas; o cookie é HttpOnly/SameSite e só seu hash fica no Sheets. Cada operação verifica o integrante ativo e suas permissões no servidor. A Coordenação tem acesso de integrante nesta versão; aprovações específicas podem ser detalhadas sem conceder administração.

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

## Retomar a Biblioteca de Materiais

O módulo está preservado, com comentários em seus pontos de entrada. Para retomá-lo:

1. Ative `MATERIALS_LIBRARY_ENABLED` em `lib/features.ts` e `integrations/Code.gs`.
2. Configure `MATERIALS_FOLDER_ID` e confira a separação entre a pasta de Materiais e a de Anexos.
3. Atualize a implantação do Apps Script e publique o site.

Enquanto a chave estiver desligada, o login não consulta a Biblioteca e sua pasta não é obrigatória. O acesso aos anexos de pedidos e Checks permanece protegido e independente. Nenhum arquivo ou dado existente é apagado.

