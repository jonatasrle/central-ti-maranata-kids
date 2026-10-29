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
export function fmt(date: string, options?: Intl.DateTimeFormatOptions) {
  if (!date) return "—";
  return new Intl.DateTimeFormat(
    "pt-BR",
    options || { day: "2-digit", month: "short" },
  ).format(new Date(date.slice(0, 10) + "T12:00:00"));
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
  const counts: Record<string, number> = {};
  previous
    .filter((s) => s.status === "Publicada" && !s.date.startsWith(month))
    .forEach((s) =>
      (s.members || []).forEach(
        (id: string) => (counts[id] = (counts[id] || 0) + 1),
      ),
    );
  return sundays(month).map((date, index) => {
    const available = members.filter(
      (m) =>
        m.active &&
        availability.some(
          (a) => a.memberId === m.id && a.date === date && a.available,
        ),
    );
    const ranked = available
      .map((m) => ({
        m,
        score:
          (counts[m.id] || 0) * 100 +
          ((members.indexOf(m) * 17 + seed * 13 + index * 7) % 31),
      }))
      .sort((a, b) => a.score - b.score);
    const ids = ranked.slice(0, 2).map((x) => x.m.id);
    ids.forEach((id) => (counts[id] = (counts[id] || 0) + 1));
    return {
      id: "s-" + date,
      date,
      members: ids,
      status: "Rascunho",
      warning:
        ids.length < 2
          ? "Disponibilidade insuficiente para formar uma dupla."
          : "",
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
        title: "Bem-vindos à nossa Central T.I.!",
        body: "Aqui a equipe encontra o que precisa para organizar a rotina e servir ao Maranata Kids. Explore os módulos e teste os fluxos nesta prévia.",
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
    settings: [
      {
        id: "main",
        name: "Central T.I.",
        vaultUrl: "",
        adminEmail: "",
        calendarUrl: "",
      },
    ],
  };
}
