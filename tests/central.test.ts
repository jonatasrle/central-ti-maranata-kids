import { CentralService } from "../lib/server/central-service.js";
import { SheetSnapshot } from "../lib/server/sheets-store.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { encryptPassword, decryptPassword, passwordsMatch, passwordKey } from "../lib/passwords.ts";
import { sundays, suggestions, initialState, equipment, connections, } from "../lib/central.ts";
test("novembro de 2026 tem os cinco domingos esperados", () => assert.deepEqual(sundays("2026-11"), [
    "2026-11-01",
    "2026-11-08",
    "2026-11-15",
    "2026-11-22",
    "2026-11-29",
]));
test("sugestões nunca escalam pessoas indisponíveis ou inativas", () => {
    const members = [
        { id: "a", active: true },
        { id: "b", active: false },
        { id: "c", active: true },
    ];
    const availability = [
        { id: "1", memberId: "a", date: "2026-11-01", available: true },
        { id: "2", memberId: "b", date: "2026-11-01", available: true },
    ];
    const result = suggestions("2026-11", members, availability, []);
    assert.deepEqual(result[0].members, ["a"]);
    assert.ok(result.every((r) => r.members.every((id) => id === "a")));
    assert.ok(result[0].warning);
    assert.equal(result[1].members.length, 0);
});
test("sugestões distribuem as participações e podem ser substituídas", () => {
    const d = initialState();
    const a = suggestions("2026-11", d.members, d.members.flatMap((m) => sundays("2026-11").map((date) => ({
        id: m.id + date,
        memberId: m.id,
        date,
        available: true,
    }))), [], 0);
    const b = suggestions("2026-11", d.members, d.members.flatMap((m) => sundays("2026-11").map((date) => ({
        id: m.id + date,
        memberId: m.id,
        date,
        available: true,
    }))), [], 1);
    assert.notDeepEqual(a.map((s) => s.members), b.map((s) => s.members));
    const counts: Record<string, number> = {};
    a.forEach((s) => s.members.forEach((id) => (counts[id] = (counts[id] || 0) + 1)));
    assert.equal(Object.keys(counts).length, 10);
});
function backend() {
    const tables: any = {
        members: [
            {
                id: "a",
                name: "A",
                username: "admin",
                email: "a@example.com",
                active: true,
                role: "Administrador",
            },
            {
                id: "b",
                name: "B",
                username: "membro",
                email: "b@example.com",
                active: true,
                role: "Integrante",
            },
        ],
        checks: [],
        audit: [],
        availability: [],
        schedules: [],
        pch: [],
        inventory: [],
        settings: [],
        classes: [],
        requests: [],
        purchases: [],
        notices: [],
        credentials: [
            { id: "a", passwordCiphertext: encryptPassword("SenhaAdmin123", Buffer.alloc(32, 7)), revision: "rev-a" },
            { id: "b", passwordCiphertext: encryptPassword("SenhaMembro123", Buffer.alloc(32, 7)), revision: "rev-b" },
        ],
        sessions: [],
        loginAttempts: [],
    };
    const context: any = new CentralService(new SheetSnapshot(tables), { passwordKey: Buffer.alloc(32, 7) });
    const notices: any[] = [];
    context.rows = (k: string) => tables[k] || [];
    context.put = (k: string, row: any) => {
        tables[k] ??= [];
        const i = tables[k].findIndex((r: any) => r.id === row.id);
        if (i >= 0)
            tables[k][i] = row;
        else
            tables[k].push(row);
        return row;
    };
    context.log = () => { };
    context.uploadAttachments = () => [];
    context.notify = (...args: any[]) => notices.push(args);
    context.nowDate = () => "2026-11-01";
    let nextId = 0;
    context.uuid = () => "generated-" + (++nextId);
    context.sha = (value: string) => createHash("sha256").update(value).digest("hex");
    context.removeRow = (key: string, id: string) => { tables[key] = (tables[key] || []).filter((row: any) => row.id !== id); };
    return { context, tables, notices };
}
function validCheck() {
    return {
        id: "check-2026-11-01",
        date: "2026-11-01",
        present: ["b"],
        speaker: "Verifiquei se estão carregadas",
        equipment: Object.fromEntries(equipment.map((e) => [e, "Funcionando"])),
        internet: Object.fromEntries(connections.map((c) => [c, "Com acesso"])),
        notes: "",
        files: [],
        defects: "",
        unexpected: false,
        unexpectedDescription: "",
    };
}
test("um integrante só pode alterar a própria PCH", async () => {
    const { context, tables } = backend();
    await assert.rejects(async () => (await context.upsert("pch", { id: "x", memberId: "a", day: 0, time: "09:00", unavailable: true }, tables.members[1])), /sua PCH/);
});
test("alterar permissões exige administrador no servidor", async () => {
    const { context, tables } = backend();
    await assert.rejects(async () => (await context.upsert("members", { id: "b", role: "Administrador" }, tables.members[1])), /Somente o administrador/);
});
test("não permite remover o último administrador ativo", async () => {
    const { context, tables } = backend();
    await assert.rejects(async () => (await context.upsert("members", { ...tables.members[0], role: "Integrante" }, tables.members[0])), /pelo menos um administrador/);
});
test("Check exige escala, domingo atual e respostas completas", async () => {
    const { context, tables } = backend();
    await assert.rejects(async () => (await context.saveCheck(validCheck(), tables.members[1])), /sua escala/);
    tables.schedules.push({
        id: "s",
        date: "2026-11-01",
        members: ["b"],
        status: "Publicada",
    });
    await assert.rejects(async () => (await context.saveCheck({ ...validCheck(), internet: {} }, tables.members[1])), /conectividade/);
});
test("envio duplicado não cria outro Check nem outro alerta", async () => {
    const { context, tables, notices } = backend();
    tables.schedules.push({
        id: "s",
        date: "2026-11-01",
        members: ["b"],
        status: "Publicada",
    });
    (await context.saveCheck(validCheck(), tables.members[1]));
    await assert.rejects(async () => (await context.saveCheck(validCheck(), tables.members[1])), /já foi realizado/);
    assert.equal(tables.checks.length, 1);
    assert.equal(notices.length, 0);
});
test("múltiplos problemas geram um único alerta consolidado", async () => {
    const { context, tables, notices } = backend();
    tables.schedules.push({
        id: "s",
        date: "2026-11-01",
        members: ["b"],
        status: "Publicada",
    });
    const check = validCheck();
    check.equipment[equipment[0]] = "Defeito";
    check.defects = "Não liga";
    check.internet[connections[0]] = "Sem acesso";
    (await context.saveCheck(check, tables.members[1]));
    assert.equal(notices.length, 1);
    assert.equal(tables.checks[0].issues.length, 2);
    assert.match(notices[0][1], /Não liga/);
    assert.match(notices[0][1], /sem acesso/);
    assert.equal(notices[0][4], "Administrador");
});
test("publicação rejeita membros sem disponibilidade", async () => {
    const { context, tables } = backend();
    await assert.rejects(async () => (context.publishSchedules({ month: "2026-11", schedules: sundays("2026-11").map(date => ({date, members: ["b"]})) }, tables.members[0])), /disponíveis/);
});
test("solicitação salva a prioridade escolhida e usa Normal quando omitida", async () => {
    for (const priority of [undefined, "Normal", "Alta", "Urgente"]) {
        const { context, tables } = backend();
        tables.classes.push({ id: "classe", active: true });
        (await context.createRequest({
            teacher: "Professor", title: "Atividade", classId: "classe", copies: 1,
            color: "Preto e branco", paper: "A4 comum", date: "2026-11-01", priority, printAcknowledged: true,
        }, tables.members[0]));
        assert.equal(tables.requests[0].priority, priority ?? "Normal");
    }
});
test("alterar o status preserva Urgente e permite mudar para Alta", async () => {
    const { context, tables } = backend();
    tables.requests.push({ id: "req", priority: "Urgente", status: "Pendente" });
    (await context.upsert("requests", { id: "req", status: "Em preparação" }, tables.members[0]));
    assert.equal(tables.requests[0].priority, "Urgente");
    (await context.upsert("requests", { id: "req", status: "Em preparação", priority: "Alta" }, tables.members[0]));
    assert.equal(tables.requests[0].priority, "Alta");
});
test("o backend recusa prioridades fora das três opções", async () => {
    const { context, tables } = backend();
    await assert.rejects(async () => (await context.createRequest({ teacher: "Professor", title: "Atividade", classId: "classe", copies: 1, color: "Preto e branco", paper: "A4 comum", date: "2026-11-01", priority: "Outra", printAcknowledged: true }, tables.members[0])), /Prioridade inválida/);
    tables.requests.push({ id: "req", priority: "Normal", status: "Pendente" });
    await assert.rejects(async () => (await context.upsert("requests", { id: "req", status: "Pendente", priority: "Outra" }, tables.members[0])), /Prioridade inválida/);
    assert.equal(tables.requests[0].priority, "Normal");
});
test("Biblioteca pausada não consulta o Drive durante o login", async () => {
    const { context, tables } = backend();
    context.listMaterials = () => { throw new Error("Não deve consultar a Biblioteca"); };
    context.calendarEvents = () => [];
    const result = (await context.bootstrap(tables.members[0]));
    assert.equal(result.data.files.length, 0);
});
test("Biblioteca pausada recusa alterações e exclusões", async () => {
    const { context, tables } = backend();
    await assert.rejects(async () => (await context.upsert("files", { id: "arquivo", parent: "root" }, tables.members[0])), /Biblioteca de Materiais desativada/);
    assert.throws(() => context.deleteRecord("files", "arquivo", tables.members[0]), /Biblioteca de Materiais desativada/);
});
test("anexos exigem vínculo operacional e permissão antes da chamada ao Drive", async () => {
    const { context, tables } = backend();
    tables.attachments = [{ id: "anexo", recordId: "pedido" }];
    tables.requests = [{ id: "pedido" }];
    context.need = () => "anexos";
    let calls = 0;
    context.options.files = { download: async (id: string, root: string) => { calls++; assert.equal(root, "anexos"); return { name: "evidencia.png", bytes: Buffer.from([1, 2, 3]) }; } };
    assert.equal((await (await context.fileGet("anexo", tables.members[1]))).bytes.length, 3);
    await assert.rejects(async () => (await context.fileGet("fora", tables.members[1])), /Arquivo não autorizado/);
    assert.equal(calls, 1);
});
test("senhas são reversíveis e recebem IVs distintos, sem guardar o original", () => {
    const key = Buffer.alloc(32, 7), original = "  Minha senha com ç e 😃  ";
    const first = encryptPassword(original, key), second = encryptPassword(original, key);
    assert.notEqual(first, second);
    assert.ok(!first.includes(original));
    assert.equal(decryptPassword(first, key), original);
    assert.ok(passwordsMatch(original, decryptPassword(second, key)));
    assert.ok(!passwordsMatch(original.trim(), decryptPassword(second, key)));
});
test("credenciais alteradas ou chave incorreta não são aceitas", () => {
    const key = Buffer.alloc(32, 7), encrypted = encryptPassword("SenhaTeste123", key);
    assert.throws(() => decryptPassword(encrypted, Buffer.alloc(32, 8)));
    const pieces = encrypted.split(".");
    pieces[3] = (pieces[3][0] === "A" ? "B" : "A") + pieces[3].slice(1);
    assert.throws(() => decryptPassword(pieces.join("."), key));
    assert.throws(() => passwordKey("chave-curta"));
    assert.throws(() => encryptPassword("123", key));
});
test("login próprio confere a senha e emite somente uma sessão opaca", () => {
    const { context, tables } = backend();
    const result = context.login({ username: "ADMIN", password: "SenhaAdmin123", requestKey: "ip" });
    assert.equal(context.memberFor(result.token).id, "a");
    assert.equal(tables.sessions.length, 1);
    assert.ok(!JSON.stringify(tables.sessions).includes(result.token));
    assert.ok(!JSON.stringify(tables.sessions).includes("SenhaAdmin123"));
});
test("senha errada, usuário desconhecido e conta inativa não geram sessão", () => {
    const { context, tables } = backend();
    assert.throws(() => context.login({ username: "admin", password: "errada", requestKey: "ip" }), /Usuário ou senha inválidos/);
    assert.throws(() => context.login({ username: "inexistente", password: "qualquer", requestKey: "ip" }), /Usuário ou senha inválidos/);
    tables.members[0].active = false;
    assert.throws(() => context.login({ username: "admin", password: "SenhaAdmin123", requestKey: "ip" }), /Usuário ou senha inválidos/);
    assert.equal(tables.sessions.length, 0);
});
test("limite de tentativas persiste na planilha e sessões expiradas são recusadas", () => {
    const { context, tables } = backend();
    for (let i = 0; i < 10; i++)
        assert.throws(() => context.login({ username: "admin", password: "errada", requestKey: "ip" }), /Usuário ou senha inválidos/);
    assert.throws(() => context.login({ username: "admin", password: "SenhaAdmin123", requestKey: "ip" }), /Muitas tentativas/);
    assert.equal(tables.rateLimits.find((r: any) => r.id === context.sha("login-user-admin")).count, 10);
    const other = backend();
    const session = other.context.login({ username: "membro", password: "SenhaMembro123", requestKey: "ip" });
    other.tables.sessions[0].expires = 0;
    assert.throws(() => other.context.memberFor(session.token), /Entre na plataforma/);
});
test("somente administrador consulta senhas e bootstrap não expõe credenciais", async () => {
    const { context, tables } = backend();
    assert.throws(() => context.credentialGet("a", tables.members[1]), /Somente o administrador/);
    const result = context.credentialGet("b", tables.members[0]);
    assert.equal(decryptPassword(result.passwordCiphertext, Buffer.alloc(32, 7)), "SenhaMembro123");
    context.calendarEvents = () => [];
    for (const member of tables.members) {
        const response = (await context.bootstrap(member)), json = JSON.stringify(response);
        assert.ok(!json.includes("passwordCiphertext"));
        assert.ok(!json.includes(tables.credentials[0].passwordCiphertext));
        assert.ok(!json.includes("SenhaAdmin123"));
        assert.equal(response.member.username, member.username);
    }
});
test("troca de senha revoga todas as sessões anteriores", async () => {
    const { context, tables } = backend();
    const signed = context.login({ username: "membro", password: "SenhaMembro123", requestKey: "ip" });
    const encrypted = encryptPassword("NovaSenha123", Buffer.alloc(32, 7));
    (await context.upsert("members", { ...tables.members[1], passwordCiphertext: encrypted }, tables.members[0]));
    assert.throws(() => context.memberFor(signed.token), /Entre na plataforma/);
    assert.equal(context.credentialGet("b", tables.members[0]).passwordCiphertext, encrypted);
    assert.equal(tables.members[1].passwordCiphertext, undefined);
});
test("usuários são únicos e só o administrador pode criar ou alterar acessos", async () => {
    const { context, tables } = backend();
    const encrypted = encryptPassword("SenhaOutro123", Buffer.alloc(32, 7));
    const account = { id: "novo", name: "Novo", email: "novo@example.com", username: "ADMIN", role: "Integrante", active: true, passwordCiphertext: encrypted };
    await assert.rejects(async () => (await context.upsert("members", account, tables.members[1])), /Somente o administrador/);
    await assert.rejects(async () => (await context.upsert("members", account, tables.members[0])), /Usuário já cadastrado/);
    assert.equal(tables.credentials.length, 2);
    await assert.rejects(async () => (await context.upsert("members", { ...account, username: "novo", passwordCiphertext: undefined }, tables.members[0])), /Defina uma senha/);
    (await context.upsert("members", { ...account, username: "novo" }, tables.members[0]));
    assert.equal(tables.members.find((m: any) => m.id === "novo").username, "novo");
    assert.equal(tables.members.find((m: any) => m.id === "novo").passwordCiphertext, undefined);
    assert.equal(tables.credentials.length, 3);
});
test("edição sem nova senha preserva a credencial", async () => {
    const { context, tables } = backend();
    const cipher = tables.credentials[1].passwordCiphertext;
    await (await context.upsert("members", { ...tables.members[1], name: "Novo nome" }, tables.members[0]));
    assert.equal(tables.credentials[1].passwordCiphertext, cipher);
});
test("usuários podem ficar sem e-mail e recebê-lo depois sem alterar o acesso", async () => {
    const { context, tables } = backend();
    const encrypted = encryptPassword("SenhaOutro123", Buffer.alloc(32, 7));
    for (const [id, email] of [["novo1", ""], ["novo2", undefined]]) {
        await context.upsert("members", { id, name: id, username: id, email,
            role: "Integrante", active: true, passwordCiphertext: encrypted }, tables.members[0]);
        assert.equal(tables.members.find((m: any) => m.id === id).email, "");
    }
    const session = context.login({ username: "novo1", password: "SenhaOutro123", requestKey: "email-opcional" }).token;
    const credential = { ...tables.credentials.find((c: any) => c.id === "novo1") };
    await context.upsert("members", { ...tables.members.find((m: any) => m.id === "novo1"), email: " NOVO@EXAMPLE.COM " }, tables.members[0]);
    assert.equal(tables.members.find((m: any) => m.id === "novo1").email, "novo@example.com");
    assert.deepEqual(tables.credentials.find((c: any) => c.id === "novo1"), credential);
    assert.equal(context.memberFor(session).id, "novo1");
    await assert.rejects(context.upsert("members", { ...tables.members.find((m: any) => m.id === "novo2"), email: "novo@example.com" }, tables.members[0]), /E-mail já cadastrado/);
    await assert.rejects(context.upsert("members", { ...tables.members.find((m: any) => m.id === "novo2"), email: "inválido" }, tables.members[0]), /Confira o cadastro/);
});
test("primeiro acesso é atômico, de uso único e não substitui integrantes", () => {
    const { context, tables } = backend();
    const input = { username: "Jonatas", email: "a@example.com", passwordCiphertext: encryptPassword("Inicial123!", Buffer.alloc(32, 7)) };
    assert.throws(() => context.initialAccountSetup(input), /já foi configurado/);
    tables.members = [];
    tables.credentials = [];
    assert.throws(() => context.initialAccountSetup({ ...input, passwordCiphertext: "texto" }), /Confira/);
    assert.equal(tables.members.length, 0);
    assert.equal(context.initialAccountSetup(input).ok, true);
    assert.equal(tables.members[0].username, "jonatas");
    assert.ok(tables.settings[0].setupComplete);
    assert.equal(tables.credentials[0].passwordCiphertext, input.passwordCiphertext);
    assert.throws(() => context.initialAccountSetup(input), /já foi configurado/);
});
