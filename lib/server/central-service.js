import { createHash, randomUUID, randomBytes } from "node:crypto";
import { decryptPassword, passwordsMatch } from "../passwords.ts";
import { validateAvatar } from "./profile-avatar.js";
import { sundays, validDate } from "../central.ts";
import { PRINT_COLORS, PRINT_PAPERS, PRINT_NOTICE } from "../print-request.ts";
import { REQUEST_MAX_FILES, REQUEST_MAX_BYTES, REQUEST_FILE_MAX_BYTES, REQUEST_CHUNK_BYTES, REQUEST_UPLOAD_TTL, requestAttachmentExpiry, requestAttachmentReason } from "../request-attachments.ts";
export const TABLES = {
    members: "Integrantes",
    classes: "Classes",
    requests: "Solicitacoes",
    schedules: "Escalas",
    availability: "Disponibilidades",
    checks: "Checks",
    inventory: "Inventario",
    purchases: "Compras",
    notices: "Notificacoes",
    pch: "PCH",
    audit: "Historico",
    settings: "Configuracoes",
    attachments: "Arquivos",
    outbox: "FilaEmail",
    sessions: "Sessoes",
    credentials: "AcessosUsuarios",
    vault: "CofreCredenciais",
    rateLimits: "LimitesAcesso",
    jobs: "Tarefas",
};
const EQUIPMENT = [
    "Impressora Laser Samsung",
    "Impressora EPSON (Secretárias)",
    "Computador do T.I.",
    "Computador das Secretárias",
];
const INTERNET = [
    "Computador do T.I.",
    "Computador das Secretárias",
    "Rede Wi-Fi",
];
const MIME = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "image/png",
    "image/jpeg",
    "image/webp",
    "text/plain",
];
export class CentralService {
    constructor(store, options = {}) { this.store = store; this.options = options; this.createdFiles = []; }
    rows(key) { return this.store.rows(key); }
    put(key, row) { return this.store.put(key, row); }
    removeRow(key, id) { return this.store.remove(key, id); }
    uuid() { return randomUUID(); }
    sha(value) { return createHash("sha256").update(String(value)).digest("hex"); }
    props() { return { getProperty: (key) => this.options.config?.[key] || "" }; }
    need(key) { const value = this.props().getProperty(key); if (!value)
        this.fail("Configuração pendente: " + key, 503); return value; }
    rate(key, limit, seconds) {
        const id = this.sha(key), old = this.rows("rateLimits").find(r => r.id === id), now = Date.now();
        const count = old && old.expires > now ? old.count : 0;
        if (count >= limit)
            this.fail("Muitas tentativas. Aguarde um pouco e tente novamente.", 429);
        this.put("rateLimits", { id, count: count + 1, expires: old && old.expires > now ? old.expires : now + seconds * 1000 });
    }
    login(p) {
        const username = String(p.username || "").trim().toLowerCase();
        if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username) || typeof p.password !== "string" || p.password.length > 128)
            this.fail("Usuário ou senha inválidos.", 401);
        this.rate("login-ip-" + p.requestKey, 60, 900);
        this.rate("login-user-" + username, 10, 900);
        const member = this.rows("members").find(m => m.active && m.username === username);
        const credential = member && this.rows("credentials").find(c => c.id === member.id);
        if (!credential || !passwordsMatch(p.password, decryptPassword(credential.passwordCiphertext, this.options.passwordKey)))
            this.fail("Usuário ou senha inválidos.", 401);
        const token = randomBytes(32).toString("base64url");
        this.put("sessions", { id: this.sha(token), memberId: member.id, authRevision: credential.revision, expires: Date.now() + 8 * 60 * 60 * 1000 });
        return { token };
    }
    initialAccountSetup(p) {
        if (this.rows("credentials").length || this.rows("members").length || this.rows("settings").some(r => r.setupComplete))
            this.fail("O primeiro acesso já foi configurado.", 409);
        const username = String(p.username || "").trim().toLowerCase(), email = this.text(p.email, 180).toLowerCase();
        if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username) || !/^\S+@\S+\.\S+$/.test(email) || !this.validPasswordCiphertext(p.passwordCiphertext))
            this.fail("Confira o usuário, e-mail e senha do administrador.");
        const id = this.uuid();
        this.put("members", { id, name: "Jônatas", username, email, role: "Administrador", active: true });
        this.put("credentials", { id, passwordCiphertext: p.passwordCiphertext, revision: this.uuid() });
        this.put("settings", { id: "main", name: "Central T.I.", adminEmail: email, setupComplete: true });
        return { ok: true };
    }
    normalizedUsername(value) { const username = this.text(value || "", 40).toLowerCase(); if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username))
        this.fail("Use um usuário de 3 a 40 caracteres."); return username; }
    validPasswordCiphertext(value) { return typeof value === "string" && value.length <= 800 && /^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{22}$/.test(value); }
    text(value, max) { if (typeof value !== "string" || value.length > max)
        this.fail("Texto inválido."); return value.trim(); }
    credentialGet(memberId, member) { this.admin(member); const credential = this.rows("credentials").find(c => c.id === this.text(memberId, 150)); if (!credential)
        this.fail("Este integrante ainda não tem senha cadastrada.", 404); this.log(member, "Consulta de senha de integrante", memberId); return { passwordCiphertext: credential.passwordCiphertext }; }
    vaultReveal(id, member) {
        const entry = this.rows("vault").find(row => row.id === this.text(id, 150));
        if (!entry) this.fail("Credencial não encontrada.", 404);
        this.log(member, "Consulta de credencial da equipe", entry.id);
        return { secretCiphertext: entry.secretCiphertext };
    }
    updateProfile(input, member, session) {
        const name = this.text(input.name, 120), username = this.normalizedUsername(input.username);
        if (!name) this.fail("Informe seu nome.");
        if (this.rows("members").some(row => row.id !== member.id && row.username === username)) this.fail("Usuário já cadastrado.");
        const avatar = input.avatar === undefined ? member.avatar || "" : validateAvatar(input.avatar);
        const row = { ...member, name, username, avatar };
        this.put("members", row);
        if (username !== member.username) {
            const currentSession = this.sha(session);
            this.rows("sessions").filter(s => s.memberId === member.id && s.id !== currentSession).forEach(s => this.removeRow("sessions", s.id));
        }
        this.log(row, "Atualização do próprio perfil", member.id);
        return { ok: true };
    }
    async calendarEvents() { return this.options.calendar ? this.options.calendar() : []; }
    listMaterials() { return []; } // Biblioteca preservada na interface, desativada nesta versão.
    async uploadAttachments(files, recordId) {
        if (!Array.isArray(files) || files.length > 4)
            this.fail("Use no máximo quatro arquivos.");
        let size = 0;
        const items = files.map(f => { const existing = this.rows("attachments").find(a => a.id === f.id && a.recordId === recordId); const decoded = existing ? null : this.decodeUpload(f); size += existing ? existing.size || 0 : decoded.size; return { existing, decoded }; });
        if (size > 3 * 1024 * 1024)
            this.fail("Os anexos devem somar no máximo 3 MB.");
        const result = [];
        for (const { existing, decoded } of items) {
            if (existing) {
                result.push(existing);
                continue;
            }
            const meta = await this.options.files.upload(decoded, this.need("ATTACHMENTS_FOLDER_ID"));
            this.createdFiles.push(meta.id);
            const row = { ...meta, recordId, uploadedAt: new Date().toISOString() };
            this.put("attachments", row);
            result.push(row);
        }
        return result;
    }
    attachmentInfo(file) {
        return { id: file.id, name: file.name, mime: file.mime, size: file.size, parent: "attachments", type: "file",
            url: "/api/files?id=" + encodeURIComponent(file.id), modifiedAt: file.modifiedAt };
    }
    async stageRequestAttachment(input) {
        if (!/^[a-f0-9-]{36}$/i.test(input.submissionId || "") || !Number.isInteger(input.slot) || input.slot < 0 || input.slot >= REQUEST_MAX_FILES)
            this.fail("Envio de anexo inválido.");
        if (input.printAcknowledged !== true) this.fail("Confirme a ciência do aviso sobre impressão antes de enviar.");
        const decoded = this.decodeUpload(input.file || {});
        const ownerKey = this.sha(input.requestKey), contentHash = createHash("sha256").update(decoded.bytes).digest("hex");
        const group = this.rows("attachments").filter(file => file.pendingRequest && file.uploadGroup === input.submissionId && file.ownerKey === ownerKey && !file.deletedAt);
        const old = group.find(file => file.slot === input.slot);
        if (old) {
            if (old.deletingAt || old.expiresAt <= Date.now()) this.fail("O envio expirou. Selecione os arquivos novamente.");
            if (old.contentHash !== contentHash || old.name !== decoded.name || old.mime !== decoded.mime) this.fail("Selecione os arquivos novamente para iniciar outro envio.");
            return { ok: true, file: this.attachmentInfo(old) };
        }
        if (group.length >= REQUEST_MAX_FILES || group.reduce((sum, file) => sum + file.size, 0) + decoded.size > REQUEST_MAX_BYTES)
            this.fail("Use até 10 arquivos, somando 20 MB por pedido.");
        const meta = await this.options.files.upload(decoded, this.need("ATTACHMENTS_FOLDER_ID"));
        this.createdFiles.push(meta.id);
        const row = { ...meta, recordId: "upload-" + input.submissionId, pendingRequest: true, uploadGroup: input.submissionId,
            ownerKey, contentHash, slot: input.slot, uploadedAt: new Date().toISOString(), expiresAt: Date.now() + REQUEST_UPLOAD_TTL };
        this.put("attachments", row);
        return { ok: true, file: this.attachmentInfo(row) };
    }
    requestUploadStatus(row) {
        const complete = !row.uploadSession || row.uploadComplete === true;
        return { ok: true, id: row.id, offset: complete ? row.size : row.uploadedBytes || 0, complete,
            ...(complete ? { file: this.attachmentInfo(row) } : {}) };
    }
    applyRequestUploadState(row, state) {
        if (!Number.isSafeInteger(state.offset) || state.offset < 0 || state.offset > row.size
            || (state.complete && (state.file?.id !== row.id || Number(state.file?.size) !== row.size || state.file?.mimeType !== row.mime))
            || (!state.complete && state.offset === row.size)) this.fail("Não foi possível confirmar o arquivo no Google Drive.", 503);
        const updated = { ...row, uploadedBytes: state.offset, uploadComplete: state.complete,
            expiresAt: Date.now() + REQUEST_UPLOAD_TTL,
            ...(state.complete ? { modifiedAt: state.file.modifiedTime } : {}) };
        this.put("attachments", updated);
        return this.requestUploadStatus(updated);
    }
    async startRequestUpload(input) {
        if (!/^[a-f0-9-]{36}$/i.test(input.submissionId || "") || !Number.isInteger(input.slot) || input.slot < 0 || input.slot >= REQUEST_MAX_FILES)
            this.fail("Envio de anexo inválido.");
        if (input.printAcknowledged !== true) this.fail("Confirme a ciência do aviso sobre impressão antes de enviar.");
        const source = input.file || {}, name = this.text(source.name, 180).replace(/[\\/\u0000-\u001f]/g, "_");
        if (!name || !MIME.includes(source.mime)) this.fail("Formato ou nome de arquivo inválido.");
        if (!Number.isSafeInteger(source.size) || source.size < 1 || source.size > REQUEST_FILE_MAX_BYTES) this.fail("Cada arquivo pode ter até 20 MB.");
        const ownerKey = this.sha(input.requestKey);
        const group = this.rows("attachments").filter(file => file.pendingRequest && file.uploadGroup === input.submissionId && file.ownerKey === ownerKey && !file.deletedAt);
        const old = group.find(file => file.slot === input.slot);
        if (old) {
            if (old.deletingAt || old.expiresAt <= Date.now()) this.fail("O envio expirou. Selecione o arquivo novamente.");
            if (old.name !== name || old.mime !== source.mime || old.size !== source.size) this.fail("Selecione os arquivos novamente para iniciar outro envio.");
            if (!old.uploadSession || old.uploadComplete) return this.requestUploadStatus(old);
            return this.applyRequestUploadState(old, await this.options.files.resumeUpload(old));
        }
        if (group.length >= REQUEST_MAX_FILES || group.reduce((sum, file) => sum + file.size, 0) + source.size > REQUEST_MAX_BYTES)
            this.fail("Use até 10 arquivos, somando 20 MB por pedido.");
        const started = await this.options.files.beginUpload({ name, mime: source.mime, size: source.size }, this.need("ATTACHMENTS_FOLDER_ID"));
        const row = { id: started.id, name, mime: source.mime, size: source.size, recordId: "upload-" + input.submissionId,
            pendingRequest: true, uploadGroup: input.submissionId, ownerKey, slot: input.slot,
            uploadSession: started.session, uploadedBytes: 0, uploadComplete: false,
            uploadedAt: new Date().toISOString(), expiresAt: Date.now() + REQUEST_UPLOAD_TTL };
        this.put("attachments", row);
        return this.requestUploadStatus(row);
    }
    async uploadRequestChunk(input) {
        const row = this.rows("attachments").find(file => file.id === input.id && file.pendingRequest
            && file.uploadGroup === input.submissionId && file.ownerKey === this.sha(input.requestKey));
        if (!row || row.deletedAt || row.deletingAt || row.expiresAt <= Date.now()) this.fail("Envio inválido ou expirado.", 403);
        if (typeof input.data !== "string" || input.data.length > Math.ceil(REQUEST_CHUNK_BYTES / 3) * 4
            || !/^[A-Za-z0-9+/]+={0,2}$/.test(input.data) || !Number.isSafeInteger(input.offset) || input.offset < 0 || input.offset >= row.size)
            this.fail("Parte de arquivo inválida.");
        const bytes = Buffer.from(input.data, "base64");
        if (bytes.toString("base64") !== input.data || !bytes.length || bytes.length > REQUEST_CHUNK_BYTES
            || input.offset + bytes.length > row.size || (input.offset + bytes.length < row.size && bytes.length % (256 * 1024) !== 0))
            this.fail("Tamanho da parte de arquivo inválido.");
        if (row.uploadComplete || !row.uploadSession || input.offset < row.uploadedBytes) return this.requestUploadStatus(row);
        if (input.offset !== row.uploadedBytes) return this.applyRequestUploadState(row, await this.options.files.resumeUpload(row));
        if (input.offset === 0) this.decodeUpload({ name: row.name, mime: row.mime, url: "data:" + row.mime + ";base64," + input.data });
        return this.applyRequestUploadState(row, await this.options.files.uploadChunk(row, bytes, input.offset));
    }
    async requestFiles(files, recordId, submissionId, requestKey, expiresAt) {
        if (!Array.isArray(files) || files.length > REQUEST_MAX_FILES || new Set(files.map(file => file.id)).size !== files.length)
            this.fail("Use até 10 arquivos por pedido, sem duplicar anexos.");
        // Compatibilidade com formulários antigos que ainda enviam anexos pequenos no próprio pedido.
        if (!files.length || files.some(file => typeof file.url === "string" && file.url.startsWith("data:")))
            return this.uploadAttachments(files, recordId);
        const rows = files.map(file => this.rows("attachments").find(row => row.id === file.id));
        if (rows.some(file => !file || !file.pendingRequest || file.deletedAt || file.deletingAt || (file.uploadSession && !file.uploadComplete) || file.expiresAt <= Date.now()
            || file.uploadGroup !== submissionId || file.ownerKey !== this.sha(requestKey)))
            this.fail("Anexo inválido ou expirado. Selecione os arquivos novamente.");
        if (rows.reduce((sum, file) => sum + file.size, 0) > REQUEST_MAX_BYTES)
            this.fail("Os anexos devem somar no máximo 20 MB por pedido.");
        return rows.map(file => {
            const row = { ...this.attachmentInfo(file), recordId, uploadedAt: file.uploadedAt, expiresAt };
            this.put("attachments", row);
            return row;
        });
    }
    async fileGet(id, member, stream = false) {
        this.text(id, 150);
        const meta = this.rows("attachments").find(a => a.id === id);
        const request = meta && this.rows("requests").find(r => r.id === meta.recordId);
        const check = meta && this.rows("checks").find(c => c.id === meta.recordId);
        if (!meta || (!request && !(check && (member.role === "Administrador" || check.authorId === member.id || check.date === this.nowDate()))))
            this.fail("Arquivo não autorizado.", 403);
        if (meta.deletedAt || meta.deletingAt || (request && requestAttachmentReason(request))) this.fail("Este anexo foi excluído ou teve seu prazo de acesso encerrado.", 410);
        return stream ? this.options.files.stream(id, this.need("ATTACHMENTS_FOLDER_ID")) : this.options.files.download(id, this.need("ATTACHMENTS_FOLDER_ID"));
    }
    nowDate() { return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
    isSunday(date) {
        return (validDate(date) &&
            new Date(date + "T12:00:00-03:00").getDay() === 0);
    }
    fail(message, code) {
        throw Object.assign(new Error(message), { code: code || 400 });
    }
    admin(member) {
        if (member.role !== "Administrador")
            this.fail("Somente o administrador pode realizar esta operação.", 403);
    }
    safeEqual(a, b) {
        if (typeof a !== "string" || typeof b !== "string")
            return false;
        const x = this.sha(a), y = this.sha(b);
        let diff = 0;
        for (let i = 0; i < x.length; i++)
            diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
        return diff === 0;
    }
    memberFor(session) {
        if (typeof session !== "string" || session.length > 200)
            this.fail("Entre na plataforma para continuar.", 401);
        const sessionId = this.sha(session);
        const record = this.rows("sessions").find((s) => s.id === sessionId && s.expires > Date.now());
        if (!record)
            this.fail("Entre na plataforma para continuar.", 401);
        const member = this.rows("members").find((m) => m.id === record.memberId && m.active);
        if (!member)
            this.fail("Acesso não autorizado.", 403);
        const credential = this.rows("credentials").find((c) => c.id === member.id);
        if (!credential || record.authRevision !== credential.revision)
            this.fail("Entre novamente para continuar.", 401);
        return member;
    }
    log(member, action, recordId) {
        this.put("audit", {
            id: this.uuid(),
            date: new Date().toISOString(),
            actor: member.name,
            action,
            recordId,
        });
    }
    visibleMember(member) {
        return { id: member.id, name: member.name, email: member.email, username: member.username || "",
            role: member.role, active: member.active, avatar: member.avatar || "", hasPassword: this.rows("credentials").some((c) => c.id === member.id) };
    }
    canReadNotice(member, notice) {
        return member.role === "Administrador" || (notice.audience !== "Administrador"
            && (!Array.isArray(notice.recipientIds) || notice.recipientIds.includes(member.id)));
    }
    bootstrapData(member) {
        const data = /** @type {Record<string, any>} */ ({});
        [
            "members",
            "classes",
            "requests",
            "schedules",
            "availability",
            "checks",
            "inventory",
            "purchases",
            "notices",
            "pch",
            "audit",
            "settings",
        ].forEach((key) => {
            data[key] = this.rows(key);
        });
        data.members = data.members.map(m => this.visibleMember(m));
        data.vault = this.rows("vault").map(entry => ({ id: entry.id, name: entry.name, hasPassword: !!entry.secretCiphertext }));
        if (member.role !== "Administrador") {
            data.audit = [];
            data.checks = data.checks.filter((c) => c.date === this.nowDate() || c.authorId === member.id);
        }
        Object.assign(data, this.requestUpdates(member));
        data.audit = [...data.audit].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))).slice(0, 200);
        data.files = [];
        return { member: this.visibleMember(member), data };
    }
    async bootstrap(member) {
        const result = { ...this.bootstrapData(member), calendarWarning: "" };
        const data = result.data;
        try { data.events = await this.calendarEvents(); }
        catch { data.events = []; result.calendarWarning = "Não foi possível carregar o calendário. Tente atualizar a conexão em instantes."; }
        return result;
    }
    requestUpdates(member) {
        return {
            requests: [...this.rows("requests")].reverse().sort((a, b) => String(b.createdAt || b.date || "").localeCompare(String(a.createdAt || a.date || ""))),
            notices: this.rows("notices").filter(n => this.canReadNotice(member, n)).map(n => ({
                ...n, read: (n.readBy || []).includes(member.id),
            })).reverse().sort((a, b) => String(b.createdAt || b.date || "").localeCompare(String(a.createdAt || a.date || ""))),
        };
    }
    requestPriority(value) {
        const priority = value == null || value === "" ? "Normal" : value;
        if (!["Normal", "Alta", "Urgente"].includes(priority))
            this.fail("Prioridade inválida.");
        return priority;
    }
    async createRequest(record, member) {
        if (record.website)
            this.fail("Envio recusado.");
        if (record.printAcknowledged !== true)
            this.fail("Confirme a ciência do aviso sobre impressão antes de enviar.");
        if (record.submissionId && !/^[a-f0-9-]{36}$/i.test(record.submissionId)) this.fail("Envio inválido.");
        const submissionKey = record.submissionId ? this.sha(record.requestKey + ":" + record.submissionId) : "";
        const existing = submissionKey && this.rows("requests").find(row => row.submissionKey === submissionKey);
        if (existing) return { ok: true, protocol: existing.id };
        const classes = this.rows("classes");
        const row = {
            id: "REQ-" + this.uuid().slice(0, 8).toUpperCase(),
            teacher: this.text(record.teacher, 120),
            title: this.text(record.title, 180),
            classId: this.text(record.classId, 100),
            copies: Number(record.copies),
            color: this.text(record.color, 50),
            paper: this.text(record.paper, 100),
            printAcknowledged: true,
            printNotice: PRINT_NOTICE,
            printAcknowledgedAt: new Date().toISOString(),
            date: this.text(record.date, 10),
            notes: this.text(record.notes || "", 3000),
            status: "Pendente",
            priority: this.requestPriority(record.priority),
            createdAt: new Date().toISOString(),
            ...(submissionKey ? { submissionKey } : {}),
        };
        if (!row.teacher ||
            !row.title ||
            !classes.some((c) => c.active && c.id === row.classId) ||
            !Number.isInteger(row.copies) ||
            row.copies < 1 ||
            row.copies > 5000 ||
            !validDate(row.date) ||
            row.date < this.nowDate() ||
            !PRINT_COLORS.includes(row.color) ||
            !PRINT_PAPERS.includes(row.paper))
            this.fail("Confira os dados da solicitação.");
        row.attachmentsExpireAt = requestAttachmentExpiry(row.createdAt);
        const files = await this.requestFiles(record.files || [], row.id, record.submissionId, record.requestKey, row.attachmentsExpireAt);
        row.files = files;
        this.put("requests", row);
        this.notifyRequest(row);
        return { ok: true, protocol: row.id };
    }
    notifyRequest(request) {
        const active = this.rows("members").filter(member => member.active);
        const scheduled = new Set(this.rows("schedules").filter(schedule => schedule.date === request.date && schedule.status === "Publicada")
            .flatMap(schedule => schedule.members || []));
        const recipients = active.filter(member => member.role === "Administrador" || scheduled.has(member.id));
        const settings = this.rows("settings")[0] || {};
        const emails = [settings.adminEmail, ...recipients.map(member => member.email)].filter(email => typeof email === "string")
            .map(email => email.trim().toLowerCase()).filter(email => /^[^\s<>@,]+@[^\s<>@,]+\.[^\s<>@,]+$/.test(email));
        const date = request.date.split("-").reverse().join("/");
        const className = this.rows("classes").find(row => row.id === request.classId)?.name || request.classId;
        const body = ["Data necessária: " + date, "Professor: " + request.teacher, "Classe: " + className,
            "Pedido: " + request.title, "Quantidade: " + request.copies, "Impressão: " + request.color,
            "Papel: " + request.paper, "Prioridade: " + request.priority, "Protocolo: " + request.id,
            "Anexos: " + (request.files || []).length + ". Consulte os arquivos na Central T.I.",
            ...(request.notes ? ["Observações: " + request.notes] : [])].join("\n");
        this.notify("Nova solicitação para " + date + " · " + request.id, body, request.date, "Solicitação", "Escala", null, true,
            "request-" + request.id, { emails, recipientIds: recipients.map(member => member.id), requestId: request.id });
    }
    publishSchedules(input, member) {
        this.admin(member);
        const month = this.text(input.month, 7);
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) this.fail("Mês da escala inválido.");
        const dates = sundays(month), schedules = input.schedules;
        if (!Array.isArray(schedules) || schedules.length !== dates.length ||
            new Set(schedules.map(s => s?.date)).size !== dates.length ||
            schedules.some(s => !s || !dates.includes(s.date)))
            this.fail("Envie a escala completa com todos os domingos do mês.");
        const available = this.rows("availability"), people = this.rows("members");
        // Validate every Sunday before changing any row or queuing an email.
        const rows = dates.map(date => {
            const entry = schedules.find(s => s.date === date);
            if (!Array.isArray(entry.members) || !entry.members.length || entry.members.length > people.length ||
                entry.members.some(id => typeof id !== "string")) this.fail("Defina uma equipe para cada domingo.");
            const members = Array.from(new Set(entry.members));
            if (members.some(id => !people.some(m => m.id === id && m.active) ||
                !available.some(a => a.memberId === id && a.date === date && a.available)))
                this.fail("A escala deve conter apenas integrantes disponíveis.");
            return { id: "s-" + date, date, members, status: "Publicada" };
        });
        const unchanged = rows.every(row => {
            const old = this.rows("schedules").find(s => s.date === row.date);
            return old?.status === "Publicada" && old.members.length === row.members.length &&
                row.members.every(id => old.members.includes(id));
        });
        if (unchanged) return { ok: true, unchanged: true };
        rows.forEach(row => this.put("schedules", row));
        const [year, number] = month.split("-");
        const body = rows.map(row => row.date.slice(8) + "/" + number + ": " +
            row.members.map(id => people.find(m => m.id === id).name).join(", ")).join("\n");
        this.notify("Escala publicada · " + number + "/" + year, body, this.nowDate(), "Comunicado", "Todos", null, true);
        this.log(member, "Publicação da escala completa", month);
        return { ok: true };
    }
    async upsert(key, input, member) {
        if (!input || typeof input.id !== "string" || input.id.length > 150)
            this.fail("Registro inválido.");
        const id = input.id, old = Object.hasOwnProperty.call(TABLES, key)
            ? this.rows(key).find((x) => x.id === id)
            : null;
        let row;
        let credentialToSave = null;
        let revokeSessions = false;
        if (["members", "classes", "inventory", "schedules", "settings", "vault"].includes(key))
            this.admin(member);
        if (key === "members") {
            row = {
                id,
                name: this.text(input.name, 120),
                email: this.text(input.email ?? "", 180).toLowerCase(),
                username: this.normalizedUsername(input.username || (old && old.username)),
                role: this.text(input.role, 30),
                active: !!input.active,
                avatar: old?.avatar || "",
            };
            if (!row.name ||
                (row.email && !/^\S+@\S+\.\S+$/.test(row.email)) ||
                !["Administrador", "Integrante", "Coordenação"].includes(row.role))
                this.fail("Confira o cadastro do integrante.");
            if (row.email && this.rows(key).some((m) => m.id !== id && m.email === row.email))
                this.fail("E-mail já cadastrado.");
            if (this.rows(key).some((m) => m.id !== id && m.username === row.username))
                this.fail("Usuário já cadastrado.");
            if (old &&
                old.role === "Administrador" &&
                old.active &&
                (!row.active || row.role !== "Administrador") &&
                this.rows(key).filter((m) => m.role === "Administrador" && m.active).length ===
                    1)
                this.fail("Mantenha pelo menos um administrador ativo.");
            const existingCredential = this.rows("credentials").find((c) => c.id === id);
            if (input.passwordCiphertext) {
                if (!this.validPasswordCiphertext(input.passwordCiphertext))
                    this.fail("Credencial inválida.");
                credentialToSave = { id, passwordCiphertext: input.passwordCiphertext, revision: this.uuid() };
            }
            else if (!existingCredential && !old)
                this.fail("Defina uma senha para o novo integrante.");
            revokeSessions = !!credentialToSave || !!(old && (old.username !== row.username || old.role !== row.role || old.active !== row.active));
        }
        else if (key === "vault") {
            const name = this.text(input.name, 120);
            const secretCiphertext = input.secretCiphertext || old?.secretCiphertext;
            if (!name) this.fail("Informe o nome da credencial.");
            if (typeof secretCiphertext !== "string" || secretCiphertext.length > 3000 || !/^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{22}$/.test(secretCiphertext)) this.fail("Informe a senha da credencial.");
            row = { id, name, secretCiphertext };
        }
        else if (key === "classes") {
            row = { id, name: this.text(input.name, 120), active: !!input.active };
            if (!row.name)
                this.fail("Informe o nome da classe.");
        }
        else if (key === "inventory") {
            row = {
                id,
                name: this.text(input.name, 160),
                sku: this.text(input.sku, 50),
                quantity: Number(input.quantity),
                working: this.text(input.working, 30),
            };
            if (!row.name ||
                !row.sku ||
                !Number.isInteger(row.quantity) ||
                row.quantity < 0 ||
                !["Funcionando", "Não funciona", "Não se aplica"].includes(row.working))
                this.fail("Confira o item do inventário.");
            if (this.rows(key).some((x) => x.id !== id && x.sku === row.sku))
                this.fail("SKU já cadastrado.");
        }
        else if (key === "settings") {
            if (id !== "main")
                this.fail("Configuração inválida.");
            row = {
                id,
                name: this.text(input.name, 100),
                adminEmail: this.text(input.adminEmail, 180),
                setupComplete: this.rows("settings").some(r => r.setupComplete),
            };
            if (row.adminEmail && !/^\S+@\S+\.\S+$/.test(row.adminEmail))
                this.fail("E-mail do administrador inválido.");
        }
        else if (key === "availability") {
            const memberId = this.text(input.memberId, 150), date = this.text(input.date, 10);
            if (member.role !== "Administrador" && memberId !== member.id)
                this.fail("Você só pode alterar sua disponibilidade.", 403);
            if (!this.rows("members").some((m) => m.id === memberId && m.active) ||
                !this.isSunday(date))
                this.fail("Disponibilidade inválida.");
            row = {
                id: memberId + "-" + date,
                memberId,
                date,
                available: !!input.available,
            };
        }
        else if (key === "pch") {
            if (member.role !== "Administrador" && input.memberId !== member.id)
                this.fail("Você só pode alterar sua PCH.", 403);
            const day = Number(input.day), time = this.text(input.time, 5);
            if (!Number.isInteger(day) ||
                day < 0 ||
                day > 6 ||
                !/^\d{2}:(00|30)$/.test(time) ||
                time < "07:00" ||
                time > "22:00")
                this.fail("Horário inválido.");
            row = {
                id: input.memberId + "-" + day + "-" + time,
                memberId: input.memberId,
                day,
                time,
                unavailable: !!input.unavailable,
                updatedAt: new Date().toISOString(),
            };
        }
        else if (key === "schedules") {
            this.fail("Edite o rascunho e publique a escala completa do mês.");
        }
        else if (key === "checks")
            return await this.saveCheck(input, member);
        else if (key === "requests") {
            if (!old)
                return await this.createRequest(input, member);
            const status = this.text(input.status ?? old.status, 30);
            if (!["Pendente", "Em preparação", "Concluída", "Cancelada"].includes(status))
                this.fail("Status inválido.");
            const priority = this.requestPriority(input.priority ?? old.priority);
            row = { ...old, status, priority,
                ...(status === "Cancelada" && !old.attachmentsCancelledAt ? { attachmentsCancelledAt: new Date().toISOString() } : {}) };
        }
        else if (key === "purchases") {
            if (old && member.role !== "Administrador" && old.authorId !== member.id)
                this.fail("Este pedido pertence a outro integrante.", 403);
            if (old &&
                member.role !== "Administrador" &&
                old.status !== "Aguardando aprovação")
                this.fail("O pedido já está em aprovação.");
            row = {
                id,
                name: this.text(input.name, 160),
                quantity: Number(input.quantity),
                justification: this.text(input.justification, 3000),
                authorId: old ? old.authorId : member.id,
                date: old ? old.date : this.nowDate(),
                status: member.role === "Administrador" && old
                    ? this.text(input.status, 40)
                    : "Aguardando aprovação",
            };
            if (!row.name ||
                !row.justification ||
                !Number.isInteger(row.quantity) ||
                row.quantity < 1 ||
                ![
                    "Aguardando aprovação",
                    "Aprovado",
                    "Reprovado",
                    "Em compra",
                    "Recebido",
                ].includes(row.status))
                this.fail("Confira os dados do pedido de compra.");
        }
        else if (key === "notices") {
            if (old) {
                if (!this.canReadNotice(member, old))
                    this.fail("Não autorizado.", 403);
                row = {
                    ...old,
                    readBy: Array.from(new Set([...(old.readBy || []), member.id])),
                };
            }
            else {
                this.admin(member);
                this.notify(this.text(input.title, 180), this.text(input.body, 4000), this.nowDate(), "Comunicado", input.audience === "Administrador" ? "Administrador" : "Todos", null, !!input.sendEmail, id);
                this.log(member, "Criação de comunicado", id);
                return { ok: true };
            }
        }
        else if (key === "files")
            this.fail("Biblioteca de Materiais desativada.", 403);
        else
            this.fail("Operação não autorizada.", 403);
        this.put(key, row);
        if (credentialToSave)
            this.put("credentials", credentialToSave);
        if (key === "members" && revokeSessions)
            this.rows("sessions").filter((s) => s.memberId === id).forEach((s) => this.removeRow("sessions", s.id));
        this.log(member, "Atualização: " + TABLES[key], row.id);
        return { ok: true, reauthenticate: key === "members" && revokeSessions && member.id === id,
            ...(key === "requests" && row.attachmentsCancelledAt ? { attachmentsCleanup: true, requestId: row.id } : {}) };
    }
    async saveCheck(input, member) {
        const date = this.text(input.date, 10), id = "check-" + date, old = this.rows("checks").find((c) => c.id === id), schedule = this.rows("schedules").find((s) => s.date === date && s.status === "Publicada");
        if (!this.isSunday(date))
            this.fail("O Check deve corresponder a um domingo.");
        if (member.role !== "Administrador" &&
            (date !== this.nowDate() || !schedule || !schedule.members.includes(member.id)))
            this.fail("Preencha o Check no domingo da sua escala.", 403);
        if (old && member.role !== "Administrador")
            this.fail("O Check deste domingo já foi realizado.", 409);
        const present = Array.from(new Set(input.present || []));
        if (present.some((id) => !this.rows("members").some((m) => m.id === id)))
            this.fail("Integrante inválido.");
        const speaker = this.text(input.speaker, 50);
        if (!["Verifiquei se estão carregadas", "N/A"].includes(speaker))
            this.fail("Confirme a verificação das caixas.");
        const eq = {}, internet = {};
        EQUIPMENT.forEach((name) => {
            const answer = input.equipment && input.equipment[name];
            if (!["Funcionando", "Defeito", "N/A"].includes(answer))
                this.fail("Responda à verificação de " + name);
            eq[name] = answer;
        });
        INTERNET.forEach((name) => {
            const answer = input.internet && input.internet[name];
            if (!["Com acesso", "Sem acesso", "N/A"].includes(answer))
                this.fail("Responda à conectividade de " + name);
            internet[name] = answer;
        });
        const defects = this.text(input.defects || "", 3000), unexpected = !!input.unexpected, unexpectedDescription = this.text(input.unexpectedDescription || "", 3000);
        if (Object.values(eq).includes("Defeito") && !defects)
            this.fail("Descreva o defeito.");
        if (unexpected && !unexpectedDescription)
            this.fail("Descreva o comportamento inesperado.");
        const issues = [
            ...EQUIPMENT.filter((x) => eq[x] === "Defeito").map((x) => x + ": " + defects),
            ...INTERNET.filter((x) => internet[x] === "Sem acesso").map((x) => x + ": sem acesso à internet."),
            ...(unexpected ? [unexpectedDescription] : []),
        ];
        const files = await this.uploadAttachments(input.files || [], id);
        const row = {
            id,
            date,
            present,
            speaker,
            equipment: eq,
            internet,
            defects,
            unexpected,
            unexpectedDescription,
            notes: this.text(input.notes || "", 4000),
            files,
            authorId: old ? old.authorId : member.id,
            updatedBy: member.id,
            submittedAt: old ? old.submittedAt : new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            issues,
        };
        if (old)
            this.log(member, "Correção de Check · versão anterior: " + JSON.stringify(old), id);
        this.put("checks", row);
        this.log(member, old ? "Correção de Check" : "Envio de Check", id);
        if (issues.length &&
            (!old || JSON.stringify(old.issues) !== JSON.stringify(issues)))
            this.notify("Problema identificado no Check do T.I.", "Data: " +
                date +
                "\nPreenchido por: " +
                member.name +
                "\n\n" +
                issues.join("\n") +
                "\n\nEvidências: consulte o Check na Central T.I. (" +
                files.length +
                " arquivos).", date, "Ocorrência", "Administrador", id, true);
        return { ok: true };
    }
    notify(title, body, date, type, audience, checkId, sendEmail, noticeId, delivery) {
        const id = noticeId || this.uuid(), settings = this.rows("settings")[0] || {};
        const emails = sendEmail ? audience === "Administrador"
            ? [settings.adminEmail || this.rows("members").find(m => m.active && m.role === "Administrador" && m.email)?.email].filter(Boolean)
            : this.rows("members").filter(m => m.active && m.email).map(m => m.email) : [];
        const group = this.props().getProperty("TEAM_GROUP_EMAIL");
        const recipients = delivery ? Array.from(new Set(delivery.emails))
            : audience === "Todos" && group ? [group] : Array.from(new Set(emails));
        const notice = {
            id,
            title,
            body,
            date,
            type,
            audience,
            checkId,
            ...(delivery ? { recipientIds: delivery.recipientIds, requestId: delivery.requestId } : {}),
            readBy: [],
            createdAt: new Date().toISOString(),
            emailStatus: sendEmail ? recipients.length ? "Na fila" : "Sem destinatários de e-mail" : "Aviso interno",
        };
        this.put("notices", notice);
        if (sendEmail && recipients.length) {
            this.put("outbox", {
                id: this.uuid(),
                noticeId: id,
                to: recipients,
                subject: title,
                body: body +
                    "\n\nAcesse a Central T.I.: " +
                    (this.props().getProperty("APP_URL") || ""),
                status: "Pendente",
                attempts: 0,
                nextAttempt: Date.now(),
            });
        }
    }
    decodeUpload(input) {
        if (!MIME.includes(input.mime))
            this.fail("Formato de arquivo não permitido.");
        if (typeof input.url !== "string" ||
            !input.url.startsWith("data:" + input.mime + ";base64,"))
            this.fail("Arquivo inválido.");
        const bytes = Buffer.from(input.url.split(",")[1], "base64");
        if (bytes.length > 3 * 1024 * 1024)
            this.fail("O arquivo deve ter até 3 MB.");
        const name = this.text(input.name, 180).replace(/[\\/\u0000-\u001f]/g, "_");
        if (!name)
            this.fail("Informe o nome do arquivo.");
        // Validate MIME against magic bytes; never trust only browser-provided metadata.
        const head = Array.from(bytes.slice(0, 12)), sig = head.map((x) => x.toString(16).padStart(2, "0")).join("");
        if (input.mime === "application/pdf" && !sig.startsWith("25504446"))
            this.fail("O arquivo não é um PDF válido.");
        if (input.mime === "image/png" && !sig.startsWith("89504e470d0a1a0a"))
            this.fail("O arquivo não é um PNG válido.");
        if (input.mime === "image/jpeg" && !sig.startsWith("ffd8ff"))
            this.fail("O arquivo não é um JPEG válido.");
        if (input.mime === "image/webp" &&
            (!sig.startsWith("52494646") || sig.slice(16, 24) !== "57454250"))
            this.fail("O arquivo não é um WebP válido.");
        if (input.mime.indexOf("wordprocessingml") >= 0 &&
            !sig.startsWith("504b0304"))
            this.fail("O arquivo não é um DOCX válido.");
        return {
            bytes, name, mime: input.mime,
            size: bytes.length,
        };
    }
    deleteRecord(key, id, member) { this.admin(member); if (key === "files")
        this.fail("Biblioteca de Materiais desativada.", 403); this.fail("Este registro não pode ser excluído. Inative os cadastros em vez de apagar o histórico.", 403); }
}
