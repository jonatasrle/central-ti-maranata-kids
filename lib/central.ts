export type Row = { id: string; [key: string]: any };
export type CentralState = {
  members: Row[];
  classes: Row[];
  requests: Row[];
  schedules: Row[];
  availability: Row[];
  checks: Row[];
  inventory: Row[];
  purchases: Row[];
  notices: Row[];
  pch: Row[];
  files: Row[];
  events: Row[];
  audit: Row[];
  settings: Row[];
  vault: Row[];
};
export type Collection = keyof CentralState;
export const equipment = [
  "Impressora Laser Samsung",
  "Impressora EPSON (Secretárias)",
  "Computador do T.I.",
  "Computador das Secretárias",
];
export const connections = [
  "Computador do T.I.",
  "Computador das Secretárias",
  "Rede Wi-Fi",
];
export const names = [
  "Jônatas",
  "Andrey",
  "Átila",
  "Cauã",
  "Erick",
  "Heler",
  "João R.",
  "Mariana J.",
  "Michel",
  "Sophia",
];
export function localDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
const dateFormats = new Map<string, Intl.DateTimeFormat>();
export function fmt(date: string, options?: Intl.DateTimeFormatOptions) {
  if (!date || !validDate(date.slice(0, 10))) return "—";
  const format = options || { day: "2-digit", month: "short" }, key = JSON.stringify(format);
  if (!dateFormats.has(key)) dateFormats.set(key, new Intl.DateTimeFormat("pt-BR", format));
  return dateFormats.get(key)!.format(new Date(date.slice(0, 10) + "T12:00:00"));
}
export function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T12:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function sundays(month: string) {
  const [y, m] = month.split("-").map(Number);
  const dates: string[] = [];
  for (let d = 1; d <= 31; d++) {
    const x = new Date(y, m - 1, d, 12);
    if (x.getMonth() !== m - 1) break;
    if (x.getDay() === 0)
      dates.push(
        `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
      );
  }
  return dates;
}
export function nextSunday() {
  const x = new Date(localDate() + "T12:00:00");
  x.setDate(x.getDate() + ((7 - x.getDay()) % 7));
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}
export function suggestions(
  month: string,
  members: Row[],
  availability: Row[],
  previous: Row[],
  seed = 0,
) {
  const history: Record<string, number> = {};
  previous
    .filter((s) => s.status === "Publicada" && !s.date.startsWith(month))
    .forEach((s) =>
      (s.members || []).forEach(
        (id: string) => (history[id] = (history[id] || 0) + 1),
      ),
    );
  const dates = sundays(month);
  const daysFor = new Map(members.filter(m => m.active).map(m => [m.id,
    dates.filter(date => availability.some(a => a.memberId === m.id && a.date === date && a.available)),
  ]));
  const tie = (id: string, day = 0) => (members.findIndex(m => m.id === id) * 17 + seed * 13 + day * 7) % 31;
  const eligible = members.filter(m => daysFor.get(m.id)?.length).sort((a, b) =>
    daysFor.get(a.id)!.length - daysFor.get(b.id)!.length ||
    (history[a.id] || 0) - (history[b.id] || 0) || tie(a.id) - tie(b.id));
  // Match the entire month before filling any second participation. Reassignments
  // leave room for people who can attend only a particular Sunday.
  const slots: string[] = [], owners = new Map<number, string>();
  const assign = (id: string, visited: Set<number>): boolean => {
    const possible = slots.map((date, slot) => ({ date, slot }))
      .filter(({ date, slot }) => !visited.has(slot) && daysFor.get(id)!.includes(date))
      .sort((a, b) => Number(owners.has(a.slot)) - Number(owners.has(b.slot)) ||
        ((a.slot + seed) % slots.length) - ((b.slot + seed) % slots.length));
    for (const { slot } of possible) {
      visited.add(slot);
      const previousOwner = owners.get(slot);
      if (!previousOwner || assign(previousOwner, visited)) { owners.set(slot, id); return true; }
    }
    return false;
  };
  slots.push(...dates, ...dates);
  for (const member of eligible) {
    if (assign(member.id, new Set())) continue;
    // Use a trio or larger team when two places per Sunday cannot fit everyone.
    slots.push(...dates);
    assign(member.id, new Set());
  }
  const teams = dates.map(date => [...owners].filter(([slot]) => slots[slot] === date).map(([, id]) => id));
  const counts: Record<string, number> = {};
  teams.flat().forEach(id => counts[id] = (counts[id] || 0) + 1);
  dates.forEach((date, index) => {
    const ids = teams[index];
    while (ids.length < 2) {
      const candidate = eligible.filter(m => daysFor.get(m.id)!.includes(date) && !ids.includes(m.id))
        .sort((a, b) => (counts[a.id] || 0) - (counts[b.id] || 0) ||
          (history[a.id] || 0) - (history[b.id] || 0) || tie(a.id, index) - tie(b.id, index))[0];
      if (!candidate) break;
      ids.push(candidate.id); counts[candidate.id] = (counts[candidate.id] || 0) + 1;
    }
  });
  return dates.map((date, index) => {
    const ids = teams[index], warnings = [];
    if (ids.length < 2) warnings.push("Disponibilidade insuficiente para formar uma dupla.");
    if (ids.some(id => counts[id] > 1)) warnings.push("Há repetição para completar a equipe com as disponibilidades informadas.");
    if (ids.length > 2) warnings.push("Equipe ampliada para incluir todos os integrantes disponíveis.");
    return {
      id: "s-" + date,
      date,
      members: ids,
      status: "Rascunho",
      warning: warnings.join(" "),
    };
  });
}
export function initialState(): CentralState {
  const members = names.map((name, i) => ({
    id: "m" + i,
    name,
    email: "",
    role: i === 0 ? "Administrador" : "Integrante",
    active: true,
  }));
  const month = nextSunday().slice(0, 7);
  const dates = sundays(month);
  return {
    members,
    classes: ["Maternal", "Jardim", "Primários", "Juniores"].map((name, i) => ({
      id: "c" + i,
      name,
      active: true,
    })),
    requests: [
      {
        id: "EX-001",
        teacher: "Ana (exemplo)",
        classId: "c1",
        title: "Atividade de domingo",
        copies: 20,
        color: "P&B",
        paper: "A4 comum",
        date: nextSunday(),
        status: "Pendente",
        priority: "Normal",
        notes: "Uma cópia por criança.",
        files: [],
      },
      {
        id: "EX-002",
        teacher: "Maria (exemplo)",
        classId: "c2",
        title: "Cartões para a aula",
        copies: 15,
        color: "Colorido",
        paper: "A4 comum",
        date: nextSunday(),
        status: "Em preparação",
        priority: "Normal",
        notes: "",
        files: [],
      },
      {
        id: "EX-003",
        teacher: "Pedro (exemplo)",
        classId: "c3",
        title: "Folhas de atividade",
        copies: 12,
        color: "P&B",
        paper: "A4 comum",
        date: nextSunday(),
        status: "Pendente",
        priority: "Normal",
        notes: "",
        files: [],
      },
    ],
    schedules: dates.map((date, i) => ({
      id: "s-" + date,
      date,
      members: [members[(i * 2 + 1) % 10].id, members[(i * 2 + 2) % 10].id],
      status: "Publicada",
    })),
    availability: dates.flatMap((date) =>
      members.map((m, i) => ({
        id: m.id + "-" + date,
        memberId: m.id,
        date,
        available: i % 4 !== 3,
      })),
    ),
    checks: [],
    inventory: equipment
      .map((name, i) => ({
        id: "i" + i,
        name,
        sku: "TI-" + String(i + 1).padStart(3, "0"),
        quantity: 1,
        working: "Funcionando",
      }))
      .concat([
        {
          id: "i4",
          name: "Papel sulfite A4",
          sku: "MAT-001",
          quantity: 5,
          working: "Não se aplica",
        },
      ]),
    purchases: [],
    notices: [
      {
        id: "n1",
        title: "Dados de exemplo",
        body: "Esta prévia usa dados ilustrativos. Alterações ficam neste navegador; arquivos e e-mails não são enviados.",
        date: localDate(),
        read: false,
        type: "Comunicado",
        audience: "Todos",
        emailStatus: "Não enviado · exemplo",
      },
      {
        id: "n2",
        title: "Antes de começar, faça o Check",
        body: "No domingo, confirme a equipe presente e verifique os equipamentos e a conexão. Um único Check registra o expediente de toda a equipe.",
        date: localDate(),
        read: false,
        type: "Orientação",
        audience: "Todos",
        emailStatus: "Não enviado · exemplo",
      },
    ],
    pch: [],
    files: [
      {
        id: "f1",
        name: "Atividades das classes",
        parent: "root",
        type: "folder",
      },
      {
        id: "f2",
        name: "Impressões e modelos",
        parent: "root",
        type: "folder",
      },
      { id: "f3", name: "Documentos do T.I.", parent: "root", type: "folder" },
      {
        id: "f4",
        name: "Materiais de eventos",
        parent: "root",
        type: "folder",
      },
      {
        id: "f5",
        name: "Orientações para o Check.txt",
        parent: "f3",
        type: "file",
        mime: "text/plain",
        content:
          "CHECK DO T.I. — EXEMPLO\n\n1. Confirme os membros presentes e a data.\n2. Verifique as caixas de som e os quatro equipamentos.\n3. Teste a internet nos computadores e na rede Wi-Fi.\n4. Descreva falhas e anexe evidências.\n5. Envie um único Check por domingo.\n\nArquivo ilustrativo desta prévia.",
        size: 420,
      },
      {
        id: "f6",
        name: "Logo Maranata Kids.png",
        parent: "f2",
        type: "file",
        mime: "image/png",
        url: "/assets/maranata-kids.png",
        size: 200000,
      },
    ],
    events: [
      {
        id: "ev1",
        date: nextSunday(),
        title: "Atividades de domingo",
        time: "09:00",
        ti: true,
        description:
          "Exemplo de evento. O calendário real será lido da planilha do Kids.",
      },
    ],
    audit: [],
    vault: [],
    settings: [
      {
        id: "main",
        name: "Central T.I.",
        adminEmail: "",
        calendarUrl: "",
      },
    ],
  };
}
