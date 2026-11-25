# Revisão da versão 1.0.0

Data: 25/11/2026. Base revisada: `a97885ccbae14c580f46f09a6c9585a025cb48ab`.

## Verificações

- Testes automatizados de autenticação, revogação de sessão, permissões, perfil/foto, cofre, formulário público, prioridade, escala mensal, Check, alertas, fila de e-mail, acesso aos anexos e transações concorrentes.
- Testes de regressão para retorno de estado após gravações, ausência de credenciais na resposta, consultas restritas às tabelas necessárias, datas inválidas e funcionamento sem calendário.
- Testes de manutenção ociosa, cache de calendário e renovação única de autorização Google.
- Compilação de produção e TypeScript; auditoria de dependências com `npm audit`.
- Verificação visual em preview isolado, sem publicar escalas ou enviar avisos reais à equipe.

## Redução verificável de chamadas

| Fluxo | Antes | 1.0.0 |
| --- | --- | --- |
| Abrir a aplicação | GET de configuração + POST dos dados | Um POST |
| Salvar e atualizar a tela | POST de gravação + POST de bootstrap | Um POST de gravação com os dados atualizados |
| Visita sem sessão | Leitura de abas privadas antes de recusar | Recusa sem chamada ao Google |
| Manutenção sem pendências, processo aquecido | 6 chamadas Google; 9 com backup configurado e ainda válido | Uma leitura agrupada, sem escrita |
| Dados lidos por registro | A, B e C | A e B |
| Calendário, chamadas simultâneas no mesmo processo | Uma leitura por bootstrap | Uma leitura compartilhada; reaproveitamento por 60 segundos |

As contagens de gravação consideram uma operação simples, sem anexos e sem e-mail. A redução de duas para uma requisição nesses fluxos não representa uma estimativa de redução percentual da fatura. Instâncias novas ainda precisam renovar a autorização e obter metadados; filas, uploads, backups e concorrência acrescentam chamadas. A economia mensal depende do tráfego real.

O teste de manutenção confirma uma única consulta `batchGet`. A exclusão da coluna C mantém a coluna de atualização existente; apenas evita baixá-la quando não é usada. Nenhum dado privado de sessão, senha ou permissão recebeu cache compartilhado.

## Dependências e publicação

- Next.js 16.4.6, substituindo 16.3.4 após apontamentos da auditoria de dependências.
- Node.js 22.x fixado para evitar atualização automática para outra versão principal.
- Auditoria completa sem vulnerabilidades reportadas no conjunto instalado na revisão.
- Páginas principais continuam estáticas. A integração segue nas funções de São Paulo, sem banco, autenticação ou serviço novo.
- Atualização compatível com as abas existentes; nenhuma limpeza da planilha ou troca de chave de credenciais.

## Limites

Os testes de integração automatizados usam provedores simulados. A revisão em produção é de leitura e não envia comunicados de teste à equipe. A validação de recuperação de backups e anexos reais exige um ensaio operacional separado dos cadastros de uso corrente. A Biblioteca permanece desativada. O calendário pode demorar até 60 segundos para refletir uma alteração externa no mesmo processo.
