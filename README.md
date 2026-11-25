# Central T.I. · Maranata Kids Campo Grande

Aplicação **Next.js**, versionada no GitHub e preparada para deploy na **Vercel**, com a logo original do ministério. **Google Sheets** é a base operacional; os arquivos ficam no **Google Drive da secretaria**.

## Estado da versão

A Biblioteca de Materiais está pausada; seu código foi preservado atrás da chave `MATERIALS_LIBRARY_ENABLED = false`, em `lib/features.ts`. As demais áreas continuam disponíveis, com formulários, edição, filtros e navegação responsiva. Sem configurar as variáveis Google, a aplicação abre uma **prévia explicitamente identificada**: dados ilustrativos e alterações ficam apenas no navegador, sem e-mail ou upload real. Esses dados não são inseridos na planilha real.

O backend operacional está em `lib/server/`, executado na Vercel, usando as APIs do Sheets, Drive e Gmail diretamente. A autorização da conta dedicada foi conectada pelo cliente em modo Pessoal. Em 25/11/2026, foram confirmados o cadastro e login do administrador, leitura e gravação na planilha real, acesso à pasta privada de anexos e envio de um comunicado apenas ao administrador, com confirmação da API Gmail. O primeiro acesso foi desativado após o cadastro. Os testes automatizados usam serviços simulados; as demais verificações operacionais estão descritas [no guia](integrations/SETUP.md).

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

Interface e backend são publicados juntos a cada atualização da `main`.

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
| Integrantes   | Nome, e-mail para avisos, usuário, senha administrável, permissão, ativo/inativo; histórico de datas escaladas e presença quando há Check.                                                                                                                 |
| Notificações  | Recados, leitura por integrante, alerta consolidado por Check e fila de e-mails com novas tentativas após falhas.                                                                                                |
| Configurações | Nome, e-mail administrativo, cofre, classes, links/QR Codes, conexões e auditoria.                                                                                                                               |

## Código

- `app/central.tsx`: interface e fluxos dos módulos.
- `app/globals.css`: identidade visual e layouts responsivos; azul `#17396f`, laranja `#ff6c2e`, verde e azul claro.
- `lib/central.ts`: dados de exemplo, domingos e sugestões de escala.
- `app/api/`: API do sistema, login por usuário/senha, sessão HttpOnly e arquivos protegidos.
- `lib/central-server.ts`: entrada do backend, sessão e autorização no servidor.
- `lib/server/`: regras, cliente OAuth, consultas em lote, transações, arquivos, avisos e backups.
- `tests/central.test.ts`: disponibilidade, autorização, último administrador, duplicidade de Check e alerta consolidado.

A planilha tem uma aba por entidade, com `id`, `dados_json` e `atualizado_em`. Relacionamentos usam IDs estáveis. Arquivos não ficam nas células. Leituras são agrupadas em uma consulta à API. Gravações usam `batchUpdate` atômico e posse exclusiva temporária na própria planilha, com identificador único, para impedir alterações concorrentes e gravações de processos expirados.

O login usa usuário e senha próprios do site, sem login Google e sem recuperação automática de senha. O administrador cadastra, altera e consulta as senhas na área de Integrantes. As senhas são guardadas com criptografia reversível AES-256-GCM na aba privada `AcessosUsuarios`; a chave permanece na Vercel, fora da planilha. A consulta exige permissão administrativa no servidor e fica na auditoria sem registrar a senha. A sessão opaca dura oito horas; o cookie é HttpOnly/SameSite e só o hash do token de sessão fica no Sheets. Alterações de senha, usuário, permissão ou situação revogam as sessões desse integrante. Cada operação verifica o integrante ativo e suas permissões no servidor. A Coordenação tem acesso de integrante nesta versão; aprovações específicas podem ser detalhadas sem conceder administração.

## Limites e pendências

- A integração Google está conectada em produção. O formulário público continua bloqueado até configurar o Turnstile. Upload e abertura de anexos pelo site, alertas de Check e recuperação de backup ainda precisam da validação operacional completa.
- Até quatro anexos por envio, somando **3 MB**, para acomodar base64 dentro do limite HTTP da Vercel. Upload em partes não está implementado.
- A Biblioteca permanece pausada. Sua interface foi preservada, mas suas operações de servidor precisam ser implementadas antes de reativação.
- Turnstile é obrigatório para aceitar solicitações públicas em modo conectado. Há também honeypot, limite de frequência e validação de tipo, tamanho e assinatura dos arquivos.
- O calendário precisa do mapeamento de colunas descrito no guia; a planilha original não é alterada.
- O cofre precisa ser escolhido e configurado; suas permissões são verificadas pelo próprio serviço.
- Backups JSON dos dados e backups dos arquivos Drive são separados. Teste a recuperação antes do uso regular.
- Cotas de Sheets, Drive e Gmail continuam aplicáveis.

Nunca versione segredos nem use prefixo `NEXT_PUBLIC_` para credenciais.

## Contas e senhas

O administrador é criado pelo link privado `/primeiro-acesso#token=...`, protegido por `CENTRAL_SETUP_TOKEN`. Usuário, credencial e configuração são salvos na mesma transação. O primeiro acesso fica bloqueado após o cadastro inicial.

A conta dedicada é **ti.mkidscg@gmail.com**. Sua autorização OAuth permite ao servidor usar as APIs; os integrantes continuam entrando com usuário e senha próprios. A produção usa o novo cliente em modo **Pessoal**, substituindo as credenciais anteriores de External/Testing e preservando a planilha e as pastas. A autorização usa credenciais próprias e acesso offline; o guia também mantém a alternativa local para clientes Desktop, sem pedir senhas pelo chat.

No modo de prévia, senhas fictícias usadas para testar o cadastro ficam apenas na memória da sessão, sem ir para o armazenamento do navegador. A página de login pode ser consultada em `/entrar`; o acesso real depende da configuração Google e da chave de senhas.

A chave `CENTRAL_PASSWORD_KEY` é necessária para consultar e validar as senhas existentes. Mantenha uma cópia protegida separada dos backups da planilha. Não troque a chave de um sistema em uso sem migrar as credenciais.


## Retomar a Biblioteca de Materiais

O módulo está preservado, com comentários em seus pontos de entrada. Para retomá-lo:

1. Implemente os métodos da Biblioteca em Node com a API Drive e restrição à pasta autorizada.
2. Reative a interface em `lib/features.ts` após validar permissões e operações de arquivos.
3. Publique pelo GitHub/Vercel.

Os anexos de pedidos e Checks usam sua própria pasta e continuam independentes da Biblioteca.

## Avisos e manutenção

Os avisos são processados em segundo plano após a resposta HTTP, pela API Gmail. Falhas ficam na fila persistente. Um cron diário autenticado retoma envios pendentes, limpa sessões e limites expirados e faz backup quando transcorridos sete dias. A programação é compatível com o plano Hobby; não há promessa de reenvio a cada cinco minutos. O envio é ao menos uma vez: interrupção entre envio e confirmação pode causar duplicata.
