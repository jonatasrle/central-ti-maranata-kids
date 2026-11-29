# Central T.I. · Maranata Kids Campo Grande

Aplicação **Next.js**, versionada no GitHub e preparada para deploy na **Vercel**, com a logo original do ministério. **Google Sheets** é a base operacional; os arquivos ficam no **Google Drive da secretaria**.

## Estado da versão

**Versão 1.0.0.** A Biblioteca de Materiais está pausada; seu código foi preservado atrás da chave `MATERIALS_LIBRARY_ENABLED = false`, em `lib/features.ts`. As demais áreas continuam disponíveis, com formulários, edição, filtros e navegação responsiva. Ambientes locais e de preview sem variáveis Google abrem uma **prévia explicitamente identificada**: dados ilustrativos e alterações ficam apenas no navegador, sem e-mail ou upload real. Em produção, a falta de configuração mostra um erro e nunca oferece cadastro de dados ilustrativos.

O backend operacional está em `lib/server/`, executado na Vercel, usando as APIs do Sheets, Drive e Gmail diretamente. A autorização da conta dedicada foi conectada pelo cliente em modo Pessoal. Em 25/11/2026, foram confirmados o cadastro e login do administrador, leitura e gravação na planilha real, acesso à pasta privada de anexos e envio de um comunicado apenas ao administrador, com confirmação da API Gmail. O primeiro acesso foi desativado após o cadastro. Os testes automatizados usam serviços simulados; as demais verificações operacionais estão descritas [no guia](integrations/SETUP.md).

## Executar

Requer Node.js 22.13 ou superior dentro da série **22.x**, fixada também na Vercel. Next.js 16.4.6.

```bash
npm ci
npm run dev
```

Abra `http://localhost:3000`. O formulário público é `/solicitar`; links por classe usam nomes como `/solicitar/edi-baby-2`, `/solicitar/5-6-anos` e `/solicitar/juniores`, já com a classe selecionada. Links e QR Codes são gerados em Configurações. Os links anteriores com `?publico=1&classe=ID` continuam funcionando.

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
| Escalas       | Sugestão mensal inclui todos os integrantes disponíveis antes de repetir; amplia equipes quando necessário. Edições por domingo ficam no rascunho. Publicação completa do mês, em uma transação, com um único aviso/e-mail consolidado. Reenvio idêntico não gera outro aviso. |
| PCH           | Grade permanente de segunda a domingo, 07h–22h a cada 30 minutos. Checkbox significa indisponibilidade; cores mostram a compatibilidade da equipe.                                                               |
| Materiais (pausado) | Código preservado; sem menu, cards, consultas ou operações no Drive. Ao reativar: navegação e busca nas pastas autorizadas; prévia/download, upload, criação de pastas, renomeação, movimentação e acesso ao original no Drive. Sem duplicar armazenamento.                                        |
| Calendário    | Leitura da planilha existente; indicação de eventos com participação do T.I. Sem agenda paralela.                                                                                                                |
| Inventário    | Nome, SKU, quantidade e funcionamento. Sem patrimônio, série, localização ou histórico de manutenção.                                                                                                            |
| Compras       | Material, quantidade, justificativa, aprovação e recebimento. Sem prioridade.                                                                                                                                    |
| Credenciais   | Cofre interno com nome e senha. A equipe consulta pelo ícone de olho; o administrador cadastra e edita.                                                                                                      |
| Integrantes   | Nome, e-mail opcional para avisos (pode ser incluído depois), usuário, senha administrável, permissão, ativo/inativo; histórico de datas escaladas e presença quando há Check. Coordenação tem as mesmas permissões de Integrante. |
| Notificações  | Recados, leitura por integrante, alerta consolidado por Check e fila de e-mails com novas tentativas após falhas.                                                                                                |
| Configurações | Nome, e-mail administrativo, classes, links/QR Codes, conexões e auditoria. O menu do usuário permite editar o próprio nome, usuário de login e foto.                                                         |

## Código

- `app/central.tsx`: interface e fluxos dos módulos.
- `app/globals.css`: identidade visual e layouts responsivos; azul `#17396f`, laranja `#ff6c2e`, verde e azul claro.
- `lib/central.ts`: dados de exemplo, domingos e sugestões de escala.
- `app/api/`: API do sistema, login por usuário/senha, sessão HttpOnly e arquivos protegidos.
- `lib/central-server.ts`: entrada do backend, sessão e autorização no servidor.
- `lib/server/`: regras, cliente OAuth, consultas em lote, transações, arquivos, avisos e backups.
- `tests/central.test.ts`: disponibilidade, autorização, último administrador, duplicidade de Check e alerta consolidado.

A planilha tem uma aba por entidade, com `id`, `dados_json` e `atualizado_em`. Relacionamentos usam IDs estáveis. Arquivos não ficam nas células. Leituras são agrupadas em uma consulta à API. Gravações usam `batchUpdate` atômico e posse exclusiva temporária na própria planilha, com identificador único, para impedir alterações concorrentes e gravações de processos expirados.

O login usa usuário e senha próprios do site, sem login Google e sem recuperação automática de senha. O administrador cadastra, altera e consulta as senhas na área de Integrantes. As senhas são guardadas com criptografia reversível AES-256-GCM na aba privada `AcessosUsuarios`; a chave permanece na Vercel, fora da planilha. A consulta exige permissão administrativa no servidor e fica na auditoria sem registrar a senha. A sessão opaca dura oito horas; o cookie é HttpOnly/SameSite e só o hash do token de sessão fica no Sheets. Alterações administrativas de senha, usuário, permissão ou situação revogam as sessões desse integrante. Ao mudar o usuário pelo próprio perfil, as outras sessões são encerradas e a atual permanece válida. Cada operação verifica o integrante ativo e suas permissões no servidor. A Coordenação tem acesso de integrante nesta versão; aprovações específicas podem ser detalhadas sem conceder administração.

