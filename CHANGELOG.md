# Histórico de versões

## 1.0.0 — 25/11/2026

- Revisão dos módulos de solicitações, escala, Check, PCH, usuários, perfil, cofre, calendário, inventário, compras, notificações, anexos e manutenção.
- Retorno dos dados atualizados na própria gravação; remoção do carregamento duplicado e fila de gravações no navegador.
- Leitura seletiva das abas, manutenção sem transações ociosas, cache curto do calendário e reutilização de índices na PCH.
- Correção da ordenação do histórico, datas inválidas, preservação de prioridade/status e seleção de integrante na PCH.
- Reenvio do mesmo comunicado não duplica o aviso/e-mail. Fila sem destinatários não entra em retentativas infinitas.
- Falha no calendário não bloqueia o restante do sistema; falha de integração em produção não ativa dados ilustrativos.
- Next.js atualizado para 16.4.6; Node.js fixado em 22.x; identificação 1.0.0 na interface.
- Preservados os dados existentes, o login próprio, a integração direta com Google, o cofre interno e a Biblioteca pausada.
