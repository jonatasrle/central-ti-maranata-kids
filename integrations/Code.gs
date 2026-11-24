/** Central T.I. Maranata Kids · backend Google Apps Script.
 * Configure Script Properties before running initializeCentral(). Never commit secrets.
 * Sheets stores operational rows; Drive stores actual files. All writes use a ScriptLock.
 */
// Biblioteca pausada; manter alinhado com lib/features.ts ao reativar.
const MATERIALS_LIBRARY_ENABLED = false;
const TABLES = {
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
  codes: "Codigos",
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
function props() {
  return PropertiesService.getScriptProperties();
}
function need(name) {
  const value = props().getProperty(name);
  if (!value) throw new Error("Configuração pendente: " + name);
  return value;
}
function sheet(key) {
  const name = TABLES[key];
  if (!name) throw new Error("Tabela inválida.");
  const book = SpreadsheetApp.openById(need("SPREADSHEET_ID"));
  const tab = book.getSheetByName(name);
  if (!tab)
    throw new Error("Execute initializeCentral antes de usar a plataforma.");
  return tab;
}
function rows(key) {
  const tab = sheet(key);
  if (tab.getLastRow() < 2) return [];
  return tab
    .getRange(2, 1, tab.getLastRow() - 1, 2)
    .getValues()
    .filter((r) => r[0])
    .map((r) => JSON.parse(r[1]));
}
function put(key, row) {
  const tab = sheet(key),
    current = rows(key),
    index = current.findIndex((x) => x.id === row.id);
  tab
    .getRange(index < 0 ? tab.getLastRow() + 1 : index + 2, 1, 1, 3)
    .setValues([[row.id, JSON.stringify(row), new Date().toISOString()]]);
  return row;
}
function removeRow(key, id) {
  const current = rows(key),
    index = current.findIndex((x) => x.id === id);
  if (index >= 0) sheet(key).deleteRow(index + 2);
}
function text(value, max) {
  if (typeof value !== "string") throw new Error("Texto inválido.");
  if (value.length > max) throw new Error("Texto excede o limite permitido.");
  return value.trim();
}
function uuid() {
  return Utilities.getUuid();
}
function sha(value) {
  return Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(value),
  )
    .map((x) => ("0" + ((x + 256) % 256).toString(16)).slice(-2))
    .join("");
}
function nowDate() {
  return Utilities.formatDate(new Date(), "America/Sao_Paulo", "yyyy-MM-dd");
}
function isSunday(date) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    new Date(date + "T12:00:00-03:00").getDay() === 0
  );
}
function fail(message, code) {
  const e = new Error(message);
  e.code = code || 400;
  throw e;
}
function admin(member) {
  if (member.role !== "Administrador")
    fail("Somente o administrador pode realizar esta operação.", 403);
}
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const x = sha(a),
    y = sha(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}