O menu do usuário oferece **Configurar perfil** e **Sair**. Cada integrante pode editar apenas o próprio nome, usuário de login e foto; a API não aceita alterações de papel, situação, e-mail ou outro integrante por esse caminho. A foto original (JPG, PNG ou WEBP, até 5 MB) é recortada e reduzida no navegador para uma miniatura JPEG de até 256 px e 24 KB, armazenada no registro do integrante e validada no servidor.

O cofre da equipe fica na aba privada `CofreCredenciais`. Suas senhas usam AES-256-GCM com contexto separado das credenciais de login e a mesma chave do servidor. O bootstrap retorna somente nomes e identificadores: a senha é consultada individualmente, mediante sessão válida, ao clicar no olho, com auditoria e resposta sem cache. Senhas reveladas ficam apenas na memória da página e são descartadas ao ocultar, atualizar os dados ou sair dessa área. O cadastro e a edição são restritos ao administrador.

Nas solicitações, selecionar **Outro** em Tipo de papel exibe **Qual tipo de papel?**. O texto é obrigatório nesse caso, fica em `paperOther` e aparece na lista e nos detalhes do pedido. Os registros antigos permanecem compatíveis.

## Otimizações da versão 1.0

- Carregamento inicial em uma requisição; acessos sem sessão não consultam a planilha privada.
- Solicitações e avisos são atualizados automaticamente a cada 30 segundos nas telas Visão geral, Solicitações e Notificações, e ao retornar à aba ou à conexão. A consulta autenticada lê somente acesso, pedidos e avisos, sem calendário, anexos ou escritas. Pausa em abas ocultas, sem conexão e durante formulários/gravações; falhas repetidas aumentam o intervalo até dois minutos. Respostas anteriores a uma gravação são descartadas para não desfazer alterações locais.
- Gravações autenticadas devolvem o estado já validado, dispensando outra chamada de bootstrap. Edições rápidas no mesmo navegador são salvas em sequência.
- Login, formulário público, cofre, e-mail e manutenção carregam somente as abas necessárias. Somente as colunas A e B são lidas; a coluna C continua sendo escrita para manter o histórico de atualização.
- Quando não há fila, backup semanal vencido ou sessões expiradas, a manutenção usa uma leitura agrupada e nenhuma transação de escrita.
- O calendário usa cache de 60 segundos por processo; consultas simultâneas compartilham a mesma leitura. Sua indisponibilidade não bloqueia os outros módulos.
- Histórico e comunicados aparecem do mais recente para o mais antigo. A resposta limita o histórico aos 200 registros mais recentes; a planilha e os backups preservam os demais.
- PCH e busca de integrantes usam índices em memória. Datas inválidas, campos fora das opções aceitas e destinatários ausentes são tratados antes de trabalho desnecessário.

Detalhes de validação e limites das medições estão em [RELEASE-1.0.md](docs/RELEASE-1.0.md).

## Limites e pendências

- A integração Google está conectada em produção. O formulário público não depende de serviço externo de verificação. Upload e abertura de anexos pelo site, alertas de Check e recuperação de backup ainda precisam da validação operacional completa.
- Solicitações aceitam até **10 anexos e 20 MB no total**, inclusive um único arquivo de **20 MB**. Arquivos são enviados em partes de até 3 MB por sessões retomáveis do Drive. A URL da sessão fica apenas no servidor; o navegador recebe só o identificador e o progresso. Tentativas repetidas consultam os bytes já confirmados pelo Drive. A conclusão vincula apenas uploads completos daquele envio e origem, sem confiar nos metadados do navegador. A abertura/download dos anexos usa streaming autenticado e mantém a verificação de pasta, permissão e retenção.
- Anexos de solicitações são excluídos definitivamente ao cancelar o pedido ou após **um mês de calendário desde a criação**, inclusive para pedidos pendentes/concluídos. O histórico e os nomes ficam preservados. Cancelamentos iniciam a limpeza em segundo plano; o cron diário remove vencidos, retoma falhas e limpa uploads incompletos após uma hora. A remoção física pode aguardar a próxima execução diária e ocorre em lotes de até 20 arquivos. O acesso pelo site encerra no cancelamento/vencimento. Evidências de Checks não entram nessa regra e mantêm o limite de quatro arquivos/3 MB.
- A Biblioteca permanece pausada. Sua interface foi preservada, mas suas operações de servidor precisam ser implementadas antes de reativação.
- O formulário público mantém honeypot, limite de frequência no servidor, conferência de origem e validação dos campos e dos arquivos. Não exige CAPTCHA nem chaves adicionais.
- O calendário precisa do mapeamento de colunas descrito no guia; a planilha original não é alterada.
- O cofre interno usa a chave `CENTRAL_PASSWORD_KEY` já existente; não é necessário contratar ou configurar outro serviço.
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

Cada nova solicitação gera um aviso interno e um e-mail para os administradores ativos, o endereço administrativo configurado e os integrantes ativos da escala **publicada para a data necessária do pedido**. Endereços repetidos são unificados; pessoas de outros dias, rascunhos e o grupo geral não recebem esse aviso. Sem escala publicada, o administrador continua recebendo. Integrantes sem e-mail cadastrado recebem apenas o aviso interno; repetir o mesmo envio não cria outro aviso. A regra usa a escala existente no momento do pedido e não envia avisos retroativos ao publicar uma escala depois.
