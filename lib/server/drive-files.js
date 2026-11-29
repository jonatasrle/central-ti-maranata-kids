import { randomUUID } from "node:crypto";
import { googleJson, googleRequest } from "./google-client.js";
import { REQUEST_FILE_MAX_BYTES } from "../request-attachments.ts";
const MAX_DOWNLOAD = REQUEST_FILE_MAX_BYTES;
export class DriveFiles {
    async metadata(id) { return googleJson("drive", `/files/${encodeURIComponent(id)}?fields=id,name,mimeType,size,parents,trashed,modifiedTime,webViewLink`); }
    async upload(file, folder) {
        const boundary = "central_" + randomUUID();
        const metadata = { name: file.name, mimeType: file.mime, parents: [folder] };
        const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${file.mime}\r\n\r\n`), file.bytes, Buffer.from(`\r\n--${boundary}--\r\n`)]);
        const created = await googleJson("upload", "/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink", { method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + boundary }, body });
        return { id: created.id, name: created.name, mime: created.mimeType, size: Number(created.size || file.bytes.length), parent: "attachments", type: "file", url: "/api/files?id=" + encodeURIComponent(created.id), driveUrl: created.webViewLink || "", modifiedAt: created.modifiedTime };
    }
    async beginUpload(file, folder) {
        const generated = await googleJson("drive", "/files/generateIds?count=1&space=drive&type=files");
        const id = generated.ids?.[0];
        if (!id || !/^[-_a-zA-Z0-9]+$/.test(id)) throw new Error("Não foi possível iniciar o anexo.");
        const response = await googleRequest("upload", "/files?uploadType=resumable&fields=id,name,mimeType,size,modifiedTime", {
            method: "POST", headers: { "Content-Type": "application/json", "X-Upload-Content-Type": file.mime, "X-Upload-Content-Length": String(file.size) },
            body: JSON.stringify({ id, name: file.name, mimeType: file.mime, parents: [folder] }),
        });
        const session = response.headers.get("Location");
        this.uploadPath(session);
        return { id, session };
    }
    uploadPath(session) {
        const url = new URL(session);
        if (url.origin !== "https://www.googleapis.com" || url.pathname !== "/upload/drive/v3/files" || !url.searchParams.get("upload_id") || url.username || url.password)
            throw new Error("Sessão de envio inválida.");
        return "/files" + url.search;
    }
    async uploadState(response, total) {
        if (response.status === 308) {
            const range = response.headers.get("Range");
            if (range && !/^bytes=0-\d+$/.test(range)) throw new Error("Resposta de envio inválida.");
            const offset = range ? Number(range.split("-")[1]) + 1 : 0;
            if (!Number.isSafeInteger(offset) || offset < 0 || offset >= total) throw new Error("Progresso de envio inválido.");
            return { offset, complete: false };
        }
        const file = await response.json();
        return { offset: total, complete: true, file };
    }
    async resumeUpload(row) {
        try {
            const response = await googleRequest("upload", this.uploadPath(row.uploadSession), {
                method: "PUT", headers: { "Content-Length": "0", "Content-Range": "bytes */" + row.size }, body: Buffer.alloc(0), redirect: "manual",
            }, true, true);
            return await this.uploadState(response, row.size);
        } catch (error) {
            if (error.status !== 404) throw error;
            try { return { offset: row.size, complete: true, file: await this.metadata(row.id) }; }
            catch (error) { if (error.status !== 404) throw error; throw Object.assign(new Error("O envio expirou. Selecione o arquivo novamente."), { code: 410 }); }
        }
    }
    async uploadChunk(row, bytes, offset) {
        try {
            const response = await googleRequest("upload", this.uploadPath(row.uploadSession), {
                method: "PUT", headers: { "Content-Type": row.mime, "Content-Length": String(bytes.length),
                    "Content-Range": `bytes ${offset}-${offset + bytes.length - 1}/${row.size}` }, body: bytes, redirect: "manual",
            }, true, true);
            return await this.uploadState(response, row.size);
        } catch (error) {
            // Consulta o estado antes de repetir uma gravação cuja resposta pode ter se perdido.
            if ([400, 404, 409, 500, 502, 503, 504].includes(error.status) || error.name === "TimeoutError" || error.name === "TypeError") {
                const state = await this.resumeUpload(row);
                if (state.complete || state.offset > offset) return state;
            }
            throw error;
        }
    }
    async stream(id, folder) {
        const meta = await this.metadata(id);
        if (meta.trashed || !meta.parents?.includes(folder))
            throw Object.assign(new Error("Arquivo não autorizado."), { code: 403 });
        if (Number(meta.size) > MAX_DOWNLOAD)
            throw Object.assign(new Error("Arquivo grande. Abra o original no Google Drive."), { code: 413 });
        const response = await googleRequest("drive", `/files/${encodeURIComponent(id)}?alt=media`, { signal: AbortSignal.timeout(55000) });
        const reader = response.body.getReader();
        let size = 0;
        const body = new ReadableStream({
            async pull(controller) {
                try {
                    const { value, done } = await reader.read();
                    if (done) { controller.close(); return; }
                    size += value.length;
                    if (size > MAX_DOWNLOAD) { await reader.cancel(); throw new Error("Arquivo muito grande."); }
                    controller.enqueue(value);
                } catch (error) { controller.error(error); }
            },
            async cancel(reason) { await reader.cancel(reason); },
        });
        return { name: meta.name, mime: meta.mimeType, body };
    }
    async download(id, folder) {
        const file = await this.stream(id, folder);
        return { name: file.name, mime: file.mime, bytes: Buffer.from(await new Response(file.body).arrayBuffer()) };
    }
    async trash(id) { return googleJson("drive", `/files/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ trashed: true }) }); }
    async remove(id, folder) {
        let meta;
        try { meta = await this.metadata(id); }
        catch (error) { if (error.status === 404) return; throw error; }
        if (!folder || !meta.parents?.includes(folder) || meta.mimeType === "application/vnd.google-apps.folder")
            throw Object.assign(new Error("Arquivo fora da pasta de anexos."), { code: 403 });
        try { await googleRequest("drive", `/files/${encodeURIComponent(id)}`, { method: "DELETE" }); }
        catch (error) { if (error.status !== 404) throw error; }
    }
}
