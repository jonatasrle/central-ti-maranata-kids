import { randomUUID } from "node:crypto";
import { googleJson } from "./google-client.js";
import { centralRepository, serverOptions } from "./runtime.js";
import { cleanupRequestAttachments } from "./request-attachment-cleanup.js";
export async function drainEmailQueue(repo = centralRepository(), send = sendEmail) {
    const dispatchId = randomUUID(), now = Date.now();
    const claimed = await repo.transaction(store => {
        const pending = store.rows("outbox").filter(row => (row.status === "Pendente" && row.nextAttempt <= now) || (row.status === "Enviando" && row.leaseUntil < now)).slice(0, 3);
        pending.forEach(row => store.put("outbox", { ...row, status: "Enviando", dispatchId, leaseUntil: now + 120000 }));
        return pending;
    }, { keys: ["outbox"] });
    if (!claimed.length)
        return { sent: 0, failed: 0 };
    const results = await Promise.all(claimed.map(async (row) => {
        try {
            await send(row);
            return { id: row.id, ok: true };
        }
        catch (error) {
            return { id: row.id, ok: false, permanent: !!error.permanent };
        }
    }));
    await repo.transaction(store => {
        for (const result of results) {
            const row = store.rows("outbox").find(row => row.id === result.id && row.dispatchId === dispatchId);
            if (!row)
                continue;
            const attempts = (row.attempts || 0) + (result.ok ? 0 : 1);
            store.put("outbox", { ...row, status: result.ok ? "Enviado" : result.permanent ? "Falha permanente" : "Pendente", sentAt: result.ok ? new Date().toISOString() : "", attempts, nextAttempt: result.ok || result.permanent ? 0 : Date.now() + Math.min(86400000, 2 ** attempts * 60000), leaseUntil: 0, lastError: result.ok ? "" : result.permanent ? "Destinatário inválido ou ausente." : "Falha no envio pelo Google. Reenvio pendente." });
            const notice = store.rows("notices").find(n => n.id === row.noticeId);
            if (notice)
                store.put("notices", { ...notice, emailStatus: result.ok ? "Enviado" : result.permanent ? "Falha · confira os destinatários" : "Falha · reenvio programado" });
        }
    }, { keys: ["outbox", "notices"] });
    return { sent: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok).length };
}
export async function sendEmail(row) {
    const addresses = Array.from(new Set(row.to || []));
    if (!addresses.length || addresses.some(address => !/^[^\s<>@,]+@[^\s<>@,]+\.[^\s<>@,]+$/.test(address)))
        throw Object.assign(new Error("Destinatário inválido."), { permanent: true });
    const subject = Buffer.from(String(row.subject)).toString("base64");
    const body = Buffer.from(String(row.body)).toString("base64").match(/.{1,76}/g)?.join("\r\n") || "";
    const message = [`To: ${addresses.join(", ")}`, `Subject: =?UTF-8?B?${subject}?=`, `Message-ID: <${row.id.replace(/[^a-zA-Z0-9-]/g, "")}@central-ti-maranata-kids.vercel.app>`, "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", body].join("\r\n");
    await googleJson("gmail", "/users/me/messages/send", { method: "POST", body: JSON.stringify({ raw: Buffer.from(message).toString("base64url") }) });
}
export async function weeklyBackup(repo = centralRepository(), options = serverOptions()) {
    const folder = options.config.BACKUP_FOLDER_ID;
    if (!folder)
        return { skipped: true, reason: "Pasta de backup não configurada." };
    const claim = randomUUID(), now = Date.now();
    const shouldRun = await repo.transaction(store => {
        const old = store.rows("jobs").find(row => row.id === "weekly-backup");
        if (old?.completedAt > now - 7 * 86400000 || old?.leaseUntil > now)
            return false;
        store.put("jobs", { ...old, id: "weekly-backup", claim, leaseUntil: now + 120000 });
        return true;
    }, { keys: ["jobs"] });
    if (!shouldRun)
        return { skipped: true };
    const store = await repo.load();
    const data = { version: 2, createdAt: new Date().toISOString(), ...Object.fromEntries(Object.entries(store.tables).filter(([key]) => !["sessions", "rateLimits", "jobs"].includes(key))) };
    const uploaded = await options.files.upload({ name: "Central-TI-" + new Date().toISOString().slice(0, 10) + ".json", mime: "application/json", bytes: Buffer.from(JSON.stringify(data)) }, folder);
    await repo.transaction(current => { const row = current.rows("jobs").find(r => r.id === "weekly-backup"); if (row?.claim === claim)
        current.put("jobs", { ...row, completedAt: Date.now(), leaseUntil: 0, fileId: uploaded.id }); }, { keys: ["jobs"] });
    return { ok: true };
}
export async function maintenance(repo = centralRepository(), options = serverOptions(), send = sendEmail) {
    const now = Date.now(), snapshot = await repo.load(["outbox", "jobs", "sessions", "rateLimits", "requests", "attachments"]);
    const attachments = await cleanupRequestAttachments(repo, options, snapshot);
    const pending = snapshot.rows("outbox").some(row => (row.status === "Pendente" && row.nextAttempt <= now) || (row.status === "Enviando" && row.leaseUntil < now));
    const email = pending ? await drainEmailQueue(repo, send) : { sent: 0, failed: 0 };
    const job = snapshot.rows("jobs").find(row => row.id === "weekly-backup");
    const backup = options.config.BACKUP_FOLDER_ID && !(job?.completedAt > now - 7 * 86400000 || job?.leaseUntil > now)
        ? await weeklyBackup(repo, options) : { skipped: true };
    if (["sessions", "rateLimits"].some(key => snapshot.rows(key).some(row => row.expires < now)))
        await repo.transaction(store => { for (const key of ["sessions", "rateLimits"])
        for (const row of store.rows(key))
            if (row.expires < Date.now())
                store.remove(key, row.id); }, { keys: ["sessions", "rateLimits"] });
    return { email, backup, attachments };
}
