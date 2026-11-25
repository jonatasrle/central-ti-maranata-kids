import { createHash } from "node:crypto";
import { CentralService, TABLES } from "./central-service.js";
import { SheetsRepository } from "./sheets-store.js";
import { DriveFiles } from "./drive-files.js";
import { googleJson } from "./google-client.js";
let repository;
export function centralRepository() {
    if (!repository || repository.id !== process.env.GOOGLE_SPREADSHEET_ID)
        repository = new SheetsRepository(process.env.GOOGLE_SPREADSHEET_ID);
    return repository;
}
export function serverOptions() {
    return { files: new DriveFiles(), config: { ATTACHMENTS_FOLDER_ID: process.env.GOOGLE_ATTACHMENTS_FOLDER_ID, BACKUP_FOLDER_ID: process.env.GOOGLE_BACKUP_FOLDER_ID, TEAM_GROUP_EMAIL: process.env.TEAM_GROUP_EMAIL, APP_URL: process.env.CENTRAL_APP_URL || "https://central-ti-maranata-kids.vercel.app" }, calendar: calendarEvents };
}
async function calendarEvents() {
    const id = process.env.GOOGLE_CALENDAR_SPREADSHEET_ID, sheet = process.env.GOOGLE_CALENDAR_SHEET_NAME;
    if (!id || !sheet)
        return [];
    if (!/^[-_A-Za-z0-9]{10,200}$/.test(id))
        throw new Error("Planilha de calendário inválida.");
    const data = await googleJson("sheets", `/spreadsheets/${id}/values/${encodeURIComponent("'" + sheet.replace(/'/g, "''") + "'!A:Z")}`);
    const values = data.values || [];
    const headers = (values[0] || []).map(v => String(v).trim().toLowerCase());
    const col = key => headers.indexOf((process.env["CALENDAR_COLUMN_" + key.toUpperCase()] || key).trim().toLowerCase());
    if (col("data") < 0 || col("titulo") < 0)
        throw new Error("Calendário precisa das colunas data e titulo.");
    return values.slice(1).filter(row => row[col("data")] && row[col("titulo")]).map((row, i) => ({ id: "cal-" + i, date: normalizeCalendarDate(String(row[col("data")])), title: String(row[col("titulo")]), time: String(row[col("horario")] || ""), ti: [true, "SIM", "Sim", "sim", "TRUE"].includes(row[col("ti")]), description: String(row[col("descricao")] || "") }));
}
export function normalizeCalendarDate(value) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value))
        return value;
    const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
    return parts ? `${parts[3]}-${parts[2].padStart(2, "0")}-${parts[1].padStart(2, "0")}` : value;
}
const authKeys = ["members", "credentials", "sessions"];
export async function runCentral(action, payload = {}, collection, record, session = "", requestKey = "local") {
    const repo = centralRepository();
    const options = serverOptions();
    let service;
    const execute = async (snapshot) => {
        service = new CentralService(snapshot, options);
        const p = { ...payload, requestKey };
        if (action === "login")
            return service.login(p);
        if (action === "initialAccountSetup")
            return service.initialAccountSetup(p);
        if (action === "publicInfo")
            return { classes: service.rows("classes").filter(c => c.active) };
        if (action === "publicRequest") {
            service.rate("public-" + requestKey, 5, 900);
            return service.createRequest(p, null);
        }
        const member = service.memberFor(session);
        if (action === "bootstrap")
            return service.bootstrap(member);
        if (action === "credentialGet")
            return service.credentialGet(p.memberId, member);
        if (action === "vaultReveal")
            return service.vaultReveal(p.id, member);
        if (action === "profileUpdate")
            return service.updateProfile(p, member, session);
        if (action === "schedulePublish")
            return service.publishSchedules(p, member);
        if (action === "upsert")
            return service.upsert(collection, record, member);
        if (action === "delete")
            return service.deleteRecord(collection, p.id, member);
        if (action === "fileGet")
            return service.fileGet(p.id, member);
        if (action === "logout") {
            service.removeRow("sessions", createHash("sha256").update(session).digest("hex"));
            return { ok: true };
        }
        service.fail("Operação inválida.");
    };
    try {
        if (action === "publicInfo")
            return await execute(await repo.load(["classes"]));
        if (action === "fileGet")
            return await execute(await repo.load([...authKeys, "attachments", "requests", "checks"]));
        if (action === "bootstrap")
            return await execute(await repo.load(Object.keys(TABLES).filter(k => !["rateLimits", "outbox", "attachments", "jobs"].includes(k))));
        return await repo.transaction(async (snapshot) => {
            const result = await execute(snapshot);
            return { ...result, emailQueued: [...snapshot.changes.values()].some(change => change.key === "outbox") };
        }, { preserveOnError: ["login", "publicRequest"].includes(action) ? ["rateLimits"] : [] });
    }
    catch (error) {
        // Só removemos uploads se a falha ocorreu antes da tentativa de commit; uma resposta perdida
        // da API pode ter confirmado a transação. Arquivos sem vínculo permanecem privados.
        if (error.code && error.code < 500 && !error.status && service?.createdFiles.length)
            await Promise.allSettled(service.createdFiles.map(id => options.files.trash(id)));
        return { error: error.code && error.code < 500 ? error.message : "Não foi possível concluir a operação com o Google. Confira a conexão e tente novamente.", code: error.code || 503 };
    }
}
