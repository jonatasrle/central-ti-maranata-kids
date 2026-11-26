import { randomUUID } from "node:crypto";
import { googleJson, googleRequest } from "./google-client.js";
const MAX_DOWNLOAD = 12 * 1024 * 1024;
export class DriveFiles {
    async metadata(id) { return googleJson("drive", `/files/${encodeURIComponent(id)}?fields=id,name,mimeType,size,parents,trashed,modifiedTime,webViewLink`); }
    async upload(file, folder) {
        const boundary = "central_" + randomUUID();
        const metadata = { name: file.name, mimeType: file.mime, parents: [folder] };
        const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${file.mime}\r\n\r\n`), file.bytes, Buffer.from(`\r\n--${boundary}--\r\n`)]);
        const created = await googleJson("upload", "/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink", { method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + boundary }, body });
        return { id: created.id, name: created.name, mime: created.mimeType, size: Number(created.size || file.bytes.length), parent: "attachments", type: "file", url: "/api/files?id=" + encodeURIComponent(created.id), driveUrl: created.webViewLink || "", modifiedAt: created.modifiedTime };
    }
    async download(id, folder) {
        const meta = await this.metadata(id);
        if (meta.trashed || !meta.parents?.includes(folder))
            throw Object.assign(new Error("Arquivo não autorizado."), { code: 403 });
        if (Number(meta.size) > MAX_DOWNLOAD)
            throw Object.assign(new Error("Arquivo grande. Abra o original no Google Drive."), { code: 413 });
        const response = await googleRequest("drive", `/files/${encodeURIComponent(id)}?alt=media`);
        const reader = response.body.getReader();
        const parts = [];
        let size = 0;
        for (;;) {
            const { value, done } = await reader.read();
            if (done)
                break;
            size += value.length;
            if (size > MAX_DOWNLOAD) {
                await reader.cancel();
                throw Object.assign(new Error("Arquivo muito grande."), { code: 413 });
            }
            parts.push(Buffer.from(value));
        }
        return { name: meta.name, mime: meta.mimeType, bytes: Buffer.concat(parts) };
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
