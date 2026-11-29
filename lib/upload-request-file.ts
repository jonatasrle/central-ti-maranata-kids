import { REQUEST_CHUNK_BYTES, REQUEST_FILE_MAX_BYTES } from "./request-attachments.ts";

export async function uploadRequestFile(file: File, submissionId: string, slot: number,
  call: (action: string, payload: any) => Promise<any>, onProgress: (percent: number) => void = () => {}) {
  if (!file.size || file.size > REQUEST_FILE_MAX_BYTES) throw new Error("Cada arquivo pode ter até 20 MB.");
  let state = await call("publicRequestUploadStart", { submissionId, slot, printAcknowledged: true,
    file: { name: file.name, mime: file.type, size: file.size } });
  while (!state.complete) {
    const offset = state.offset;
    if (!Number.isSafeInteger(offset) || offset < 0 || offset >= file.size) throw new Error("Não foi possível retomar o envio.");
    onProgress(Math.floor(offset * 100 / file.size));
    const bytes = new Uint8Array(await file.slice(offset, offset + REQUEST_CHUNK_BYTES).arrayBuffer());
    let binary = "";
    for (let index = 0; index < bytes.length; index += 32768) binary += String.fromCharCode(...bytes.subarray(index, index + 32768));
    const next = await call("publicRequestUploadChunk", { submissionId, id: state.id, offset, data: btoa(binary) });
    if (!next.complete && next.offset <= offset) throw new Error("O envio não avançou. Tente novamente para retomar.");
    state = next;
  }
  if (!state.file || state.offset !== file.size) throw new Error("O arquivo não foi concluído. Tente novamente.");
  onProgress(100);
  return state.file;
}
