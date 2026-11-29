export const REQUEST_MAX_FILES = 10;
export const REQUEST_MAX_BYTES = 20 * 1024 * 1024;
export const REQUEST_FILE_MAX_BYTES = REQUEST_MAX_BYTES;
export const REQUEST_CHUNK_BYTES = 3 * 1024 * 1024;
export const REQUEST_UPLOAD_TTL = 60 * 60 * 1000;
export const REQUEST_ATTACHMENT_HINT = "Até 10 arquivos e 20 MB no total, inclusive em um único arquivo.";
export const REQUEST_RETENTION_NOTICE = "Os anexos são excluídos definitivamente ao cancelar o pedido ou após um mês do envio. O histórico da solicitação é mantido.";

// Um mês de calendário, preservando a hora e limitando o dia ao último do mês seguinte.
export function requestAttachmentExpiry(createdAt: string): string {
  const date = new Date(createdAt);
  if (!Number.isFinite(date.getTime())) return "";
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + 1);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.toISOString();
}

export function requestAttachmentReason(request: Record<string, any>, now = Date.now()): string {
  if (request.status === "Cancelada" || request.attachmentsCancelledAt) return "Pedido cancelado";
  const expires = request.attachmentsExpireAt || requestAttachmentExpiry(request.createdAt || request.date || "");
  return expires && Date.parse(expires) <= now ? "Prazo de um mês encerrado" : "";
}
