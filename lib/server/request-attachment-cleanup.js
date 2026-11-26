import { requestAttachmentReason } from "../request-attachments.ts";
import { randomUUID } from "node:crypto";

export async function cleanupRequestAttachments(repo, options, snapshot, requestId) {
    const store = snapshot || await repo.load(["requests", "attachments"]);
    const requests = new Map(store.rows("requests").map(row => [row.id, row]));
    const now = Date.now();
    const eligible = (file, requests, at) => {
        if (file.deletedAt) return "";
        const request = requests.get(file.recordId);
        if (requestId && request?.id !== requestId) return "";
        return request ? requestAttachmentReason(request, at)
            : file.pendingRequest && file.expiresAt <= at ? "Envio não concluído" : "";
    };
    const candidates = store.rows("attachments").filter(file => !file.deletedAt && eligible(file, requests, now) && !(file.deletionLeaseUntil > now)).slice(0, 20);
    if (!candidates.length) return { deleted: 0, failed: 0 };
    const claim = randomUUID();
    const pending = await repo.transaction(current => {
        const requests = new Map(current.rows("requests").map(row => [row.id, row]));
        return candidates.flatMap(candidate => {
            const file = current.rows("attachments").find(file => file.id === candidate.id);
            if (!file || file.deletedAt || file.deletionLeaseUntil > Date.now()) return [];
            const reason = eligible(file, requests, Date.now());
            if (!reason) return [];
            current.put("attachments", { ...file, deletingAt: file.deletingAt || new Date().toISOString(),
                deletionClaim: claim, deletionLeaseUntil: Date.now() + 120000 });
            return [{ file, reason }];
        });
    }, { keys: ["requests", "attachments"] });
    if (!pending.length) return { deleted: 0, failed: 0 };
    const results = [];
    // Lotes pequenos limitam o tempo da função e permitem retomar falhas na manutenção diária.
    for (let index = 0; index < pending.length; index += 4) {
        await Promise.all(pending.slice(index, index + 4).map(async item => {
            try {
                const folder = options.config.ATTACHMENTS_FOLDER_ID;
                if (!folder) throw new Error("Pasta de anexos não configurada.");
                await options.files.remove(item.file.id, folder);
                results.push({ ...item, ok: true });
            } catch { results.push({ ...item, ok: false }); }
        }));
    }
    await repo.transaction(current => {
        for (const { file, reason, ok } of results) {
            const row = current.rows("attachments").find(row => row.id === file.id);
            if (!row || row.deletedAt || row.deletionClaim !== claim) continue;
            if (!ok) { current.put("attachments", { ...row, deletionLeaseUntil: 0 }); continue; }
            const removed = { id: row.id, recordId: row.recordId, name: row.name, mime: row.mime, size: row.size,
                deletedAt: new Date().toISOString(), deletionReason: reason };
            current.put("attachments", removed);
            const request = current.rows("requests").find(request => request.id === row.recordId);
            if (request) current.put("requests", { ...request,
                files: (request.files || []).map(entry => entry.id === row.id ? removed : entry) });
        }
    }, { keys: ["requests", "attachments"] });
    return { deleted: results.filter(result => result.ok).length, failed: results.filter(result => !result.ok).length };
}