function rate(key, limit, seconds) {
  const cache = CacheService.getScriptCache(),
    id = "rate-" + sha(key),
    n = Number(cache.get(id) || 0);
  if (n >= limit)
    fail("Muitas tentativas. Aguarde um pouco e tente novamente.", 429);
  cache.put(id, String(n + 1), seconds);
}
function memberFor(session) {
  if (typeof session !== "string" || session.length > 200)
    fail("Entre na plataforma para continuar.", 401);
  const record = rows("sessions").find(
    (s) => safeEqual(s.id, sha(session)) && s.expires > Date.now(),
  );
  if (!record) fail("Entre na plataforma para continuar.", 401);
  const member = rows("members").find(
    (m) => m.id === record.memberId && m.active,
  );
  if (!member) fail("Acesso não autorizado.", 403);
  return member;
}
function log(member, action, recordId) {
  put("audit", {
    id: uuid(),
    date: new Date().toISOString(),
    actor: member.name,
    action,
    recordId,
  });
}
function initializeCentral() {
  const owner = need("ADMIN_EMAIL").toLowerCase().trim();
  need("CENTRAL_SCRIPT_SECRET");
  need("ATTACHMENTS_FOLDER_ID");
  if (MATERIALS_LIBRARY_ENABLED && (
    inside(need("ATTACHMENTS_FOLDER_ID"), need("MATERIALS_FOLDER_ID")) ||
    inside(need("MATERIALS_FOLDER_ID"), need("ATTACHMENTS_FOLDER_ID"))
  ))
    throw new Error(
      "As pastas de Materiais e Anexos devem ser separadas, sem aninhamento.",
    );
  const book = SpreadsheetApp.openById(need("SPREADSHEET_ID"));
  Object.keys(TABLES).forEach((key) => {
    if (!book.getSheetByName(TABLES[key])) {
      const tab = book.insertSheet(TABLES[key]);
      tab.appendRow(["id", "dados_json", "atualizado_em"]);
      tab.setFrozenRows(1);
      tab
        .getRange("A1:C1")
        .setBackground("#17396f")
        .setFontColor("#ffffff")
        .setFontWeight("bold");
      tab.setColumnWidth(1, 220);
      tab.setColumnWidth(2, 700);
      tab.setColumnWidth(3, 200);
    }
  });
  if (!rows("members").length)
    put("members", {
      id: uuid(),
      name: "Jônatas",
      email: owner,
      role: "Administrador",
      active: true,
    });
  if (!rows("settings").length)
    put("settings", {
      id: "main",
      name: "Central T.I.",
      adminEmail: owner,
      vaultUrl: "",
    });
  // Idempotent setup: existing rows and user data are never overwritten.
  if (
    !ScriptApp.getProjectTriggers().some(
      (t) => t.getHandlerFunction() === "processEmailQueue",
    )
  )
    ScriptApp.newTrigger("processEmailQueue")
      .timeBased()
      .everyMinutes(5)
      .create();
  if (
    !ScriptApp.getProjectTriggers().some(
      (t) => t.getHandlerFunction() === "backupCentral",
    )
  )
    ScriptApp.newTrigger("backupCentral")
      .timeBased()
      .everyDays(7)
      .atHour(3)
      .inTimezone("America/Sao_Paulo")
      .create();
}
function doPost(event) {
  const lock = LockService.getScriptLock();
  try {
    const body = JSON.parse(event.postData.contents);
    if (!safeEqual(body.secret, need("CENTRAL_SCRIPT_SECRET")))
      fail("Não autorizado.", 403);
    if (!lock.tryLock(20000))
      fail("A Central está ocupada. Tente novamente.", 429);
    const action = body.action,
      p = body.payload || {};
    let result;
    if (action === "loginStart") result = loginStart(p);
    else if (action === "loginVerify") result = loginVerify(p);
    else if (action === "publicInfo")
      result = { classes: rows("classes").filter((c) => c.active) };
    else if (action === "publicRequest") {
      rate("public-" + (body.requestKey || "shared"), 5, 900);
      result = createRequest(p, null);
    } else {
      const member = memberFor(body.session);
      if (action === "bootstrap") result = bootstrap(member);
      else if (action === "upsert")
        result = upsert(body.collection, body.record, member);
      else if (action === "delete")
        result = deleteRecord(body.collection, p.id, member);
      else if (action === "fileGet") result = fileGet(p.id, member);
      else if (action === "logout") {
        removeRow("sessions", sha(body.session));
        result = { ok: true };
      } else fail("Operação inválida.");
    }
    return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(
      ContentService.MimeType.JSON,
    );
  } catch (error) {
    return ContentService.createTextOutput(
      JSON.stringify({ error: error.message, code: error.code || 400 }),
    ).setMimeType(ContentService.MimeType.JSON);
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}
function loginStart(p) {
  const email = text(p.email, 180).toLowerCase();
  rate("login-ip-" + (p.requestKey || "shared"), 15, 900);
  rate("login-" + email, 1, 60);
  const member = rows("members").find((m) => m.email === email && m.active);
  if (member) {
    const id = sha(email),
      old = rows("codes").find((c) => c.id === id);
    if (old && old.issuedAt > Date.now() - 60000) return { ok: true };
    const entropy = Utilities.getUuid() + Utilities.getUuid(),
      code = String(parseInt(sha(entropy).slice(0, 12), 16) % 1000000).padStart(
        6,
        "0",
      );
    put("codes", {
      id,
      memberId: member.id,
      hash: sha(code + need("CENTRAL_SCRIPT_SECRET")),
      expires: Date.now() + 600000,
      issuedAt: Date.now(),
      attempts: 0,
    });
    MailApp.sendEmail({
      to: email,
      subject: "Seu código de acesso · Central T.I.",
      body:
        "Seu código para entrar na Central T.I. Maranata Kids é: " +
        code +
        "\n\nEle vale por 10 minutos. Se você não solicitou este acesso, ignore esta mensagem.",
    });
  }
  return { ok: true };
}
function loginVerify(p) {
  const email = text(p.email, 180).toLowerCase(),
    code = text(p.code, 6),
    id = sha(email);
  rate("verify-" + email, 12, 900);
  const stored = rows("codes").find((c) => c.id === id);
  if (!stored || stored.expires < Date.now() || stored.attempts >= 5)
    fail("Código inválido ou expirado.", 401);
  stored.attempts++;
  put("codes", stored);
  if (!safeEqual(stored.hash, sha(code + need("CENTRAL_SCRIPT_SECRET"))))
    fail("Código inválido ou expirado.", 401);
  const member = rows("members").find(
    (m) => m.id === stored.memberId && m.active,
  );
  if (!member) fail("Acesso não autorizado.", 403);
  removeRow("codes", id);
  const token = uuid() + uuid();
  put("sessions", {
    id: sha(token),
    memberId: member.id,
    expires: Date.now() + 8 * 60 * 60 * 1000,
  });
  return { token };
}
function bootstrap(member) {
  const data = {};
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
    data[key] = rows(key);
  });
  data.members = data.members.map((m) => ({
    id: m.id,
    name: m.name,
    email: m.email,
    role: m.role,
    active: m.active,
  }));
  if (member.role !== "Administrador") {
    data.audit = [];
    data.checks = data.checks.filter(
      (c) => c.date === nowDate() || c.authorId === member.id,
    );
    data.notices = data.notices.filter((n) => n.audience !== "Administrador");
  }
  data.notices = data.notices.map((n) => ({
    ...n,
    read: (n.readBy || []).includes(member.id),
  }));
  data.files = MATERIALS_LIBRARY_ENABLED ? listMaterials() : [];
  data.events = calendarEvents();
  return { member, data };
}
function requestPriority(value) {
  const priority = value == null || value === "" ? "Normal" : value;
  if (!["Normal", "Alta", "Urgente"].includes(priority))
    fail("Prioridade inválida.");
  return priority;
}
function createRequest(record, member) {
  if (record.website) fail("Envio recusado.");
  const classes = rows("classes");
  const row = {
    id: "REQ-" + uuid().slice(0, 8).toUpperCase(),
    teacher: text(record.teacher, 120),
    title: text(record.title, 180),
    classId: text(record.classId, 100),
    copies: Number(record.copies),
    color: text(record.color, 50),
    paper: text(record.paper, 100),
    date: text(record.date, 10),
    notes: text(record.notes || "", 3000),
    status: "Pendente",
    priority: requestPriority(record.priority),
    createdAt: new Date().toISOString(),
  };
  if (
    !row.teacher ||
    !row.title ||
    !classes.some((c) => c.active && c.id === row.classId) ||
    !Number.isInteger(row.copies) ||
    row.copies < 1 ||
    row.copies > 5000 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(row.date) ||
    row.date < nowDate()
  )
    fail("Confira os dados da solicitação.");
  const files = uploadAttachments(record.files || [], row.id);
  row.files = files;
  put("requests", row);
  return { ok: true, protocol: row.id };
}
function upsert(key, input, member) {
  if (!input || typeof input.id !== "string" || input.id.length > 150)
    fail("Registro inválido.");
  const id = input.id,
    old = Object.hasOwnProperty.call(TABLES, key)
      ? rows(key).find((x) => x.id === id)
      : null;
  let row;
  if (
    ["members", "classes", "inventory", "schedules", "settings"].includes(key)
  )
    admin(member);
  if (key === "members") {
    row = {
      id,
      name: text(input.name, 120),
      email: text(input.email, 180).toLowerCase(),
      role: text(input.role, 30),
      active: !!input.active,
    };
    if (
      !row.name ||
      !/^\S+@\S+\.\S+$/.test(row.email) ||
      !["Administrador", "Integrante", "Coordenação"].includes(row.role)
    )
      fail("Confira o cadastro do integrante.");
    if (rows(key).some((m) => m.id !== id && m.email === row.email))
      fail("E-mail já cadastrado.");
    if (
      old &&
      old.role === "Administrador" &&
      old.active &&
      (!row.active || row.role !== "Administrador") &&
      rows(key).filter((m) => m.role === "Administrador" && m.active).length ===
        1
    )
      fail("Mantenha pelo menos um administrador ativo.");
  } else if (key === "classes") {
    row = { id, name: text(input.name, 120), active: !!input.active };
    if (!row.name) fail("Informe o nome da classe.");
  } else if (key === "inventory") {
    row = {
      id,
      name: text(input.name, 160),
      sku: text(input.sku, 50),
      quantity: Number(input.quantity),
      working: text(input.working, 30),
    };
    if (
      !row.name ||
      !row.sku ||
      !Number.isInteger(row.quantity) ||
      row.quantity < 0 ||
      !["Funcionando", "Não funciona", "Não se aplica"].includes(row.working)
    )
      fail("Confira o item do inventário.");
    if (rows(key).some((x) => x.id !== id && x.sku === row.sku))
      fail("SKU já cadastrado.");
  } else if (key === "settings") {
    if (id !== "main") fail("Configuração inválida.");
    row = {
      id,
      name: text(input.name, 100),
      adminEmail: text(input.adminEmail, 180),
      vaultUrl: text(input.vaultUrl || "", 1500),
    };
    if (row.vaultUrl && !/^https:\/\//.test(row.vaultUrl))
      fail("Use HTTPS para o cofre.");
    if (row.adminEmail && !/^\S+@\S+\.\S+$/.test(row.adminEmail))
      fail("E-mail do administrador inválido.");
  } else if (key === "availability") {
    const memberId = text(input.memberId, 150),
      date = text(input.date, 10);
    if (member.role !== "Administrador" && memberId !== member.id)
      fail("Você só pode alterar sua disponibilidade.", 403);
    if (
      !rows("members").some((m) => m.id === memberId && m.active) ||
      !isSunday(date)
    )
      fail("Disponibilidade inválida.");
    row = {
      id: memberId + "-" + date,
      memberId,
      date,
      available: !!input.available,
    };
  } else if (key === "pch") {
    if (member.role !== "Administrador" && input.memberId !== member.id)
      fail("Você só pode alterar sua PCH.", 403);
    const day = Number(input.day),
      time = text(input.time, 5);
    if (
      !Number.isInteger(day) ||
      day < 0 ||
      day > 6 ||
      !/^\d{2}:(00|30)$/.test(time) ||
      time < "07:00" ||
      time > "22:00"
    )
      fail("Horário inválido.");
    row = {
      id: input.memberId + "-" + day + "-" + time,
      memberId: input.memberId,
      day,
      time,
      unavailable: !!input.unavailable,
      updatedAt: new Date().toISOString(),
    };
  } else if (key === "schedules") {
    const date = text(input.date, 10),
      members = Array.from(new Set(input.members || []));
    if (!isSunday(date) || !members.length)
      fail("Defina uma equipe para um domingo.");
    const available = rows("availability"),
      people = rows("members");
    if (
      members.some(
        (mid) =>
          !people.some((m) => m.id === mid && m.active) ||
          !available.some(
            (a) => a.memberId === mid && a.date === date && a.available,
          ),
      )
    )
      fail("A escala deve conter apenas integrantes disponíveis.");
    row = { id: "s-" + date, date, members, status: "Publicada" };
    // Before/after publication is audited. Notifications are generated from the published result.
    put(key, row);
    notify(
      "Escala publicada · " + date,
      "Equipe: " +
        members.map((mid) => people.find((m) => m.id === mid).name).join(", "),
      date,
      "Comunicado",
      "Todos",
      null,
      true,
    );
    log(member, "Publicação de escala", row.id);
    return { ok: true };
  } else if (key === "checks") return saveCheck(input, member);
  else if (key === "requests") {
    if (!old) return createRequest(input, member);
    const status = text(input.status, 30);
    if (
      !["Pendente", "Em preparação", "Concluída", "Cancelada"].includes(status)
    )
      fail("Status inválido.");
    const priority = requestPriority(input.priority ?? old.priority);
    row = { ...old, status, priority };
  } else if (key === "purchases") {
    if (old && member.role !== "Administrador" && old.authorId !== member.id)
      fail("Este pedido pertence a outro integrante.", 403);
    if (
      old &&
      member.role !== "Administrador" &&
      old.status !== "Aguardando aprovação"
    )
      fail("O pedido já está em aprovação.");
    row = {
      id,
      name: text(input.name, 160),
      quantity: Number(input.quantity),
      justification: text(input.justification, 3000),
      authorId: old ? old.authorId : member.id,
      date: old ? old.date : nowDate(),
      status:
        member.role === "Administrador" && old
          ? text(input.status, 40)
          : "Aguardando aprovação",
    };
    if (
      !row.name ||
      !row.justification ||
      !Number.isInteger(row.quantity) ||
      row.quantity < 1 ||
      ![
        "Aguardando aprovação",
        "Aprovado",
        "Reprovado",
        "Em compra",
        "Recebido",
      ].includes(row.status)
    )
      fail("Confira os dados do pedido de compra.");
  } else if (key === "notices") {
    if (old) {
      if (member.role !== "Administrador" && old.audience === "Administrador")
        fail("Não autorizado.", 403);
      row = {
        ...old,
        readBy: Array.from(new Set([...(old.readBy || []), member.id])),
      };
    } else {
      admin(member);
      notify(
        text(input.title, 180),
        text(input.body, 4000),
        nowDate(),
        "Comunicado",
        input.audience === "Administrador" ? "Administrador" : "Todos",
        null,
        !!input.sendEmail,
      );
      log(member, "Criação de comunicado", id);
      return { ok: true };
    }
  } else if (key === "files") return saveMaterial(input, member);
  else fail("Operação não autorizada.", 403);
  put(key, row);
  log(member, "Atualização: " + TABLES[key], row.id);
  return { ok: true };
}
function saveCheck(input, member) {
  const date = text(input.date, 10),
    id = "check-" + date,
    old = rows("checks").find((c) => c.id === id),
    schedule = rows("schedules").find(
      (s) => s.date === date && s.status === "Publicada",
    );
  if (!isSunday(date)) fail("O Check deve corresponder a um domingo.");
  if (
    member.role !== "Administrador" &&
    (date !== nowDate() || !schedule || !schedule.members.includes(member.id))
  )
    fail("Preencha o Check no domingo da sua escala.", 403);
  if (old && member.role !== "Administrador")
    fail("O Check deste domingo já foi realizado.", 409);
  const present = Array.from(new Set(input.present || []));
  if (present.some((id) => !rows("members").some((m) => m.id === id)))
    fail("Integrante inválido.");
  const speaker = text(input.speaker, 50);
  if (!["Verifiquei se estão carregadas", "N/A"].includes(speaker))
    fail("Confirme a verificação das caixas.");
  const eq = {},
    internet = {};
  EQUIPMENT.forEach((name) => {
    const answer = input.equipment && input.equipment[name];
    if (!["Funcionando", "Defeito", "N/A"].includes(answer))
      fail("Responda à verificação de " + name);
    eq[name] = answer;
  });
  INTERNET.forEach((name) => {
    const answer = input.internet && input.internet[name];
    if (!["Com acesso", "Sem acesso", "N/A"].includes(answer))
      fail("Responda à conectividade de " + name);
    internet[name] = answer;
  });
  const defects = text(input.defects || "", 3000),
    unexpected = !!input.unexpected,
    unexpectedDescription = text(input.unexpectedDescription || "", 3000);
  if (Object.values(eq).includes("Defeito") && !defects)
    fail("Descreva o defeito.");
  if (unexpected && !unexpectedDescription)
    fail("Descreva o comportamento inesperado.");
  const issues = [
    ...EQUIPMENT.filter((x) => eq[x] === "Defeito").map(
      (x) => x + ": " + defects,
    ),
    ...INTERNET.filter((x) => internet[x] === "Sem acesso").map(
      (x) => x + ": sem acesso à internet.",
    ),
    ...(unexpected ? [unexpectedDescription] : []),
  ];
  const files = uploadAttachments(input.files || [], id);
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
    notes: text(input.notes || "", 4000),
    files,
    authorId: old ? old.authorId : member.id,
    updatedBy: member.id,
    submittedAt: old ? old.submittedAt : new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    issues,
  };
  if (old)
    log(
      member,
      "Correção de Check · versão anterior: " + JSON.stringify(old),
      id,
    );
  put("checks", row);
  log(member, old ? "Correção de Check" : "Envio de Check", id);
  if (
    issues.length &&
    (!old || JSON.stringify(old.issues) !== JSON.stringify(issues))
  )
    notify(
      "Problema identificado no Check do T.I.",
      "Data: " +
        date +
        "\nPreenchido por: " +
        member.name +
        "\n\n" +
        issues.join("\n") +
        "\n\nEvidências: consulte o Check na Central T.I. (" +
        files.length +
        " arquivos).",
      date,
      "Ocorrência",
      "Administrador",
      id,
      true,
    );
  return { ok: true };
}
function notify(title, body, date, type, audience, checkId, sendEmail) {
  const id = uuid(),
    settings = rows("settings")[0] || {};
  const notice = {
    id,
    title,
    body,
    date,
    type,
    audience,
    checkId,
    readBy: [],
    emailStatus: sendEmail ? "Na fila" : "Aviso interno",
  };
  put("notices", notice);
  if (sendEmail) {
    const emails =
      audience === "Administrador"
        ? [settings.adminEmail || need("ADMIN_EMAIL")]
        : rows("members")
            .filter((m) => m.active && m.email)
            .map((m) => m.email);
    const group = props().getProperty("TEAM_GROUP_EMAIL");
    put("outbox", {
      id: uuid(),
      noticeId: id,
      to: audience === "Todos" && group ? [group] : Array.from(new Set(emails)),
      subject: title,
      body:
        body +
        "\n\nAcesse a Central T.I.: " +
        (props().getProperty("APP_URL") || ""),
      status: "Pendente",
      attempts: 0,
      nextAttempt: Date.now(),
    });
  }
}
function processEmailQueue() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    rows("outbox")
      .filter((e) => e.status === "Pendente" && e.nextAttempt <= Date.now())
      .slice(0, 10)
      .forEach((email) => {
        try {
          if (email.to.length === 0)
            throw new Error("Nenhum destinatário configurado.");
          MailApp.sendEmail({
            to: email.to.join(","),
            subject: email.subject,
            body: email.body,
          });
          email.status = "Enviado";
          email.sentAt = new Date().toISOString();
          const n = rows("notices").find((n) => n.id === email.noticeId);
          if (n) put("notices", { ...n, emailStatus: "Enviado" });
        } catch (error) {
          email.attempts++;
          email.lastError = error.message;
          email.nextAttempt =
            Date.now() +
            Math.min(24 * 60 * 60 * 1000, Math.pow(2, email.attempts) * 60000);
          const n = rows("notices").find((n) => n.id === email.noticeId);
          if (n)
            put("notices", { ...n, emailStatus: "Falha · reenvio programado" });
        }
        put("outbox", email);
      });
  } finally {
    lock.releaseLock();
  }
}
function inside(id, root) {
  if (id === root) return true;
  const stack = [id],
    seen = {};
  let steps = 0;
  while (stack.length && steps++ < 150) {
    const current = stack.pop();
    if (seen[current]) continue;
    seen[current] = true;
    try {
      let resource;
      try {
        resource = DriveApp.getFileById(current);
      } catch (notFile) {
        resource = DriveApp.getFolderById(current);
      }
      const parents = resource.getParents();
      while (parents.hasNext()) {
        const p = parents.next().getId();
        if (p === root) return true;
        stack.push(p);
      }
    } catch (error) {
      return false;
    }
  }
  return false;
}
function materialMeta(file, parent) {
  const id = file.getId(),
    mime = file.getMimeType();
  return {
    id,
    name: file.getName(),
    type: mime === "application/vnd.google-apps.folder" ? "folder" : "file",
    mime,
    parent,
    size: file.getSize(),
    url: "/api/files?id=" + encodeURIComponent(id),
    driveUrl: file.getUrl(),
    modifiedAt: file.getLastUpdated().toISOString(),
  };
}
function listMaterials() {
  if (!MATERIALS_LIBRARY_ENABLED) return [];
  const result = [],
    root = need("MATERIALS_FOLDER_ID"),
    queue = [root],
    seen = {};
  while (queue.length) {
    const id = queue.shift();
    if (seen[id]) continue;
    seen[id] = true;
    const folder = DriveApp.getFolderById(id),
      children = folder.getFolders(),
      files = folder.getFiles();
    while (children.hasNext()) {
      const child = children.next();
      result.push({
        id: child.getId(),
        name: child.getName(),
        type: "folder",
        parent: id === root ? "root" : id,
        driveUrl: child.getUrl(),
      });
      queue.push(child.getId());
    }
    while (files.hasNext()) {
      const file = files.next();
      if (file.getMimeType() === "application/vnd.google-apps.shortcut")
        continue;
      result.push(materialMeta(file, id === root ? "root" : id));
    }
    if (result.length > 3000)
      fail(
        "A biblioteca excedeu 3.000 itens. Ajuste a pasta autorizada antes de continuar.",
      );
  }
  return result;
}
function decodeUpload(input) {
  if (!MIME.includes(input.mime)) fail("Formato de arquivo não permitido.");
  if (
    typeof input.url !== "string" ||
    !input.url.startsWith("data:" + input.mime + ";base64,")
  )
    fail("Arquivo inválido.");
  const bytes = Utilities.base64Decode(input.url.split(",")[1]);
  if (bytes.length > 3 * 1024 * 1024) fail("O arquivo deve ter até 3 MB.");
  const name = text(input.name, 180).replace(/[\\/\u0000-\u001f]/g, "_");
  if (!name) fail("Informe o nome do arquivo.");
  // Validate MIME against magic bytes; never trust only browser-provided metadata.
  const head = bytes.slice(0, 12).map((x) => (x + 256) % 256),
    sig = head.map((x) => x.toString(16).padStart(2, "0")).join("");
  if (input.mime === "application/pdf" && !sig.startsWith("25504446"))
    fail("O arquivo não é um PDF válido.");
  if (input.mime === "image/png" && !sig.startsWith("89504e470d0a1a0a"))
    fail("O arquivo não é um PNG válido.");
  if (input.mime === "image/jpeg" && !sig.startsWith("ffd8ff"))
    fail("O arquivo não é um JPEG válido.");
  if (
    input.mime === "image/webp" &&
    (!sig.startsWith("52494646") || sig.slice(16, 24) !== "57454250")
  )
    fail("O arquivo não é um WebP válido.");
  if (
    input.mime.indexOf("wordprocessingml") >= 0 &&
    !sig.startsWith("504b0304")
  )
    fail("O arquivo não é um DOCX válido.");
  return {
    blob: Utilities.newBlob(bytes, input.mime, name),
    size: bytes.length,
  };
}
function uploadAttachments(files, recordId) {
  if (!Array.isArray(files) || files.length > 4)
    fail("Use no máximo quatro arquivos.");
  const folder = DriveApp.getFolderById(need("ATTACHMENTS_FOLDER_ID")),
    created = [],
    result = [];
  let size = 0;
  try {
    files.forEach((f) => {
      const existing = rows("attachments").find(
        (a) => a.id === f.id && a.recordId === recordId,
      );
      if (existing) {
        size += existing.size || 0;
        result.push(existing);
        return;
      }
      const decoded = decodeUpload(f);
      size += decoded.size;
      if (size > 3 * 1024 * 1024) fail("Os anexos devem somar no máximo 3 MB.");
      const file = folder.createFile(decoded.blob);
      created.push(file);
      const meta = { ...materialMeta(file, "attachments"), recordId };
      put("attachments", meta);
      result.push(meta);
    });
    return result;
  } catch (error) {
    created.forEach((file) => {
      try {
        file.setTrashed(true);
        removeRow("attachments", file.getId());
      } catch (e) {}
    });
    throw error;
  }
}
function saveMaterial(input, member) {
  if (!MATERIALS_LIBRARY_ENABLED) fail("Biblioteca de Materiais desativada.", 403);
  const root = need("MATERIALS_FOLDER_ID"),
    parent = input.parent === "root" ? root : text(input.parent, 150);
  if (!inside(parent, root)) fail("Pasta não autorizada.", 403);
  if (input.url && input.url.startsWith("data:")) {
    const upload = decodeUpload(input),
      file = DriveApp.getFolderById(parent).createFile(upload.blob);
    log(member, "Upload de material", file.getId());
    return { ok: true };
  }
  admin(member);
  let file;
  if (inside(input.id, root)) {
    if (input.id === root) fail("A pasta principal não pode ser alterada.");
    file =
      input.type === "folder"
        ? DriveApp.getFolderById(input.id)
        : DriveApp.getFileById(input.id);
    if (input.type === "folder" && inside(parent, input.id))
      fail("Uma pasta não pode ser movida para dentro dela mesma.");
    file.setName(text(input.name, 180));
    file.moveTo(DriveApp.getFolderById(parent));
  } else if (input.type === "folder")
    file = DriveApp.getFolderById(parent).createFolder(text(input.name, 180));
  else fail("Material não autorizado.", 403);
  log(member, "Organização de material", file.getId());
  return { ok: true };
}
function fileGet(id, member) {
  text(id, 150);
  const attachments = need("ATTACHMENTS_FOLDER_ID");
  let allowed = MATERIALS_LIBRARY_ENABLED && inside(id, need("MATERIALS_FOLDER_ID"));
  if (!allowed && inside(id, attachments)) {
    const meta = rows("attachments").find((a) => a.id === id);
    if (meta) {
      const request = rows("requests").some((r) => r.id === meta.recordId);
      const check = rows("checks").find((c) => c.id === meta.recordId);
      allowed =
        request ||
        (!!check &&
          (member.role === "Administrador" ||
            check.authorId === member.id ||
            check.date === nowDate()));
    }
  }
  if (!allowed) fail("Arquivo não autorizado.", 403);
  const file = DriveApp.getFileById(id);
  if (file.isTrashed()) fail("Arquivo indisponível.", 404);
  let blob,
    mime = file.getMimeType();
  if (mime.indexOf("application/vnd.google-apps.") === 0) {
    blob = file.getAs("application/pdf");
    mime = "application/pdf";
  } else blob = file.getBlob();
  const bytes = blob.getBytes();
  if (bytes.length > 12 * 1024 * 1024)
    fail("Arquivo grande. Abra o original no Google Drive.");
  return { name: file.getName(), mime, base64: Utilities.base64Encode(bytes) };
}
function deleteRecord(key, id, member) {
  admin(member);
  if (key === "files") {
    if (!MATERIALS_LIBRARY_ENABLED) fail("Biblioteca de Materiais desativada.", 403);
    if (
      id === need("MATERIALS_FOLDER_ID") ||
      !inside(id, need("MATERIALS_FOLDER_ID"))
    )
      fail("Material não autorizado.", 403);
    DriveApp.getFileById(id).setTrashed(true);
    log(member, "Material movido para a lixeira", id);
    return { ok: true };
  }
  fail(
    "Este registro não pode ser excluído. Inative os cadastros em vez de apagar o histórico.",
    403,
  );
}
function calendarEvents() {
  const calendarId = props().getProperty("CALENDAR_SPREADSHEET_ID");
  if (!calendarId) return [];
  const tab = SpreadsheetApp.openById(calendarId).getSheetByName(
    need("CALENDAR_SHEET_NAME"),
  );
  if (!tab || tab.getLastRow() < 2) return [];
  const values = tab.getDataRange().getValues(),
    headers = values.shift().map((h) => String(h).trim().toLowerCase());
  const col = (key) =>
    headers.indexOf(
      (props().getProperty("CALENDAR_COLUMN_" + key.toUpperCase()) || key)
        .trim()
        .toLowerCase(),
    );
  if (col("data") < 0 || col("titulo") < 0)
    fail("A planilha de calendário precisa das colunas data e titulo.");
  return values
    .filter((r) => r[col("data")] && r[col("titulo")])
    .map((r, i) => ({
      id: "cal-" + i,
      date:
        r[col("data")] instanceof Date
          ? Utilities.formatDate(
              r[col("data")],
              "America/Sao_Paulo",
              "yyyy-MM-dd",
            )
          : String(r[col("data")]),
      title: String(r[col("titulo")]),
      time:
        col("horario") < 0
          ? ""
          : r[col("horario")] instanceof Date
            ? Utilities.formatDate(
                r[col("horario")],
                "America/Sao_Paulo",
                "HH:mm",
              )
            : String(r[col("horario")] || ""),
      ti:
        col("ti") >= 0 &&
        [true, "SIM", "Sim", "sim", "TRUE"].includes(r[col("ti")]),
      description:
        col("descricao") < 0 ? "" : String(r[col("descricao")] || ""),
    }));
}
function backupCentral() {
  const folderId = props().getProperty("BACKUP_FOLDER_ID");
  if (!folderId) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    const data = { createdAt: new Date().toISOString(), version: 1 };
    Object.keys(TABLES)
      .filter((key) => !["sessions", "codes"].includes(key))
      .forEach((key) => (data[key] = rows(key)));
    DriveApp.getFolderById(folderId).createFile(
      "Central-TI-" + nowDate() + ".json",
      JSON.stringify(data, null, 2),
      MimeType.PLAIN_TEXT,
    );
    // Expired authentication records are not retained indefinitely.
    ["sessions", "codes"].forEach((key) =>
      rows(key)
        .filter((r) => r.expires < Date.now())
        .forEach((r) => removeRow(key, r.id)),
    );
  } finally {
    lock.releaseLock();
  }
}
