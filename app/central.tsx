"use client";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  LayoutDashboard,
  ClipboardCheck,
  Printer,
  CalendarDays,
  Clock3,
  FolderOpen,
  Package,
  ShoppingBag,
  KeyRound,
  Bell,
  Users,
  Settings,
  Search,
  ChevronRight,
  ChevronLeft,
  ArrowUpRight,
  ArrowRight,
  Plus,
  X,
  Check,
  CheckCircle2,
  XCircle,
  Circle,
  AlertCircle,
  Download,
  Upload,
  Folder,
  FileText,
  Image as ImageIcon,
  MoreHorizontal,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  ShieldCheck,
  Mail,
  Wifi,
  Volume2,
  Monitor,
  CalendarCheck,
  SlidersHorizontal,
  Copy,
  Trash2,
  Pencil,
  Save,
  Send,
  CheckCheck,
  Sparkles,
  Loader2,
  Info,
  type LucideIcon,
} from "lucide-react";
import LoginForm from "./login-form";
import Avatar from "./avatar";
import UserMenu from "./user-menu";
import ProfileForm, { type ProfileValues } from "./profile-form";
import VaultPanel from "./vault-panel";
import SecretInput from "./secret-input";
import { MATERIALS_LIBRARY_ENABLED } from "../lib/features";
import { APP_VERSION } from "../lib/version";
import { PRINT_COLORS, PRINT_PAPERS, PRINT_NOTICE } from "../lib/print-request";
import { REQUEST_MAX_FILES, REQUEST_MAX_BYTES, REQUEST_FILE_MAX_BYTES, REQUEST_ATTACHMENT_HINT, REQUEST_RETENTION_NOTICE, requestAttachmentReason } from "../lib/request-attachments";
import { uploadRequestFile } from "../lib/upload-request-file";
import { startLiveRefresh } from "../lib/live-refresh";
import { classRequestPath, publicRequestContext, resolvePublicClass } from "../lib/class-request-links";
import {
  initialState,
  type CentralState,
  type Collection,
  type Row,
  equipment,
  connections,
  fmt,
  localDate,
  nextSunday,
  sundays,
  suggestions,
} from "../lib/central";

type NavId =
  | "dashboard"
  | "check"
  | "requests"
  | "schedules"
  | "pch"
  | "materials"
  | "inventory"
  | "purchases"
  | "credentials"
  | "notices"
  | "calendar"
  | "members"
  | "settings";
const nav: { id: NavId; label: string; icon: LucideIcon; group: string }[] = [
  {
    id: "dashboard",
    label: "Visão geral",
    icon: LayoutDashboard,
    group: "PRINCIPAL",
  },
  {
    id: "check",
    label: "Check do T.I.",
    icon: ClipboardCheck,
    group: "PRINCIPAL",
  },
  { id: "requests", label: "Solicitações", icon: Printer, group: "PRINCIPAL" },
  {
    id: "schedules",
    label: "Escalas",
    icon: CalendarDays,
    group: "EQUIPE & ROTINA",
  },
  { id: "pch", label: "PCH", icon: Clock3, group: "EQUIPE & ROTINA" },
  {
    id: "materials",
    label: "Materiais",
    icon: FolderOpen,
    group: "EQUIPE & ROTINA",
  },
  {
    id: "calendar",
    label: "Calendário do Kids",
    icon: CalendarCheck,
    group: "EQUIPE & ROTINA",
  },
  { id: "inventory", label: "Inventário", icon: Package, group: "GESTÃO" },
  {
    id: "purchases",
    label: "Pedidos de compra",
    icon: ShoppingBag,
    group: "GESTÃO",
  },
  { id: "credentials", label: "Credenciais", icon: KeyRound, group: "GESTÃO" },
  { id: "members", label: "Integrantes", icon: Users, group: "GESTÃO" },
  { id: "notices", label: "Notificações", icon: Bell, group: "GESTÃO" },
  { id: "settings", label: "Configurações", icon: Settings, group: "GESTÃO" },
];
const descriptions: Record<NavId, string> = {
  dashboard: "Solicitações, escalas, checks e comunicados da equipe.",
  check: "Registro de presença, equipamentos e conectividade por domingo.",
  requests: "Consulta e registro dos pedidos dos professores.",
  schedules: "Disponibilidade mensal, sugestões e publicação de escalas.",
  pch: "Disponibilidade permanente da equipe durante a semana.",
  materials: "Busca e navegação nas pastas autorizadas do Drive.",
  calendar: "Eventos do calendário do Kids.",
  inventory: "Equipamentos e materiais: SKU, quantidade e funcionamento.",
  purchases: "Solicitações de compra, aprovação e recebimento.",
  credentials: "Nomes e senhas dos equipamentos e serviços da equipe.",
  members: "Cadastro, permissões e histórico de escalas dos integrantes.",
  notices: "Comunicados e alertas da equipe.",
  settings: "Usuários, classes, permissões e integrações.",
};
function uid() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
function Badge({
  children,
  tone = "gray",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return (
    <span className={"badge " + tone}>
      <span />
      {children}
    </span>
  );
}
function Empty({
  icon: Icon = FolderOpen,
  title,
  body,
  children,
}: {
  icon?: LucideIcon;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon size={30} />
      </span>
      <h3>{title}</h3>
      <p>{body}</p>
      {children}
    </div>
  );
}
function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current
      ?.querySelector<HTMLElement>("button,input,textarea,select")
      ?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab") {
        const nodes = ref.current?.querySelectorAll<HTMLElement>(
          'button,a[href],input,select,textarea,[tabindex="0"]',
        );
        if (!nodes?.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", key);
      before?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        className={"modal " + (wide ? "wide" : "")}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={ref}
      >
        <header>
          <h2>{title}</h2>
          <button className="icon-button" onClick={close} aria-label="Fechar">
            <X size={21} />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
export default function Central() {
  const [data, setData] = useState<CentralState>(initialState),
    [loaded, setLoaded] = useState(false),
    [mode, setMode] = useState<"preview" | "live">("preview"),
    [connected, setConnected] = useState(false),
    [navId, setNav] = useState<NavId>("dashboard"),
    [managementOpen, setManagementOpen] = useState(false),
    [toast, setToast] = useState(""),
    [modal, setModal] = useState<{ kind: string; row?: Row } | null>(null),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("Todos"),
    [month, setMonth] = useState(nextSunday().slice(0, 7)),
    [currentUser, setCurrentUser] = useState("m0"),
    [previewRole, setPreviewRole] = useState("Administrador"),
    [folder, setFolder] = useState("root"),
    [view, setView] = useState("grid"),
    [busy, setBusy] = useState(false),
    [checkDate, setCheckDate] = useState(nextSunday()),
    [checkTab, setCheckTab] = useState("fill"),
    [draft, setDraft] = useState<Row | null>(null),
    [scheduleDraft, setScheduleDraft] = useState<Row[] | null>(null),
    [seed, setSeed] = useState(0),
    [publicView, setPublicView] = useState(false),
    [publicClass, setPublicClass] = useState(""),
    [classFilter, setClassFilter] = useState("Todas"),
    [dateFilter, setDateFilter] = useState(""),
    [priorityFilter, setPriorityFilter] = useState("Todas"),
    [login, setLogin] = useState(false),
    [loginError, setLoginError] = useState(""),
    [calendarWarning, setCalendarWarning] = useState(""),
    [protocol, setProtocol] = useState(""),
    [pchMember, setPchMember] = useState("m0");
  const previewPasswords = useRef(new Map<string, string>());
  const previewVaultPasswords = useRef(new Map<string, string>());
  const writeQueue = useRef<Promise<void>>(Promise.resolve());
  const stateVersion = useRef(0);
  const pendingMutations = useRef(0);
  const refreshContext = useRef({ busy, modal });
  refreshContext.current = { busy, modal };
  const [requestSyncError, setRequestSyncError] = useState(false);
  const requestUploads = useRef<{ form: HTMLFormElement; files: File[]; submissionId: string; uploaded: Map<File, Row> } | null>(null);
  const [requestUploadProgress, setRequestUploadProgress] = useState("");
  const [revealedPassword, setRevealedPassword] = useState("");
  useEffect(() => { if (modal?.kind !== "member") setRevealedPassword(""); }, [modal?.kind]);
  const managementRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!managementOpen) return;
    const closeOutside = (event: MouseEvent) => {
      if (!managementRef.current?.contains(event.target as Node)) setManagementOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setManagementOpen(false);
        managementRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
      }
    };
    document.addEventListener("click", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("click", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [managementOpen]);
  const memberById = useMemo(() => new Map(data.members.map(member => [member.id, member])), [data.members]);
  const pchIndex = useMemo(() => {
    const active = new Set(data.members.filter(m => m.active).map(m => m.id));
    const blocked = new Map<string, Set<string>>(), own = new Map<string, Row>();
    for (const row of data.pch) {
      const slot = row.day + "-" + row.time;
      own.set(row.memberId + "-" + slot, row);
      if (row.unavailable && active.has(row.memberId)) {
        if (!blocked.has(slot)) blocked.set(slot, new Set());
        blocked.get(slot)!.add(row.memberId);
      }
    }
    return { activeCount: active.size, blocked, own };
  }, [data.members, data.pch]);
  const user = memberById.get(currentUser) || data.members[0];
  const isAdmin =
    mode === "preview"
      ? previewRole === "Administrador"
      : user?.role === "Administrador";
  const today = localDate();
  const config = data.settings[0] || { id: "main" };
  const message = (s: string) => {
    setToast(s);
  };
  async function call(
    action: string,
    payload?: any,
    collection?: string,
    record?: Row,
    signal?: AbortSignal,
  ) {
    const mutating = !["bootstrap", "requestUpdates"].includes(action);
    if (mutating) { pendingMutations.current++; stateVersion.current++; }
    try {
      const res = await fetch("/api/central", {
        method: "POST",
        cache: "no-store",
        signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, payload, collection, record,
          returnState: ["upsert", "profileUpdate", "schedulePublish"].includes(action) }),
      });
      const json = await res.json();
      if (res.status === 401) {
        setLogin(true);
        throw new Error("Entre com seu usuário para acessar a Central.");
      }
      if (!res.ok || json.error)
        throw new Error(json.error || "Não foi possível concluir.");
      return json;
    } finally {
      if (mutating) { pendingMutations.current--; stateVersion.current++; }
    }
  }
  async function reload() {
    const r = await call("bootstrap");
    applyState(r);
    return r;
  }
  function applyState(result: { data: CentralState; member: Row; calendarWarning?: string }) {
    stateVersion.current++;
    setRequestSyncError(false);
    setData(current => ({ ...result.data, events: result.data.events || current.events }));
    setCurrentUser(result.member.id);
    setPchMember(current => result.data.members.some(m => m.id === current && m.active) ? current : result.member.id);
    if (result.data.events) setCalendarWarning(result.calendarWarning || "");
  }
  async function refreshAfterMutation(result: { data?: CentralState; member?: Row }) {
    if (result.data && result.member) applyState({ data: result.data, member: result.member });
    else await reload();
  }
  useEffect(() => {
    let cancelled = false;
    async function init() {
      let liveConfigured = true;
      try {
        const context = publicRequestContext(window.location.pathname, window.location.search);
        const isPublic = context.isPublic;
        let publicClasses = initialState().classes;
        setPublicView(isPublic);
        const response = await fetch("/api/central", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: isPublic ? "publicInfo" : "bootstrap" }) });
        const res = await response.json();
        if (cancelled) return;
        if (!(res.configured === false && res.preview === true)) {
          setConnected(true);
          setMode("live");
          if (!response.ok || res.error) throw new Error(response.status === 401 ? "Entre com seu usuário para acessar a Central." : res.error || "Não foi possível carregar a Central.");
          if (res.data) applyState(res);
          else if (res.classes) {
            publicClasses = res.classes;
            setData((d) => ({ ...d, classes: res.classes }));
          }
        } else {
          liveConfigured = false;
          const saved = localStorage.getItem("mk-central-preview-v3");
          if (saved) {
            try {
              const parsed = JSON.parse(saved);
              parsed.vault ??= [];
              if (
                Object.keys(initialState()).every((k) =>
                  Array.isArray(parsed[k]),
                )
              ) {
                const notice = parsed.notices.find((n: Row) =>
                  n.id === "n1" &&
                  n.title === "Bem-vindos à nossa Central T.I.!" &&
                  n.body === "Aqui a equipe encontra o que precisa para organizar a rotina e servir ao Maranata Kids. Explore os módulos e teste os fluxos nesta prévia."
                );
                if (notice) {
                  const updated = initialState().notices.find((n) => n.id === "n1")!;
                  notice.title = updated.title;
                  notice.body = updated.body;
                }
                setData(parsed);
                publicClasses = parsed.classes;
              }
            } catch {}
          }
        }
        if (isPublic) setPublicClass(resolvePublicClass(context, publicClasses));
      } catch (e) {
        if (cancelled) return;
        if (liveConfigured) {
          setMode("live");
          setLogin(true);
          if (
            (e as Error).message !==
            "Entre com seu usuário para acessar a Central."
          )
            setLoginError((e as Error).message);
        }
        message(String((e as Error).message));
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!loaded || mode !== "live" || publicView || login || !["dashboard", "requests", "notices"].includes(navId)) return;
    return startLiveRefresh({
      canRefresh: () => !pendingMutations.current && !refreshContext.current.busy && !refreshContext.current.modal,
      refresh: async signal => {
        const version = stateVersion.current;
        const result = await call("requestUpdates", undefined, undefined, undefined, signal);
        // A late read must not undo a status change or a notice marked as read.
        if (signal.aborted || version !== stateVersion.current || pendingMutations.current) return;
        setData(current => ({ ...current, requests: result.data.requests, notices: result.data.notices }));
        setRequestSyncError(false);
      },
      onError: () => setRequestSyncError(true),
    });
  }, [loaded, mode, publicView, login, navId]);
  useEffect(() => {
    if (loaded && mode === "preview") {
      try {
        localStorage.setItem("mk-central-preview-v3", JSON.stringify(data));
      } catch {
        message(
          "O armazenamento deste navegador está cheio. Remova arquivos de exemplo para continuar.",
        );
      }
    }
  }, [data, loaded, mode]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (
      loaded &&
      !publicView &&
      new Date(today + "T12:00:00").getDay() === 0 &&
      data.schedules.some(
        (s) =>
          s.date === today &&
          s.status === "Publicada" &&
          s.members.includes(currentUser),
      ) &&
      !data.checks.some((c) => c.date === today)
    ) {
      setCheckDate(today);
      setNav("check");
    }
  }, [loaded, currentUser]);
  function go(id: NavId) {
    if (id === "materials" && !MATERIALS_LIBRARY_ENABLED) return;
    setNav(id);
    setSearch("");
    setFilter("Todos");
    setManagementOpen(false);
    setView("grid");
  }
  async function commit(collection: Collection, row: Row) {
    const previous = writeQueue.current;
    let finish!: () => void;
    writeQueue.current = new Promise<void>(resolve => { finish = resolve; });
    await previous;
    try {
      if (mode === "live") {
        const result = await call("upsert", undefined, collection, row);
        if (result.reauthenticate) {
          setLoginError("Acesso atualizado. Entre novamente com o usuário e a senha atuais.");
          setLogin(true);
          return true;
        }
        await refreshAfterMutation(result);
      } else {
        if (collection === "members") {
          if (typeof row.password === "string" && row.password) previewPasswords.current.set(row.id, row.password);
          const { password: _password, passwordCiphertext: _ciphertext, ...safeRow } = row;
          row = { ...safeRow, hasPassword: previewPasswords.current.has(row.id) || !!safeRow.hasPassword };
        }
        if (collection === "vault") {
          if (typeof row.password === "string" && row.password) previewVaultPasswords.current.set(row.id, row.password);
          const { password: _password, secretCiphertext: _ciphertext, ...safeRow } = row;
          row = { ...safeRow, hasPassword: previewVaultPasswords.current.has(row.id) || !!safeRow.hasPassword };
        }
        setData((d) => {
          let notices = d.notices;
          if (collection === "checks" && (row.issues || []).length) {
            notices = [
              {
                id: "issue-" + row.id,
                title: "Problema no Check do T.I.",
                body: row.issues.join("\n"),
                date: row.date,
                type: "Ocorrência",
                read: false,
                audience: "Administrador",
                emailStatus: "Prévia · e-mail não enviado",
                checkId: row.id,
              },
              ...notices.filter((n) => n.id !== "issue-" + row.id),
            ];
          }
          const list = d[collection];
          return {
            ...d,
            [collection]: list.some((x) => x.id === row.id)
              ? list.map((x) => (x.id === row.id ? { ...x, ...row } : x))
              : [row, ...list],
            notices:
              collection === "notices"
                ? list.some((x) => x.id === row.id)
                  ? list.map((x) => (x.id === row.id ? row : x))
                  : [row, ...list]
                : notices,
            audit: [
              {
                id: uid(),
                date: new Date().toISOString(),
                actor: user?.name || "Professor",
                action: "Atualização: " + collection,
                recordId: row.id,
              },
              ...d.audit,
            ].slice(0, 300),
          };
        });
      }
      return true;
    } catch (e) {
      message((e as Error).message);
      return false;
    } finally {
      finish();
    }
  }
  async function remove(collection: Collection, row: Row) {
    if (mode === "live") {
      try {
        await call("delete", { id: row.id }, collection);
        await reload();
      } catch (e) {
        message((e as Error).message);
        return;
      }
    } else
      setData((d) => ({
        ...d,
        [collection]: d[collection].filter((x) => x.id !== row.id),
      }));
    setModal(null);
    message("Registro removido.");
  }
  function findName(id: string) {
    return memberById.get(id)?.name || "Integrante removido";
  }
  function findAvatar(id: string) {
    return memberById.get(id)?.avatar || "";
  }
  async function saveProfile(values: ProfileValues) {
    if (mode === "live") {
      const result = await call("profileUpdate", values);
      await refreshAfterMutation(result);
    } else {
      if (data.members.some(member => member.id !== currentUser && member.username === values.username)) throw new Error("Usuário já cadastrado.");
      setData(current => ({ ...current, members: current.members.map(member => member.id === currentUser ? { ...member, ...values } : member) }));
    }
    setModal(null);
    message("Perfil atualizado.");
  }
  const unread = data.notices.filter(
    (n) => !n.read && (isAdmin || n.audience !== "Administrador"),
  ).length;
  const openRequests = data.requests.filter(
    (r) => r.status !== "Concluída" && r.status !== "Cancelada",
  );
  const upcoming = data.schedules
    .filter((s) => s.status === "Publicada" && s.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const next = upcoming[0];
  const selectedCheck = data.checks.find((c) => c.date === checkDate);
  const newCheck = () => ({
    id: "check-" + checkDate,
    date: checkDate,
    present: [
      ...(data.schedules.find(
        (s) => s.date === checkDate && s.status === "Publicada",
      )?.members || []),
    ],
    speaker: "",
    equipment: {},
    internet: {},
    defects: "",
    unexpected: false,
    unexpectedDescription: "",
    notes: "",
    files: [],
  });
  useEffect(() => {
    setDraft(selectedCheck ? { ...selectedCheck } : newCheck());
  }, [checkDate, data.checks]);
  function updateDraft(key: string, value: any) {
    setDraft((d) => ({ ...d!, [key]: value }));
  }
  async function readFiles(input: FileList | File[] | null, forRequest = false) {
    if (!input) return [];
    const files = Array.from(input);
    if (files.length > (forRequest ? REQUEST_MAX_FILES : 4))
      throw new Error(forRequest ? "Envie até 10 arquivos por pedido." : "Envie até quatro arquivos de cada vez.");
    const allowed = [
      "application/pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "image/png",
      "image/jpeg",
      "image/webp",
      "text/plain",
    ];
    let size = 0;
    for (const file of files) {
      if (!allowed.includes(file.type))
        throw new Error("Use PDF, DOCX, PNG, JPG, WebP ou TXT.");
      if (forRequest && file.size > REQUEST_FILE_MAX_BYTES)
        throw new Error("Cada arquivo pode ter no máximo 20 MB.");
      size += file.size;
    }
    if (size > (forRequest ? REQUEST_MAX_BYTES : 3 * 1024 * 1024))
      throw new Error(forRequest ? "Os arquivos devem somar no máximo 20 MB por pedido." : "Os arquivos devem somar no máximo 3 MB por envio.");
    if (forRequest) return files.map(file => ({ id: uid(), name: file.name, mime: file.type, size: file.size, type: "file", parent: folder }));
    return Promise.all(
      files.map(
        (file) =>
          new Promise<Row>((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error("Falha ao ler o arquivo."));
            reader.onload = () =>
              resolve({
                id: uid(),
                name: file.name,
                mime: file.type,
                size: file.size,
                url: reader.result,
                type: "file",
                parent: folder,
              });
            reader.readAsDataURL(file);
          }),
      ),
    );
  }
  async function submitCheck(e: FormEvent) {
    e.preventDefault();
    if (!draft || busy) return;
    if (
      (draft.files || []).length > 4 ||
      (draft.files || []).reduce((n: number, f: Row) => n + (f.size || 0), 0) >
        3 * 1024 * 1024
    ) {
      message("Use até 4 anexos, somando 3 MB.");
      return;
    }
    if (data.checks.some((c) => c.date === checkDate) && !isAdmin) {
      message("O Check deste domingo já foi realizado.");
      return;
    }
    if (
      !isAdmin &&
      (checkDate !== today ||
        !data.schedules.some(
          (s) =>
            s.date === checkDate &&
            s.status === "Publicada" &&
            s.members.includes(currentUser),
        ))
    ) {
      message("O Check pode ser enviado no seu domingo de escala.");
      return;
    }
    if (new Date(checkDate + "T12:00:00").getDay() !== 0) {
      message("Selecione um domingo.");
      return;
    }
    if (
      !draft.speaker ||
      equipment.some((x) => !draft.equipment[x]) ||
      connections.some((x) => !draft.internet[x])
    ) {
      message("Responda a todas as verificações antes de enviar.");
      return;
    }
    const broken = equipment.filter((x) => draft.equipment[x] === "Defeito");
    const offline = connections.filter(
      (x) => draft.internet[x] === "Sem acesso",
    );
    if (broken.length && !draft.defects.trim()) {
      message("Descreva o defeito encontrado.");
      return;
    }
    if (draft.unexpected && !draft.unexpectedDescription.trim()) {
      message("Descreva o comportamento inesperado.");
      return;
    }
    const issues = [
      ...broken.map((x) => `${x}: ${draft.defects}`),
      ...offline.map((x) => `${x}: sem acesso à internet.`),
      ...(draft.unexpected ? [draft.unexpectedDescription] : []),
    ];
    setBusy(true);
    const ok = await commit("checks", {
      ...draft,
      authorId: selectedCheck?.authorId || currentUser,
      updatedBy: currentUser,
      submittedAt: selectedCheck?.submittedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      issues,
    });
    setBusy(false);
    if (ok) {
      message(
        mode === "preview"
          ? "Check salvo na prévia. Nenhum e-mail real foi enviado."
          : "Check registrado com sucesso.",
      );
      setCheckTab("history");
    }
  }
  function downloadFile(row: Row) {
    if (!row.url && !row.content) {
      message("Conecte o Drive para baixar este arquivo.");
      return;
    }
    const a = document.createElement("a");
    a.href =
      (row.url?.startsWith("/api/files?")
        ? row.url + "&download=1"
        : row.url) ||
      URL.createObjectURL(
        new Blob([row.content], { type: row.mime || "text/plain" }),
      );
    a.download = row.name;
    a.target = "_blank";
    a.rel = "noopener";
    a.click();
    if (!row.url) setTimeout(() => URL.revokeObjectURL(a.href), 500);
  }
  const formValue = (f: FormData, k: string) => String(f.get(k) || "").trim();
  function closeModal() {
    setRevealedPassword("");
    setModal(null);
  }
  function formModal(kind: string, row?: Row) {
    setRevealedPassword("");
    setModal({ kind, row });
  }
  async function saveForm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const form = e.currentTarget, f = new FormData(form);
    const kind = publicView ? "request" : modal?.kind,
      row = modal?.row;
    let result: Row = { ...row, id: row?.id || uid() },
      collection: Collection = "inventory";
    try {
      if (kind === "inventory") {
        result = {
          ...result,
          name: formValue(f, "name"),
          sku: formValue(f, "sku"),
          quantity: Number(f.get("quantity")),
          working: formValue(f, "working"),
        };
        collection = "inventory";
      }
      if (kind === "purchase") {
        result = {
          ...result,
          name: formValue(f, "name"),
          quantity: Number(f.get("quantity")),
          justification: formValue(f, "justification"),
          status: row?.status || "Aguardando aprovação",
          authorId: row?.authorId || currentUser,
          date: row?.date || today,
        };
        collection = "purchases";
      }
      if (kind === "member") {
        result = {
          ...result,
          name: formValue(f, "name"),
          email: formValue(f, "email").toLowerCase(),
          username: formValue(f, "username").toLowerCase(),
          password: String(f.get("password") || ""),
          role: formValue(f, "role"),
          active: f.get("active") === "on",
        };
        if (
          data.members.some(
            (m) => m.id !== result.id && m.email && m.email === result.email,
          )
        )
          throw new Error("Este e-mail já está cadastrado.");
        if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(result.username)) throw new Error("Informe um usuário válido de 3 a 40 caracteres.");
        if (data.members.some((m) => m.id !== result.id && m.username === result.username)) throw new Error("Este usuário já está cadastrado.");
        if (result.password && (result.password.length < 8 || result.password.length > 128)) throw new Error("A senha deve ter entre 8 e 128 caracteres.");
        collection = "members";
      }
      if (kind === "vault") {
        result = { ...result, name: formValue(f, "name"), password: String(f.get("password") || "") };
        collection = "vault";
      }
      if (kind === "notice") {
        result = {
          ...result,
          title: formValue(f, "title"),
          body: formValue(f, "body"),
          audience: formValue(f, "audience"),
          type: "Comunicado",
          date: today,
          read: false,
          emailStatus:
            mode === "preview" ? "Prévia · e-mail não enviado" : "Na fila",
          sendEmail: f.get("sendEmail") === "on",
        };
        collection = "notices";
      }
      if (kind === "folder") {
        result = {
          ...result,
          name: formValue(f, "name"),
          parent: folder,
          type: "folder",
        };
        collection = "files";
      }
      if (kind === "file-edit") {
        result = {
          ...result,
          name: formValue(f, "name"),
          parent: formValue(f, "parent"),
        };
        if (result.parent === result.id)
          throw new Error("Uma pasta não pode ficar dentro dela mesma.");
        let p = data.files.find((x) => x.id === result.parent);
        const visited = new Set<string>();
        while (p) {
          if (p.id === result.id || visited.has(p.id))
            throw new Error("Não é possível criar um ciclo de pastas.");
          visited.add(p.id);
          p = data.files.find((x) => x.id === p!.parent);
        }
        collection = "files";
      }
      if (kind === "class") {
        result = { ...result, name: formValue(f, "name"), active: true };
        collection = "classes";
      }
      if (kind === "request") {
        if (f.get("printAcknowledged") !== "on")
          throw new Error("Confirme a ciência do aviso sobre impressão antes de enviar.");
        if (formValue(f, "website")) throw new Error("Não foi possível enviar.");
        const selectedFiles = Array.from((form.elements.namedItem("files") as HTMLInputElement).files || []);
        const decoded = await readFiles(selectedFiles, true);
        if (!requestUploads.current || requestUploads.current.form !== form || requestUploads.current.files.length !== selectedFiles.length
          || selectedFiles.some((file, index) => requestUploads.current!.files[index] !== file))
          requestUploads.current = { form, files: selectedFiles, submissionId: uid(), uploaded: new Map() };
        const upload = requestUploads.current, attached: Row[] = [];
        for (let index = 0; index < decoded.length; index++) {
          const file = selectedFiles[index];
          if (mode === "live") {
            setRequestUploadProgress(`Enviando anexo ${index + 1} de ${decoded.length}…`);
            let saved = upload.uploaded.get(file);
            if (!saved) {
              saved = await uploadRequestFile(file, upload.submissionId, index, call,
                percent => setRequestUploadProgress(`Enviando anexo ${index + 1} de ${decoded.length} (${percent}%)…`));
              upload.uploaded.set(file, saved!);
            }
            attached.push(saved!);
          } else attached.push({ ...decoded[index], url: "", previewOnly: true });
        }
        result = {
          ...result,
          id: "REQ-" + uid().slice(0, 8).toUpperCase(),
          teacher: formValue(f, "teacher"),
          classId: formValue(f, "classId"),
          title: formValue(f, "title"),
          copies: Number(f.get("copies")),
          color: formValue(f, "color"),
          paper: formValue(f, "paper"),
          printAcknowledged: true,
          date: formValue(f, "date"),
          notes: formValue(f, "notes"),
          files: attached,
          submissionId: upload.submissionId,
          status: "Pendente",
          priority: formValue(f, "priority") || "Normal",
          createdAt: new Date().toISOString(),
          website: formValue(f, "website"),
        };
        if (result.website) throw new Error("Não foi possível enviar.");
        if (publicView && mode === "live") {
          const r = await call("publicRequest", result);
          setProtocol(r.protocol);
          requestUploads.current = null;
          setModal(null);
          return;
        }
        collection = "requests";
      }
      const ok = await commit(collection, result);
      if (ok) {
        setModal(null);
        if (kind === "request" && publicView) setProtocol(result.id);
        message(
          mode === "preview" ? "Salvo nesta prévia." : "Salvo com sucesso.",
        );
      }
    } catch (e) {
      message((e as Error).message);
    } finally {
      setBusy(false);
      setRequestUploadProgress("");
    }
  }
  const requestForm = () => (
    <form onSubmit={saveForm} className="form-body">
      <div className="form-grid">
        <Field label="Seu nome">
          <input
            name="teacher"
            required
            maxLength={120}
            placeholder="Nome do professor"
          />
        </Field>
        <Field label="Classe">
          <select name="classId" required defaultValue={publicClass || ""}>
            <option value="">Selecione a classe</option>
            {data.classes
              .filter((c) => c.active)
              .map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </Field>
      </div>
      <Field label="O que você precisa?">
        <input
          name="title"
          required
          maxLength={180}
          placeholder="Ex.: atividade de domingo"
        />
      </Field>
      <div className="form-grid three">
        <Field label="Quantidade">
          <input
            name="copies"
            type="number"
            min="1"
            max="5000"
            required
            defaultValue={1}
          />
        </Field>
        <Field label="Impressão">
          <select name="color" defaultValue="Preto e branco" required>
            {PRINT_COLORS.map(color => <option key={color}>{color}</option>)}
          </select>
        </Field>
        <Field label="Tipo de papel">
          <select name="paper" defaultValue="A4 comum" required>
            {PRINT_PAPERS.map(paper => <option key={paper}>{paper}</option>)}
          </select>
        </Field>
      </div>
      <div className="form-grid">
        <Field label="Data necessária">
          <input name="date" type="date" required min={today} />
        </Field>
        <Field label="Prioridade">
          <select name="priority" defaultValue="Normal" required>
            <option>Normal</option>
            <option>Alta</option>
            <option>Urgente</option>
          </select>
        </Field>
      </div>
      <Field
        label="Arquivos"
        hint={"PDF, DOCX ou imagens. " + REQUEST_ATTACHMENT_HINT}
      >
        <input
          name="files"
          type="file"
          accept=".pdf,.docx,.png,.jpg,.jpeg,.webp"
          multiple
        />
      </Field>
      <p className="hint">{REQUEST_RETENTION_NOTICE}</p>
      <Field label="Observações (opcional)" hint="Informe como deseja a impressão e os detalhes de preparação do material.">
        <textarea
          name="notes"
          rows={3}
          maxLength={3000}
          placeholder="Ex.: imagem na metade da folha; utilizar a folha toda; duas imagens por página; frente e verso; orientação retrato ou paisagem."
        />
      </Field>
      <div className="print-notice">
        <p>{PRINT_NOTICE}</p>
        <label>
          <input type="checkbox" name="printAcknowledged" required />
          <span>Li e estou ciente.</span>
        </label>
      </div>
      <div className="honeypot" aria-hidden="true">
        <label>
          Site
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {mode === "preview" && (
        <p className="hint">
          <Info size={15} /> Pedido de teste. Nenhum arquivo será enviado ao
          Drive.
        </p>
      )}
      <footer className="form-footer">
        <button
          className="btn primary"
          disabled={busy}
          type="submit"
        >
          {busy ? <Loader2 size={17} className="spin" /> : <Send size={17} />}
          {requestUploadProgress || "Enviar solicitação"}
        </button>
      </footer>
    </form>
  );
  const renderDashboard = () => (
    <>
      <section className="shift-banner" aria-label="Expediente dominical">
        <div className="shift-details">
          <span className="shift-label">
            <CalendarDays size={16} />
            {next?.date === today ? "Expediente de hoje" : "Próximo expediente"}
          </span>
          <h2>
            {next
              ? fmt(next.date, { weekday: "long", day: "2-digit", month: "long" })
              : "Nenhuma escala publicada"}
          </h2>
          {next ? (
            <div className="shift-team">
              <span className="shift-avatars" aria-hidden="true">
                {next.members.map((id: string) => (
                  <Avatar key={id} photo={findAvatar(id)} name={findName(id)} small />
                ))}
              </span>
              <span>
                <span className="shift-team-label">Equipe escalada</span>
                {next.members.map(findName).join(" · ") || "Nenhum integrante definido"}
              </span>
            </div>
          ) : (
            <p>Consulte as disponibilidades para definir a equipe.</p>
          )}
        </div>
        <div className="shift-check">
          <div className="shift-check-heading">
            <ClipboardCheck size={21} />
            <h3>Check do T.I.</h3>
          </div>
          <span className={"shift-status " + (
            next && data.checks.some((c) => c.date === next.date)
              ? "done"
              : next?.date === today ? "pending" : "waiting"
          )}>
            <span aria-hidden="true" />
            {next
              ? data.checks.some((c) => c.date === next.date)
                ? "Concluído"
                : next.date === today ? "Pendente" : "Aguardando expediente"
              : "Sem expediente definido"}
          </span>
          <button
            className="btn primary"
            onClick={() => {
              if (next) {
                setCheckDate(next.date);
                setCheckTab("fill");
                go("check");
              } else go("schedules");
            }}
          >
            {next
              ? data.checks.some((c) => c.date === next.date) ? "Ver Check" : "Abrir Check"
              : "Ver escalas"}
            <ArrowRight size={17} />
          </button>
        </div>
      </section>
      <section className={"stats" + (MATERIALS_LIBRARY_ENABLED ? "" : " without-materials")}>
        <button className="stat" onClick={() => go("requests")}>
          <span className="stat-icon orange">
            <Printer size={21} />
          </span>
          <span className="stat-label">Solicitações abertas</span>
          <strong>{String(openRequests.length).padStart(2, "0")}</strong>
          <span className="stat-foot">
            Pedidos para preparar <ArrowUpRight size={15} />
          </span>
        </button>
        <button className="stat" onClick={() => go("schedules")}>
          <span className="stat-icon blue">
            <CalendarDays size={21} />
          </span>
          <span className="stat-label">Próximo domingo</span>
          <strong>
            {next
              ? fmt(next.date, { day: "2-digit", month: "short" }).replace(
                  ".",
                  "",
                )
              : "Sem escala"}
          </strong>
          <span className="stat-foot">
            {next
              ? next.members.map(findName).join(" e ")
              : "Organize a próxima escala"}{" "}
            <ArrowUpRight size={15} />
          </span>
        </button>
        <button className="stat" onClick={() => go("check")}>
          <span className="stat-icon green">
            <ClipboardCheck size={21} />
          </span>
          <span className="stat-label">Check do T.I.</span>
          <strong className="stat-text">
            {data.checks.some((c) => c.date === next?.date)
              ? "Concluído"
              : "Aguardando"}
          </strong>
          <span className="stat-foot">
            {next
              ? fmt(next.date, {
                  weekday: "long",
                  day: "2-digit",
                  month: "2-digit",
                })
              : "Consulte os expedientes"}{" "}
            <ArrowUpRight size={15} />
          </span>
        </button>
        {/* Biblioteca preservada para retomada futura; acesso desativado pela chave. */}
        {MATERIALS_LIBRARY_ENABLED && (
        <button className="stat" onClick={() => go("materials")}>
          <span className="stat-icon sky">
            <FolderOpen size={21} />
          </span>
          <span className="stat-label">Biblioteca de materiais</span>
          <strong>
            {String(
              data.files.filter((f) => f.type === "folder").length,
            ).padStart(2, "0")}{" "}
            <small>pastas</small>
          </strong>
          <span className="stat-foot">
            Abrir biblioteca <ArrowUpRight size={15} />
          </span>
        </button>
        )}
      </section>
      <div className="dashboard-columns">
        <section className="panel request-panel">
          <div className="section-head">
            <div>
              <h2>Solicitações recentes</h2>
              <p>Últimos pedidos recebidos dos professores.</p>
            </div>
            <button className="text-button" onClick={() => go("requests")}>
              Ver todas <ArrowRight size={15} />
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>SOLICITAÇÃO</th>
                  <th>PARA QUANDO</th>
                  <th>STATUS</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.requests.slice(0, 4).map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => formModal("request-detail", r)}
                    tabIndex={0}
                    onKeyDown={(e) =>
                      e.key === "Enter" && formModal("request-detail", r)
                    }
                  >
                    <td>
                      <div className="request-cell">
                        <span
                          className={
                            "file-icon " +
                            (r.color === "Colorido" ? "orange" : "blue")
                          }
                        >
                          <FileText size={20} />
                        </span>
                        <span>
                          <b>{r.title}</b>
                          <small>
                            {data.classes.find((c) => c.id === r.classId)?.name}{" "}
                            · {r.copies} cópias
                          </small>
                        </span>
                      </div>
                    </td>
                    <td>{fmt(r.date)}</td>
                    <td>
                      <Badge
                        tone={
                          r.status === "Pendente"
                            ? "orange"
                            : r.status === "Concluída"
                              ? "green"
                              : "blue"
                        }
                      >
                        {r.status}
                      </Badge>
                    </td>
                    <td>
                      <ChevronRight size={16} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.requests.length && (
              <Empty
                title="Nenhuma solicitação registrada"
                body="Os pedidos dos professores aparecerão neste espaço."
              />
            )}
          </div>
        </section>
        <section className="panel next-panel">
          <div className="section-head">
            <div>
              <h2>Na próxima escala</h2>
              <p>Integrantes escalados para o próximo domingo.</p>
            </div>
            <span className="round-icon">
              <CalendarDays size={19} />
            </span>
          </div>
          {next ? (
            <>
              <div className="date-strip">
                <div>
                  <b>{fmt(next.date, { day: "2-digit" })}</b>
                  <span>
                    {fmt(next.date, { month: "short" }).replace(".", "")}
                  </span>
                </div>
                <span>
                  <strong>Domingo</strong>
                  <small>
                    {fmt(next.date, {
                      day: "2-digit",
                      month: "long",
                      year: "numeric",
                    })}
                  </small>
                </span>
                <Badge tone="green">Publicada</Badge>
              </div>
              <div className="next-members">
                {next.members.map((id: string) => (
                  <div key={id}>
                    <Avatar photo={findAvatar(id)} name={findName(id)} />
                    <span>
                      <b>{findName(id)}</b>
                      <small>Equipe T.I.</small>
                    </span>
                    <CheckCircle2 size={17} />
                  </div>
                ))}
              </div>
              <button
                className="btn subtle full"
                onClick={() => go("schedules")}
              >
                Ver escala completa <ArrowRight size={16} />
              </button>
            </>
          ) : (
            <Empty
              title="Nenhuma escala publicada"
              body="Publique a escala para a equipe acompanhar."
            />
          )}
        </section>
      </div>
      <div className={"dashboard-columns lower" + (MATERIALS_LIBRARY_ENABLED ? "" : " without-materials")}>
        <section className="panel notices-panel">
          <div className="section-head">
            <div>
              <h2>
                <span className="heading-dot" /> Comunicados
              </h2>
              <p>Últimos comunicados e alertas.</p>
            </div>
            <button className="text-button" onClick={() => go("notices")}>
              Ver recados <ArrowRight size={15} />
            </button>
          </div>
          {data.notices.slice(0, 2).map((n) => (
            <button
              className="notice-row"
              key={n.id}
              onClick={() => {
                go("notices");
                formModal("notice-detail", n);
              }}
            >
              <span
                className={
                  "notice-symbol " +
                  (n.type === "Ocorrência" ? "orange" : "blue")
                }
              >
                <Bell size={18} />
              </span>
              <span>
                <b>{n.title}</b>
                <small>{n.body}</small>
              </span>
              <ChevronRight size={17} />
            </button>
          ))}
        </section>
        {MATERIALS_LIBRARY_ENABLED && (
        <section className="materials-cta">
          <div className="folder-illustration">
            <FolderOpen size={46} strokeWidth={1.5} />
            <span>✦</span>
          </div>
          <h3>Biblioteca de materiais</h3>
          <p>
            Consulte arquivos e pastas da equipe.
          </p>
          <button className="text-button" onClick={() => go("materials")}>
            Abrir materiais <ArrowRight size={17} />
          </button>
        </section>
        )}
      </div>
    </>
  );
  const renderCheck = () => (
    <>
      <div className="tabs">
        <button
          className={checkTab === "fill" ? "active" : ""}
          onClick={() => setCheckTab("fill")}
        >
          <ClipboardCheck size={17} /> Check do domingo
        </button>
        {isAdmin && (
          <button
            className={checkTab === "history" ? "active" : ""}
            onClick={() => setCheckTab("history")}
          >
            <CalendarCheck size={17} /> Histórico de checks
          </button>
        )}
      </div>
      {checkTab === "history" ? (
        <section className="panel">
          <div className="section-head">
            <div>
              <h2>Domingo por domingo</h2>
              <p>O envio do Check e a presença são registros separados.</p>
            </div>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>DOMINGO</th>
                  <th>ESCALADOS</th>
                  <th>PRESENÇA CONFIRMADA</th>
                  <th>CHECK</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {Array.from(
                  new Set([
                    ...data.schedules
                      .filter(
                        (s) =>
                          s.date.startsWith(month) && s.status === "Publicada",
                      )
                      .map((s) => s.date),
                    ...data.checks
                      .filter((c) => c.date.startsWith(month))
                      .map((c) => c.date),
                  ]),
                )
                  .sort()
                  .map((date) => {
                    const s = data.schedules.find(
                        (s) => s.date === date && s.status === "Publicada",
                      ),
                      c = data.checks.find((c) => c.date === date);
                    return (
                      <tr key={date}>
                        <td>
                          <b>{fmt(date)}</b>
                        </td>
                        <td>
                          {s?.members.map(findName).join(", ") || "Sem escala"}
                        </td>
                        <td>
                          {c
                            ? c.present.map(findName).join(", ") ||
                              "Ninguém informado"
                            : "Não informada"}
                        </td>
                        <td>
                          <Badge
                            tone={
                              c ? "green" : date > today ? "blue" : "orange"
                            }
                          >
                            {c
                              ? "Realizado"
                              : date > today
                                ? "Agendado"
                                : "Não realizado"}
                          </Badge>
                        </td>
                        <td>
                          <button
                            className="text-button"
                            onClick={() => {
                              setCheckDate(date);
                              setCheckTab("fill");
                            }}
                          >
                            {c ? "Ver Check" : "Abrir"}{" "}
                            <ChevronRight size={15} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <form onSubmit={submitCheck} className="check-layout">
          <div className="check-main">
            <section className="panel form-section">
              <div className="section-number">01</div>
              <h2>Membros presentes</h2>
              <p>
                Confirme os presentes, as ausências e os integrantes extras.
              </p>
              <Field label="Data do Check">
                <input
                  type="date"
                  value={checkDate}
                  onChange={(e) => setCheckDate(e.target.value)}
                  disabled={!isAdmin}
                />
              </Field>
              {selectedCheck && (
                <div className="info-box green">
                  <CheckCircle2 size={20} />
                  <span>
                    Check enviado por {findName(selectedCheck.authorId)}.
                    <small>
                      {new Date(selectedCheck.submittedAt).toLocaleString(
                        "pt-BR",
                        { timeZone: "America/Sao_Paulo" },
                      )}
                      .{" "}
                      {isAdmin
                        ? "Você pode corrigir o registro; a alteração fica no histórico."
                        : "A equipe já concluiu este expediente."}
                    </small>
                  </span>
                </div>
              )}
              <div className="presence-grid">
                {data.members
                  .filter((m) => m.active || draft?.present.includes(m.id))
                  .map((m) => {
                    const scheduled = data.schedules.some(
                      (s) =>
                        s.date === checkDate &&
                        s.status === "Publicada" &&
                        s.members.includes(m.id),
                    );
                    return (
                      <label
                        key={m.id}
                        className={
                          "presence " +
                          (draft?.present.includes(m.id) ? "selected" : "")
                        }
                      >
                        <input
                          type="checkbox"
                          checked={draft?.present.includes(m.id) || false}
                          disabled={!!selectedCheck && !isAdmin}
                          onChange={(e) =>
                            updateDraft(
                              "present",
                              e.target.checked
                                ? [...(draft?.present || []), m.id]
                                : draft?.present.filter(
                                    (id: string) => id !== m.id,
                                  ),
                            )
                          }
                        />
                        <Avatar photo={m.avatar} name={m.name} small />
                        <span>
                          <b>{m.name}</b>
                          <small>
                            {scheduled
                              ? "Escalado" +
                                (!draft?.present.includes(m.id)
                                  ? " · ausente"
                                  : "")
                              : "Integrante extra"}
                          </small>
                        </span>
                      </label>
                    );
                  })}
              </div>
            </section>
            <fieldset
              disabled={!!selectedCheck && !isAdmin}
              className="check-fieldset"
            >
              <section className="panel form-section">
                <div className="section-number orange">02</div>
                <h2>Verificação de equipamentos</h2>
                <p>Confira a carga das caixas de som e o funcionamento dos equipamentos.</p>
                <div className="check-question">
                  <span>
                    <Volume2 size={20} />
                    <b>Caixas de som</b>
                  </span>
                  <div className="choice-row">
                    {["Verifiquei se estão carregadas", "N/A"].map((v) => (
                      <label key={v}>
                        <input
                          type="radio"
                          name="speaker"
                          value={v}
                          checked={draft?.speaker === v}
                          onChange={() => updateDraft("speaker", v)}
                        />
                        {v}
                      </label>
                    ))}
                  </div>
                </div>
                {equipment.map((name) => (
                  <div className="check-question" key={name}>
                    <span>
                      <Monitor size={18} />
                      <b>{name}</b>
                    </span>
                    <div className="choice-row">
                      {["Funcionando", "Defeito", "N/A"].map((v) => (
                        <label key={v}>
                          <input
                            type="radio"
                            name={name}
                            checked={draft?.equipment[name] === v}
                            onChange={() =>
                              updateDraft("equipment", {
                                ...draft?.equipment,
                                [name]: v,
                              })
                            }
                          />
                          {v}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
                {equipment.some((x) => draft?.equipment[x] === "Defeito") && (
                  <Field label="Descreva o defeito encontrado">
                    <textarea
                      value={draft?.defects || ""}
                      onChange={(e) => updateDraft("defects", e.target.value)}
                      required
                      rows={3}
                    />
                  </Field>
                )}
              </section>
              <section className="panel form-section">
                <div className="section-number sky">03</div>
                <h2>Todo mundo conectado?</h2>
                <p>Teste a conexão antes de iniciar as atividades.</p>
                {connections.map((name) => (
                  <div className="check-question" key={name}>
                    <span>
                      <Wifi size={18} />
                      <b>{name}</b>
                    </span>
                    <div className="choice-row">
                      {["Com acesso", "Sem acesso", "N/A"].map((v) => (
                        <label key={v}>
                          <input
                            type="radio"
                            name={"internet-" + name}
                            checked={draft?.internet[name] === v}
                            onChange={() =>
                              updateDraft("internet", {
                                ...draft?.internet,
                                [name]: v,
                              })
                            }
                          />
                          {v}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </section>
              <section className="panel form-section">
                <div className="section-number green">04</div>
                <h2>Algo fora do esperado?</h2>
                <label className="checkbox-line">
                  <input
                    type="checkbox"
                    checked={draft?.unexpected || false}
                    onChange={(e) =>
                      updateDraft("unexpected", e.target.checked)
                    }
                  />{" "}
                  Houve uma falha ou comportamento inesperado.
                </label>
                {draft?.unexpected && (
                  <Field label="O que aconteceu?">
                    <textarea
                      required
                      rows={3}
                      value={draft.unexpectedDescription || ""}
                      onChange={(e) =>
                        updateDraft("unexpectedDescription", e.target.value)
                      }
                    />
                  </Field>
                )}
                <Field
                  label="Evidências"
                  hint="Print para software ou foto para hardware. Mostre o equipamento e as conexões ao redor."
                >
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,application/pdf"
                    multiple
                    onChange={async (e) => {
                      try {
                        const files = await readFiles(e.target.files);
                        updateDraft("files", [
                          ...(draft?.files || []),
                          ...files,
                        ]);
                      } catch (err) {
                        message((err as Error).message);
                      }
                    }}
                  />
                </Field>
                {draft?.files.map((f: Row) => (
                  <div className="attached" key={f.id}>
                    <FileText size={17} />
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => formModal("preview", f)}
                    >
                      {f.name}
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={"Remover " + f.name}
                      onClick={() =>
                        updateDraft(
                          "files",
                          draft.files.filter((x: Row) => x.id !== f.id),
                        )
                      }
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))}
                <Field label="Comentário adicional (opcional)">
                  <textarea
                    value={draft?.notes || ""}
                    onChange={(e) => updateDraft("notes", e.target.value)}
                    rows={3}
                    maxLength={4000}
                    placeholder="Alguma observação importante?"
                  />
                </Field>
              </section>
            </fieldset>
          </div>
          <aside className="check-summary panel">
            <span className="summary-icon">
              <ClipboardCheck size={30} />
            </span>
            <h3>Resumo do Check</h3>
            <p>Um único registro para toda a equipe deste domingo.</p>
            <div className="progress-line">
              <span
                style={{
                  width: `${Math.round(([draft?.speaker, ...equipment.map((x) => draft?.equipment[x]), ...connections.map((x) => draft?.internet[x])].filter(Boolean).length / 8) * 100)}%`,
                }}
              />
            </div>
            <small>
              {
                [
                  draft?.speaker,
                  ...equipment.map((x) => draft?.equipment[x]),
                  ...connections.map((x) => draft?.internet[x]),
                ].filter(Boolean).length
              }{" "}
              de 8 verificações respondidas
            </small>
            <div className="summary-fact">
              <Users size={17} />
              {draft?.present.length || 0} integrantes presentes
            </div>
            <div className="summary-fact">
              <ShieldCheck size={17} />
              Problemas geram um alerta para a liderança.
            </div>
            {mode === "preview" && (
              <p className="preview-note">
                Neste ambiente, alertas ficam na prévia e nenhum e-mail é
                enviado.
              </p>
            )}
            <button
              className="btn primary full"
              disabled={busy || (!!selectedCheck && !isAdmin)}
              type="submit"
            >
              {busy ? (
                <Loader2 className="spin" size={17} />
              ) : (
                <CheckCircle2 size={18} />
              )}{" "}
              {selectedCheck ? "Salvar correção" : "Concluir Check"}
            </button>
          </aside>
        </form>
      )}
    </>
  );
  async function updateRequestStatus(row: Row, status: "Concluída" | "Cancelada") {
    if (busy || row.status === status) return;
    if (status === "Cancelada" && row.files?.some((file: Row) => !file.deletedAt)
      && !window.confirm("Cancelar este pedido e excluir definitivamente os anexos?")) return;
    setBusy(true);
    try {
      if (await commit("requests", { id: row.id, status }))
        message(status === "Concluída" ? "Solicitação concluída." : "Solicitação cancelada.");
    } finally {
      setBusy(false);
    }
  }
  const renderRequests = () => (
    <section className="panel">
      {requestSyncError && <p className="hint" role="status">Não foi possível atualizar a lista agora. Uma nova tentativa será feita automaticamente.</p>}
      <div className="section-head">
        <div className="search-input">
          <Search size={18} />
          <input
            placeholder="Buscar professor, pedido ou protocolo"
            aria-label="Buscar solicitações"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="actions">
          <select
            aria-label="Filtrar por status"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {[
              "Todos",
              "Pendente",
              "Em preparação",
              "Concluída",
              "Cancelada",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <button className="btn primary" onClick={() => formModal("request")}>
            <Plus size={17} />
            Nova solicitação
          </button>
        </div>
      </div>
      <div className="request-filters">
        <select
          aria-label="Filtrar classe"
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
        >
          <option value="Todas">Todas as classes</option>
          {data.classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          aria-label="Filtrar data necessária"
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
        />
        <select
          aria-label="Filtrar prioridade"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
        >
          <option value="Todas">Todas as prioridades</option>
          <option>Normal</option>
          <option>Alta</option>
          <option>Urgente</option>
        </select>
        <button
          className="text-button"
          onClick={() => {
            setClassFilter("Todas");
            setDateFilter("");
            setPriorityFilter("Todas");
            setFilter("Todos");
            setSearch("");
          }}
        >
          Limpar filtros
        </button>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>PEDIDO / PROFESSOR</th>
              <th>CLASSE</th>
              <th>IMPRESSÃO</th>
              <th>DATA</th>
              <th>STATUS</th>
              <th><span className="visually-hidden">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            {data.requests
              .filter(
                (r) =>
                  (filter === "Todos" || r.status === filter) &&
                  (classFilter === "Todas" || r.classId === classFilter) &&
                  (!dateFilter || r.date === dateFilter) &&
                  (priorityFilter === "Todas" ||
                    r.priority === priorityFilter) &&
                  (r.title + " " + r.teacher + " " + r.id)
                    .toLowerCase()
                    .includes(search.toLowerCase()),
              )
              .map((r) => (
                <tr key={r.id}>
                  <td>
                    <button
                      className="row-link"
                      onClick={() => formModal("request-detail", r)}
                    >
                      <b>{r.title}</b>
                      <small>
                        {r.teacher} · {r.id}
                      </small>
                    </button>
                  </td>
                  <td>{data.classes.find((c) => c.id === r.classId)?.name}</td>
                  <td>
                    {r.copies} × {r.color}
                    <small className="block">{r.paper === "Outro" && r.paperOther ? "Outro: " + r.paperOther : r.paper}</small>
                  </td>
                  <td>{fmt(r.date)}</td>
                  <td>
                    <Badge
                      tone={
                        r.status === "Pendente"
                          ? "orange"
                          : r.status === "Concluída"
                            ? "green"
                            : "blue"
                      }
                    >
                      {r.status}
                    </Badge>
                  </td>
                  <td>
                    <div className="request-row-actions">
                      <button
                        className="icon-button request-complete"
                        aria-label={"Concluir solicitação " + r.id}
                        title="Concluir solicitação"
                        disabled={busy || r.status === "Concluída"}
                        onClick={() => updateRequestStatus(r, "Concluída")}
                      >
                        <CheckCircle2 size={20} />
                      </button>
                      <button
                        className="icon-button request-cancel"
                        aria-label={"Cancelar solicitação " + r.id}
                        title="Cancelar solicitação e excluir anexos"
                        disabled={busy || r.status === "Cancelada"}
                        onClick={() => updateRequestStatus(r, "Cancelada")}
                      >
                        <XCircle size={20} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label={"Abrir pedido " + r.id}
                        onClick={() => formModal("request-detail", r)}
                      >
                        <ChevronRight size={18} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {!data.requests.filter(
        (r) =>
          (filter === "Todos" || r.status === filter) &&
          (classFilter === "Todas" || r.classId === classFilter) &&
          (!dateFilter || r.date === dateFilter) &&
          (priorityFilter === "Todas" || r.priority === priorityFilter) &&
          (r.title + " " + r.teacher + " " + r.id)
            .toLowerCase()
            .includes(search.toLowerCase()),
      ).length && (
        <Empty
          icon={Printer}
          title="Nenhum pedido encontrado"
          body="Novas solicitações aparecerão aqui."
        />
      )}
    </section>
  );
  async function publishScheduleMonth() {
    if (!scheduleDraft || busy) return;
    if (scheduleDraft.some(s => !s.members.length)) {
      message("Defina pelo menos um integrante por domingo antes de publicar.");
      return;
    }
    setBusy(true);
    try {
      let unchanged = false;
      if (mode === "live") {
        const result = await call("schedulePublish", { month, schedules: scheduleDraft });
        unchanged = !!result.unchanged;
        await refreshAfterMutation(result);
      } else {
        const published = scheduleDraft.map(s => ({ id: s.id, date: s.date, members: s.members, status: "Publicada" }));
        setData(current => ({ ...current,
          schedules: [...current.schedules.filter(s => !s.date.startsWith(month)), ...published],
          notices: [{ id: uid(), title: "Escala publicada · " + month,
            body: published.map(s => fmt(s.date) + ": " + s.members.map(findName).join(", ")).join("\n"),
            date: today, type: "Comunicado", audience: "Todos", read: false,
            emailStatus: "Prévia · e-mail não enviado" }, ...current.notices],
        }));
      }
      setScheduleDraft(null);
      message(unchanged ? "A escala já estava publicada com esta equipe." :
        mode === "preview" ? "Escala completa publicada nesta prévia." : "Escala completa publicada. Um único aviso foi preparado para a equipe.");
    } catch (error) {
      message((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const renderSchedules = () => (
    <>
      <div className="toolbar">
        <div className="tabs">
          <button
            className={view !== "availability" ? "active" : ""}
            onClick={() => setView("grid")}
          >
            Escalas
          </button>
          <button
            className={view === "availability" ? "active" : ""}
            onClick={() => setView("availability")}
          >
            Disponibilidades
          </button>
        </div>
        <div className="actions">
          <input
            aria-label="Mês da escala"
            type="month"
            disabled={busy}
            value={month}
            onChange={(e) => {
              if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)) return;
              setMonth(e.target.value);
              setScheduleDraft(null);
            }}
          />
          {isAdmin && view !== "availability" && (
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => {
                setScheduleDraft(
                  suggestions(
                    month,
                    data.members,
                    data.availability,
                    data.schedules,
                    seed,
                  ),
                );
                setSeed((s) => s + 1);
                message("Nova sugestão criada com base nas disponibilidades.");
              }}
            >
              <RefreshCw size={17} />
              {scheduleDraft ? "Outra sugestão" : "Sugerir escala"}
            </button>
          )}
        </div>
      </div>
      {view === "availability" ? (
        <section className="panel">
          <div className="section-head">
            <div>
              <h2>Quem pode em cada domingo?</h2>
              <p>Marque os dias em que você está disponível.</p>
            </div>
            <Badge tone="blue">
              {fmt(month + "-01", { month: "long", year: "numeric" })}
            </Badge>
          </div>
          <div className="table-wrap">
            <table className="availability">
              <thead>
                <tr>
                  <th>INTEGRANTE</th>
                  {sundays(month).map((date) => (
                    <th key={date}>
                      {fmt(date, { day: "2-digit", month: "2-digit" })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.members
                  .filter((m) => m.active)
                  .map((m) => (
                    <tr key={m.id}>
                      <td>
                        <span className="person-inline">
                          <Avatar photo={m.avatar} name={m.name} small />
                          {m.name}
                        </span>
                      </td>
                      {sundays(month).map((date) => {
                        const a = data.availability.find(
                          (a) => a.memberId === m.id && a.date === date,
                        );
                        return (
                          <td key={date}>
                            <input
                              aria-label={`${m.name}, disponível em ${fmt(date)}`}
                              type="checkbox"
                              checked={a?.available || false}
                              disabled={!isAdmin && m.id !== currentUser}
                              onChange={(e) =>
                                commit("availability", {
                                  id: m.id + "-" + date,
                                  memberId: m.id,
                                  date,
                                  available: e.target.checked,
                                })
                              }
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <div className="panel-bottom">
            <CheckCircle2 size={16} /> Marcações são salvas automaticamente.
          </div>
        </section>
      ) : (
        <>
          <div className="info-box">
            <Sparkles size={21} />
            <span>
              {scheduleDraft
                ? "Você está revisando uma proposta."
                : "A escala publicada fica disponível para toda a equipe."}
              <small>
                As sugestões incluem todos os integrantes com disponibilidade no mês antes de repetir nomes.
                As edições só são enviadas à equipe ao publicar a escala completa.
              </small>
              {scheduleDraft && data.members.some(m => m.active && !scheduleDraft.some(s => s.members.includes(m.id))) &&
                <small>Fora do rascunho: {data.members.filter(m => m.active && !scheduleDraft.some(s => s.members.includes(m.id))).map(m => m.name).join(", ")}. Confira as disponibilidades.</small>}
            </span>
          </div>
          <div className="schedule-list">
            {sundays(month).map((date) => {
              const s = (scheduleDraft || data.schedules).find(
                (s) => s.date === date,
              ) || { id: "s-" + date, date, members: [], status: "Sem escala" };
              return (
                <section className="panel schedule-card" key={date}>
                  <div className="schedule-date">
                    <strong>{fmt(date, { day: "2-digit" })}</strong>
                    <span>
                      {fmt(date, { month: "short" }).replace(".", "")}
                      <small>Domingo</small>
                    </span>
                  </div>
                  <div className="schedule-team">
                    {s.members.length ? (
                      s.members.map((id: string) => (
                        <span className="person-inline" key={id}>
                          <Avatar photo={findAvatar(id)} name={findName(id)} small />
                          {findName(id)}
                        </span>
                      ))
                    ) : (
                      <span className="muted">Equipe ainda não definida</span>
                    )}
                    {s.warning && (
                      <small className="warning-text">{s.warning}</small>
                    )}
                  </div>
                  <Badge tone={s.status === "Publicada" ? "green" : "orange"}>
                    {s.status}
                  </Badge>
                  {isAdmin && (
                    <button
                      className="icon-button"
                      disabled={busy}
                      aria-label={"Editar escala " + fmt(date)}
                      onClick={() => formModal("schedule", s)}
                    >
                      <Pencil size={17} />
                    </button>
                  )}
                </section>
              );
            })}
          </div>
          {isAdmin && scheduleDraft && (
            <div className="sticky-actions">
              <span>Revise os domingos antes de publicar.</span>
              <button
                className="btn subtle"
                disabled={busy}
                onClick={() => setScheduleDraft(null)}
              >
                Descartar proposta
              </button>
              <button
                className="btn primary"
                disabled={busy}
                onClick={publishScheduleMonth}
              >
                <Check size={17} />
                Publicar escala completa
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
  const renderPCH = () => (
    <>
      <div className="toolbar">
        <div>
          <Badge tone="green">Sempre disponível</Badge>
          <p className="muted">
            Marque os horários em que não pode participar.
          </p>
        </div>
        <select
          aria-label="Integrante da PCH"
          value={pchMember}
          onChange={(e) => setPchMember(e.target.value)}
        >
          {data.members
            .filter((m) => m.active)
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
        </select>
      </div>
      <div className="info-box">
        <Info size={21} />
        <span>
          Uma grade permanente, sem agendamento de reuniões.
          <small>
            As cores mostram quantos integrantes estão livres. O checkbox
            registra a indisponibilidade da pessoa selecionada.
          </small>
        </span>
      </div>
      <section className="panel">
        <div className="pch-legend">
          <span>
            <i className="legend-dot green" />
            Todos livres
          </span>
          <span>
            <i className="legend-dot orange" />
            Parte da equipe livre
          </span>
          <span>
            <i className="legend-dot red" />
            Ninguém livre
          </span>
          <small>
            Atualização:{" "}
            {data.pch
              .filter((p) => p.memberId === pchMember)
              .map((p) => p.updatedAt || "")
              .sort()
              .at(-1)
              ?.slice(0, 10) || "Ainda não atualizada"}
          </small>
        </div>
        <div className="table-wrap pch-table">
          <table>
            <thead>
              <tr>
                <th>HORÁRIO</th>
                {[
                  "Segunda",
                  "Terça",
                  "Quarta",
                  "Quinta",
                  "Sexta",
                  "Sábado",
                  "Domingo",
                ].map((d) => (
                  <th key={d}>{d}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from(
                { length: 31 },
                (_, i) =>
                  `${String(7 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`,
              ).map((time) => (
                <tr key={time}>
                  <td>{time}</td>
                  {Array.from({ length: 7 }, (_, day) => {
                    const blocked = pchIndex.blocked.get(day + "-" + time)?.size || 0;
                    const count = pchIndex.activeCount - blocked;
                    const own = pchIndex.own.get(pchMember + "-" + day + "-" + time);
                    return (
                      <td
                        key={day}
                        className={
                          count === 0
                            ? "cell-red"
                            : blocked
                              ? "cell-orange"
                              : "cell-green"
                        }
                        title={`${count} integrantes livres`}
                      >
                        <label>
                          <input
                            aria-label={`${findName(pchMember)} indisponível ${["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"][day]} às ${time}`}
                            type="checkbox"
                            checked={own?.unavailable || false}
                            disabled={!isAdmin && pchMember !== currentUser}
                            onChange={(e) =>
                              commit("pch", {
                                id: `${pchMember}-${day}-${time}`,
                                memberId: pchMember,
                                day,
                                time,
                                unavailable: e.target.checked,
                                updatedAt: new Date().toISOString(),
                              })
                            }
                          />
                          <small>{count} livres</small>
                        </label>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
  const renderMaterials = () => {
    const current = data.files.find((f) => f.id === folder);
    const breadcrumbs: Row[] = [];
    let node = current;
    const seen = new Set();
    while (node && !seen.has(node.id)) {
      seen.add(node.id);
      breadcrumbs.unshift(node);
      node = data.files.find((f) => f.id === node!.parent);
    }
    const visible = data.files.filter((f) =>
      search
        ? f.name.toLowerCase().includes(search.toLowerCase())
        : f.parent === folder,
    );
    return (
      <>
        <div className="toolbar">
          <div className="search-input">
            <Search size={18} />
            <input
              aria-label="Buscar materiais"
              placeholder="Buscar arquivos e pastas…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="actions">
            {isAdmin && (
              <button
                className="btn subtle"
                onClick={() => formModal("folder")}
              >
                <Plus size={17} />
                Nova pasta
              </button>
            )}
            <label className="btn primary upload-button">
              <Upload size={17} />
              Enviar arquivo
              <input
                type="file"
                accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,.txt"
                multiple
                hidden
                onChange={async (e) => {
                  setBusy(true);
                  try {
                    const files = await readFiles(e.target.files);
                    for (const file of files) {
                      await commit("files", file);
                    }
                    message(
                      mode === "preview"
                        ? "Arquivos adicionados somente à prévia."
                        : "Arquivos enviados ao Drive.",
                    );
                  } catch (err) {
                    message((err as Error).message);
                  } finally {
                    e.target.value = "";
                    setBusy(false);
                  }
                }}
              />
            </label>
          </div>
        </div>
        <section className="panel material-browser">
          <div className="folder-breadcrumb">
            <button
              onClick={() => {
                setFolder("root");
                setSearch("");
              }}
            >
              <FolderOpen size={17} /> Materiais
            </button>
            {breadcrumbs.map((f) => (
              <span key={f.id}>
                <ChevronRight size={14} />
                <button
                  onClick={() => {
                    setFolder(f.id);
                    setSearch("");
                  }}
                >
                  {f.name}
                </button>
              </span>
            ))}
            {search && (
              <span>
                <ChevronRight size={14} />
                Resultados da busca
              </span>
            )}
            <small>{visible.length} itens</small>
          </div>
          {mode === "preview" && (
            <div className="drive-note">
              <Info size={15} /> Biblioteca ilustrativa. Os arquivos reais
              aparecerão após conectar a pasta autorizada do Drive.
            </div>
          )}
          <div className="file-grid">
            {visible.map((f) => (
              <div
                className={
                  "file-card " + (f.type === "folder" ? "folder-card" : "")
                }
                key={f.id}
              >
                <button
                  className="file-open"
                  onClick={() => {
                    if (f.type === "folder") {
                      setFolder(f.id);
                      setSearch("");
                    } else formModal("preview", f);
                  }}
                >
                  {f.type === "folder" ? (
                    <div className="big-folder">
                      <Folder size={54} fill="currentColor" strokeWidth={1} />
                    </div>
                  ) : (
                    <div className="big-file">
                      {f.mime?.startsWith("image/") ? (
                        <ImageIcon size={38} />
                      ) : (
                        <FileText size={38} />
                      )}
                    </div>
                  )}
                  <b>{f.name}</b>
                  <small>
                    {f.type === "folder"
                      ? data.files.filter((x) => x.parent === f.id).length +
                        " itens"
                      : f.mime?.includes("pdf")
                        ? "Documento PDF"
                        : f.mime?.includes("image")
                          ? "Imagem"
                          : "Documento"}
                  </small>
                </button>
                <div className="file-card-actions">
                  {f.type === "file" && (
                    <button
                      className="icon-button"
                      aria-label={"Baixar " + f.name}
                      onClick={() => downloadFile(f)}
                    >
                      <Download size={16} />
                    </button>
                  )}
                  {isAdmin && (
                    <button
                      className="icon-button"
                      aria-label={"Organizar " + f.name}
                      onClick={() => formModal("file-edit", f)}
                    >
                      <MoreHorizontal size={18} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          {!visible.length && (
            <Empty
              title={
                search
                  ? "Não encontramos esse material"
                  : "Uma pasta pronta para receber ideias"
              }
              body={
                search
                  ? "Tente outro nome na busca."
                  : "Adicione arquivos para começar a organizar os materiais."
              }
            />
          )}
        </section>
        <p className="hint">
          <ShieldCheck size={15} />A biblioteca usa somente as pastas
          autorizadas do T.I. Os anexos dos pedidos ficam separados.
        </p>
      </>
    );
  };
  const renderInventory = () => (
    <section className="panel">
      <div className="section-head">
        <div className="search-input">
          <Search size={18} />
          <input
            placeholder="Buscar nome ou SKU"
            aria-label="Buscar inventário"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {isAdmin && (
          <button
            className="btn primary"
            onClick={() => formModal("inventory")}
          >
            <Plus size={17} />
            Adicionar item
          </button>
        )}
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ITEM</th>
              <th>SKU</th>
              <th>QUANTIDADE</th>
              <th>FUNCIONAMENTO</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data.inventory
              .filter((i) =>
                (i.name + " " + i.sku)
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .map((i) => (
                <tr key={i.id}>
                  <td>
                    <b>{i.name}</b>
                  </td>
                  <td>
                    <code>{i.sku}</code>
                  </td>
                  <td>{i.quantity}</td>
                  <td>
                    <Badge
                      tone={
                        i.working === "Funcionando"
                          ? "green"
                          : i.working === "Não funciona"
                            ? "red"
                            : "gray"
                      }
                    >
                      {i.working}
                    </Badge>
                  </td>
                  <td>
                    {isAdmin && (
                      <button
                        className="icon-button"
                        onClick={() => formModal("inventory", i)}
                        aria-label={"Editar " + i.name}
                      >
                        <Pencil size={16} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {!data.inventory.length && (
        <Empty
          icon={Package}
          title="Vamos organizar o que temos?"
          body="Cadastre os equipamentos e as quantidades de materiais."
        />
      )}
    </section>
  );
  const renderPurchases = () => (
    <section className="panel">
      <div className="section-head">
        <div>
          <h2>Pedidos de compra</h2>
          <p>Acompanhe as necessidades da equipe.</p>
        </div>
        <button className="btn primary" onClick={() => formModal("purchase")}>
          <Plus size={17} />
          Novo pedido
        </button>
      </div>
      {!data.purchases.length ? (
        <Empty
          icon={ShoppingBag}
          title="Nenhum pedido de compra por aqui"
          body="Precisou de um material? Registre a quantidade e o motivo."
        >
          <button className="btn subtle" onClick={() => formModal("purchase")}>
            Solicitar material <Plus size={16} />
          </button>
        </Empty>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>MATERIAL</th>
                <th>QUANTIDADE</th>
                <th>SOLICITANTE</th>
                <th>SITUAÇÃO</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.purchases.map((p) => (
                <tr key={p.id}>
                  <td>
                    <b>{p.name}</b>
                    <small className="block">{p.justification}</small>
                  </td>
                  <td>{p.quantity}</td>
                  <td>{findName(p.authorId)}</td>
                  <td>
                    {isAdmin ? (
                      <select
                        aria-label={"Situação do pedido " + p.name}
                        value={p.status}
                        onChange={(e) =>
                          commit("purchases", { ...p, status: e.target.value })
                        }
                      >
                        {[
                          "Aguardando aprovação",
                          "Aprovado",
                          "Reprovado",
                          "Em compra",
                          "Recebido",
                        ].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    ) : (
                      <Badge
                        tone={p.status === "Recebido" ? "green" : "orange"}
                      >
                        {p.status}
                      </Badge>
                    )}
                  </td>
                  <td>
                    {(isAdmin || p.authorId === currentUser) && (
                      <button
                        className="icon-button"
                        aria-label={"Editar compra " + p.name}
                        onClick={() => formModal("purchase", p)}
                      >
                        <Pencil size={16} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
  const renderMembers = () => (
    <>
      <div className="toolbar">
        <div className="search-input">
          <Search size={18} />
          <input
            placeholder="Buscar integrante"
            aria-label="Buscar integrante"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {isAdmin && (
          <button className="btn primary" onClick={() => formModal("member")}>
            <Plus size={17} />
            Adicionar integrante
          </button>
        )}
      </div>
      <div className="member-grid">
        {data.members
          .filter((m) =>
            (m.name + " " + m.email + " " + (m.username || ""))
              .toLowerCase()
              .includes(search.toLowerCase()),
          )
          .map((m) => (
            <section className="panel member-card" key={m.id}>
              <div className="member-top">
                <Avatar photo={m.avatar} name={m.name} />
                <Badge tone={m.active ? "green" : "gray"}>
                  {m.active ? "Ativo" : "Inativo"}
                </Badge>
              </div>
              <h3>{m.name}</h3>
              <p>{m.email || "E-mail ainda não informado"}</p>
              <p className="member-username">Usuário: <b>{m.username || "Não configurado"}</b></p>
              <span className="role-label">{m.role}</span>
              <div className="member-bottom">
                <button
                  className="text-button"
                  onClick={() => formModal("participation", m)}
                >
                  <CalendarDays size={15} />
                  {
                    data.schedules.filter(
                      (s) =>
                        s.status === "Publicada" && s.members.includes(m.id),
                    ).length
                  }{" "}
                  datas na escala
                </button>
                {isAdmin && (
                  <button
                    className="icon-button"
                    aria-label={"Editar integrante " + m.name}
                    onClick={() => formModal("member", m)}
                  >
                    <Pencil size={16} />
                  </button>
                )}
              </div>
            </section>
          ))}
      </div>
    </>
  );
  const renderNotices = () => (
    <>
      <div className="toolbar">
        <div className="tabs">
          <button
            className={filter === "Todos" ? "active" : ""}
            onClick={() => setFilter("Todos")}
          >
            Todos os recados
          </button>
          <button
            className={filter === "Não lidos" ? "active" : ""}
            onClick={() => setFilter("Não lidos")}
          >
            Não lidos <span className="count">{unread}</span>
          </button>
        </div>
        {isAdmin && (
          <button className="btn primary" onClick={() => formModal("notice")}>
            <Plus size={17} />
            Novo comunicado
          </button>
        )}
      </div>
      <div className="notices-list">
        {data.notices
          .filter(
            (n) =>
              (isAdmin || n.audience !== "Administrador") &&
              (filter !== "Não lidos" || !n.read),
          )
          .map((n) => (
            <section
              className={"panel notice-card " + (!n.read ? "unread" : "")}
              key={n.id}
            >
              <span
                className={
                  "notice-symbol " +
                  (n.type === "Ocorrência" ? "orange" : "blue")
                }
              >
                <Bell size={21} />
              </span>
              <div>
                <div className="notice-heading">
                  <h3>{n.title}</h3>
                  <small>{fmt(n.date)}</small>
                </div>
                <p className="preserve">{n.body}</p>
                <div className="notice-meta">
                  <Badge tone={n.type === "Ocorrência" ? "orange" : "blue"}>
                    {n.type}
                  </Badge>
                  <small>{n.emailStatus || "Aviso interno"}</small>
                  {!n.read && (
                    <button
                      className="text-button"
                      onClick={() => commit("notices", { ...n, read: true })}
                    >
                      <CheckCheck size={15} />
                      Marcar como lido
                    </button>
                  )}
                  {n.checkId && (
                    <button
                      className="text-button"
                      onClick={() => {
                        setCheckDate(n.date);
                        setCheckTab("fill");
                        go("check");
                      }}
                    >
                      Abrir Check <ArrowRight size={15} />
                    </button>
                  )}
                  {n.requestId && data.requests.some(request => request.id === n.requestId) && (
                    <button className="text-button" onClick={() => formModal("request-detail", data.requests.find(request => request.id === n.requestId))}>
                      Abrir solicitação <ArrowRight size={15} />
                    </button>
                  )}
                </div>
              </div>
            </section>
          ))}
      </div>
      {!data.notices.filter(
        (n) =>
          (isAdmin || n.audience !== "Administrador") &&
          (filter !== "Não lidos" || !n.read),
      ).length && (
        <section className="panel">
          <Empty
            icon={CheckCheck}
            title="Tudo em dia por aqui"
            body="Os próximos comunicados aparecerão neste espaço."
          />
        </section>
      )}
    </>
  );
  const renderCalendar = () => {
    const [year, m] = month.split("-").map(Number);
    const first = new Date(year, m - 1, 1).getDay();
    const total = new Date(year, m, 0).getDate();
    return (
      <>
        <div className="toolbar">
          <Badge tone="blue">
            {mode === "preview"
              ? "Programação ilustrativa"
              : "Leitura da planilha do Kids"}
          </Badge>
          <input
            aria-label="Mês do calendário"
            type="month"
            value={month}
            onChange={(e) => { if (/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)) setMonth(e.target.value); }}
          />
        </div>
        {calendarWarning && <p className="error-box" role="alert">{calendarWarning}</p>}
        <div className="calendar-layout">
          <section className="panel calendar">
            <div className="section-head">
              <h2>{fmt(month + "-01", { month: "long", year: "numeric" })}</h2>
              <CalendarDays size={21} />
            </div>
            <div className="calendar-grid">
              {["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"].map((x) => (
                <div className="weekday" key={x}>
                  {x}
                </div>
              ))}
              {Array.from({ length: first }, (_, i) => (
                <div className="calendar-day blank" key={"blank" + i} />
              ))}
              {Array.from({ length: total }, (_, i) => {
                const date = month + "-" + String(i + 1).padStart(2, "0");
                const events = data.events.filter((e) => e.date === date);
                return (
                  <div
                    className={
                      "calendar-day " + (date === today ? "today" : "")
                    }
                    key={date}
                  >
                    <b>{i + 1}</b>
                    {events.map((event) => (
                      <button
                        key={event.id}
                        className={event.ti ? "event orange" : "event"}
                        onClick={() => formModal("event", event)}
                      >
                        {event.title}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          </section>
          <aside className="panel calendar-agenda">
            <div className="section-head">
              <h2>Neste mês</h2>
            </div>
            {data.events
              .filter((e) => e.date.startsWith(month))
              .map((e) => (
                <button
                  className="agenda-row"
                  key={e.id}
                  onClick={() => formModal("event", e)}
                >
                  <span>
                    <b>{fmt(e.date, { day: "2-digit" })}</b>
                    <small>{fmt(e.date, { month: "short" })}</small>
                  </span>
                  <span>
                    <strong>{e.title}</strong>
                    <small>
                      {e.time || "Horário a confirmar"}
                      {e.ti ? " · Participação do T.I." : ""}
                    </small>
                  </span>
                </button>
              ))}
            {!data.events.some((e) => e.date.startsWith(month)) && (
              <p className="muted pad">Nenhum evento neste mês.</p>
            )}
            <div className="panel-bottom">
              <Info size={16} />O calendário é consultado aqui e mantido na
              planilha original.
            </div>
          </aside>
        </div>
      </>
    );
  };
  const renderCredentials = () => (
    <VaultPanel entries={data.vault} isAdmin={isAdmin} onEdit={row => formModal("vault", row)} onMessage={message} onReveal={async id => {
      if (mode === "preview") {
        const password = previewVaultPasswords.current.get(id);
        if (password === undefined) throw new Error("Cadastre uma senha de teste nesta sessão para exibi-la.");
        return password;
      }
      const response = await fetch("/api/vault", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      const result = await response.json();
      if (response.status === 401) setLogin(true);
      if (!response.ok || result.error) throw new Error(result.error || "Não foi possível consultar a senha.");
      return result.password;
    }} />
  );
  const renderSettings = () =>
    !isAdmin ? (
      <section className="panel">
        <Empty
          icon={ShieldCheck}
          title="Área da administração"
          body="Somente o administrador pode alterar estas configurações."
        />
      </section>
    ) : (
      <div className="settings-grid">
        <section className="panel">
          <div className="section-head">
            <div>
              <h2>Identidade e acessos</h2>
              <p>Informações gerais da Central T.I.</p>
            </div>
            <Settings size={21} />
          </div>
          <form
            className="form-body"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (
                await commit("settings", {
                  ...config,
                  name: formValue(f, "name"),
                  adminEmail: formValue(f, "adminEmail"),
                })
              ) {
                message("Configurações salvas.");
              }
            }}
          >
            <Field label="Nome da plataforma">
              <input
                name="name"
                defaultValue={config.name || "Central T.I."}
                required
              />
            </Field>
            <Field
              label="E-mail do administrador"
              hint="Destino dos alertas de falhas encontrados nos Checks."
            >
              <input
                name="adminEmail"
                type="email"
                defaultValue={config.adminEmail || ""}
                placeholder="Seu e-mail"
              />
            </Field>
            <button className="btn primary">
              <Save size={17} />
              Salvar configurações
            </button>
          </form>
        </section>
        <section className="panel">
          <div className="section-head">
            <div>
              <h2>Conexões</h2>
              <p>Status das integrações.</p>
            </div>
            <ShieldCheck size={21} />
          </div>
          {[
            {
              name: "Google Sheets",
              body: "Dados operacionais, escalas e Checks.",
            },
            {
              name: "Google Drive",
              body: MATERIALS_LIBRARY_ENABLED ? "Materiais, solicitações e evidências." : "Anexos de solicitações e evidências dos Checks.",
            },
            { name: "E-mail", body: "Alertas e comunicados à equipe." },
            {
              name: "Calendário do Kids",
              body: "Somente leitura da planilha existente.",
            },
          ].map((x) => (
            <div className="integration-row" key={x.name}>
              <span className="integration-logo">
                {x.name === "Google Drive" ? (
                  <FolderOpen size={22} />
                ) : x.name === "E-mail" ? (
                  <Mail size={22} />
                ) : (
                  <CalendarDays size={22} />
                )}
              </span>
              <span>
                <b>{x.name}</b>
                <small>{x.body}</small>
              </span>
              <Badge tone={connected ? "green" : "gray"}>
                {connected ? "Configurado" : "A conectar"}
              </Badge>
            </div>
          ))}
          <div className="pad">
            <p className="hint">
              As conexões são configuradas com segurança no servidor. O guia de
              implantação acompanha o código do projeto.
            </p>
            {connected && (
              <button
                className="btn subtle"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await reload();
                    message("Dados atualizados.");
                  } catch (e) {
                    message((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <RefreshCw size={16} />
                Atualizar conexão
              </button>
            )}
          </div>
        </section>
        <section className="panel">
          <div className="section-head">
            <div>
              <h2>Classes e links</h2>
              <p>Um link de solicitação para cada sala.</p>
            </div>
            <button className="btn subtle" onClick={() => formModal("class")}>
              <Plus size={16} />
              Classe
            </button>
          </div>
          {data.classes.map((c) => (
            <div className="class-row" key={c.id}>
              <b>{c.name}</b>
              <button
                className="text-button"
                onClick={() => formModal("class-link", c)}
              >
                <ExternalLink size={16} />
                Link e QR Code
              </button>
              <button
                className="icon-button"
                onClick={() => formModal("class", c)}
                aria-label={"Editar classe " + c.name}
              >
                <Pencil size={15} />
              </button>
            </div>
          ))}
          <div className="pad">
            <a
              className="btn subtle"
              href="/?publico=1"
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir formulário geral <ArrowUpRight size={16} />
            </a>
          </div>
        </section>
        <section className="panel">
          <div className="section-head">
            <div>
              <h2>Histórico de alterações</h2>
              <p>O que mudou, quando e por quem.</p>
            </div>
            <Clock3 size={21} />
          </div>
          <div className="audit-list">
            {data.audit.slice(0, 15).map((a) => (
              <div key={a.id}>
                <span className="soft-dot" />
                <span>
                  <b>{a.action}</b>
                  <small>
                    {a.actor} ·{" "}
                    {new Date(a.date).toLocaleString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                    })}
                  </small>
                </span>
              </div>
            ))}
            {!data.audit.length && (
              <p className="muted">As próximas alterações aparecerão aqui.</p>
            )}
          </div>
        </section>
      </div>
    );
  const renderModal = () => {
    if (!modal) return null;
    const r = modal.row;
    const close = () => closeModal();
    const titles: Record<string, string> = {
      request: "Nova solicitação",
      inventory: r ? "Editar item" : "Novo item",
      purchase: r ? "Editar pedido de compra" : "Novo pedido de compra",
      member: r ? "Editar integrante" : "Novo integrante",
      vault: r ? "Editar credencial" : "Nova credencial",
      notice: "Novo comunicado",
      folder: "Nova pasta",
      "file-edit": "Organizar material",
      class: r ? "Editar classe" : "Nova classe",
    };
    if (modal.kind === "request")
      return (
        <Modal title="Solicitar ao T.I." close={close}>
          {requestForm()}
        </Modal>
      );
    if (modal.kind === "my-profile") return <Modal title="Configurar perfil" close={close}><ProfileForm member={user} onSave={saveProfile} onCancel={close} /></Modal>;
    if (titles[modal.kind])
      return (
        <Modal title={titles[modal.kind]} close={close}>
          <form className="form-body" onSubmit={saveForm}>
            {modal.kind === "vault" && <>
              <Field label="Nome"><input name="name" required maxLength={120} defaultValue={r?.name || ""} placeholder="Ex.: Wi-Fi da sala" autoComplete="off" /></Field>
              <SecretInput required={!r} />
            </>}
            {modal.kind === "inventory" && (
              <>
                <Field label="Nome do equipamento ou material">
                  <input
                    name="name"
                    required
                    defaultValue={r?.name}
                    maxLength={160}
                  />
                </Field>
                <div className="form-grid">
                  <Field label="SKU">
                    <input
                      name="sku"
                      required
                      defaultValue={r?.sku}
                      maxLength={50}
                    />
                  </Field>
                  <Field label="Quantidade">
                    <input
                      name="quantity"
                      type="number"
                      min="0"
                      max="100000"
                      required
                      defaultValue={r?.quantity ?? 1}
                    />
                  </Field>
                </div>
                <Field label="Funcionamento">
                  <select
                    name="working"
                    defaultValue={r?.working || "Funcionando"}
                  >
                    <option>Funcionando</option>
                    <option>Não funciona</option>
                    <option>Não se aplica</option>
                  </select>
                </Field>
              </>
            )}
            {modal.kind === "purchase" && (
              <>
                <Field label="Material">
                  <input
                    name="name"
                    required
                    defaultValue={r?.name}
                    maxLength={160}
                  />
                </Field>
                <Field label="Quantidade">
                  <input
                    name="quantity"
                    type="number"
                    min="1"
                    max="100000"
                    required
                    defaultValue={r?.quantity ?? 1}
                  />
                </Field>
                <Field label="Justificativa">
                  <textarea
                    name="justification"
                    required
                    rows={4}
                    maxLength={3000}
                    defaultValue={r?.justification}
                    placeholder="Por que precisamos desse material?"
                  />
                </Field>
              </>
            )}
            {modal.kind === "member" && (
              <>
                <Field label="Nome">
                  <input
                    name="name"
                    required
                    defaultValue={r?.name}
                    maxLength={120}
                  />
                </Field>
                <Field label="E-mail para avisos (opcional)">
                  <input
                    name="email"
                    type="email"
                    defaultValue={r?.email}
                    maxLength={180}
                  />
                </Field>
                <Field label="Usuário" hint="3 a 40 caracteres: letras sem acentos, números, ponto, hífen ou sublinhado.">
                  <input name="username" required minLength={3} maxLength={40} autoComplete="off" autoCapitalize="none" spellCheck={false} pattern={"[A-Za-z0-9][A-Za-z0-9._\\-]{2,39}"} defaultValue={r?.username || ""} />
                </Field>
                <Field label={r ? "Nova senha" : "Senha"} hint={mode === "preview" ? "Use uma senha fictícia. Na prévia, ela fica apenas nesta sessão e não é salva no navegador." : r ? "Deixe em branco para manter a senha atual. Mínimo de 8 caracteres." : "Mínimo de 8 caracteres."}>
                  <input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required={!r || (mode === "live" && !r.hasPassword)} />
                </Field>
                {r && isAdmin && (
                  <div className="credential-consult">
                    <button type="button" className="btn subtle" disabled={busy || (mode === "live" && !r.hasPassword)} onClick={async () => {
                      setBusy(true);
                      try {
                        if (mode === "preview") {
                          const password = previewPasswords.current.get(r.id);
                          if (!password) throw new Error("Não há senha de teste nesta sessão. Cadastre uma senha fictícia e salve primeiro.");
                          setRevealedPassword(password);
                        } else {
                          const response = await fetch("/api/auth/credentials", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ memberId: r.id }) });
                          const result = await response.json();
                          if (!response.ok || result.error) throw new Error(result.error || "Não foi possível consultar a senha.");
                          setRevealedPassword(result.password);
                        }
                      } catch (err) { message((err as Error).message); }
                      finally { setBusy(false); }
                    }}><KeyRound size={16} /> Consultar senha atual</button>
                    {revealedPassword && (
                      <Field label="Senha cadastrada">
                        <input type="text" value={revealedPassword} readOnly autoComplete="off" />
                        <button type="button" className="text-button" onClick={() => setRevealedPassword("")}>Ocultar senha</button>
                      </Field>
                    )}
                  </div>
                )}
                <Field label="Permissão">
                  <select name="role" defaultValue={r?.role || "Integrante"}>
                    <option>Integrante</option>
                    <option>Administrador</option>
                    <option>Coordenação</option>
                  </select>
                </Field>
                <label className="checkbox-line">
                  <input
                    type="checkbox"
                    name="active"
                    defaultChecked={r?.active ?? true}
                  />
                  Integrante ativo
                </label>
              </>
            )}
            {modal.kind === "notice" && (
              <>
                <Field label="Título">
                  <input name="title" required maxLength={180} />
                </Field>
                <Field label="Mensagem">
                  <textarea name="body" required rows={5} maxLength={4000} />
                </Field>
                <Field label="Destinatários">
                  <select name="audience">
                    <option>Todos</option>
                    <option>Administrador</option>
                  </select>
                </Field>
                <label className="checkbox-line">
                  <input name="sendEmail" type="checkbox" />
                  Enviar também por e-mail
                </label>
                {mode === "preview" && (
                  <p className="hint">
                    Nenhum e-mail será enviado nesta prévia.
                  </p>
                )}
              </>
            )}
            {(modal.kind === "folder" ||
              modal.kind === "file-edit" ||
              modal.kind === "class") && (
              <Field label="Nome">
                <input
                  name="name"
                  required
                  defaultValue={r?.name}
                  maxLength={160}
                />
              </Field>
            )}
            {modal.kind === "file-edit" && (
              <Field label="Mover para">
                <select name="parent" defaultValue={r?.parent || "root"}>
                  <option value="root">Materiais (pasta principal)</option>
                  {data.files
                    .filter((f) => f.type === "folder" && f.id !== r?.id)
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                </select>
              </Field>
            )}
            <footer className="form-footer">
              <button type="button" className="btn subtle" onClick={close}>
                Cancelar
              </button>
              <button className="btn primary" disabled={busy} type="submit">
                {busy ? (
                  <Loader2 className="spin" size={16} />
                ) : (
                  <Save size={16} />
                )}
                Salvar
              </button>
            </footer>
          </form>
        </Modal>
      );
    if (modal.kind === "request-detail")
      return (
        <Modal title={r!.title} close={close}>
          <div className="form-body">
            <div className="detail-grid">
              <span>
                Professor<b>{r!.teacher}</b>
              </span>
              <span>
                Classe
                <b>{data.classes.find((c) => c.id === r!.classId)?.name}</b>
              </span>
              <span>
                Quantidade
                <b>
                  {r!.copies} cópias · {r!.color}
                </b>
              </span>
              <span>
                Data necessária
                <b>
                  {fmt(r!.date, {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  })}
                </b>
              </span>
              <span>
                Tipo de papel<b>{r!.paper === "Outro" && r!.paperOther ? "Outro: " + r!.paperOther : r!.paper}</b>
              </span>
              <span>
                Protocolo<b>{r!.id}</b>
              </span>
              {r!.printAcknowledged && (
                <span>Ciência do aviso de impressão<b>Confirmada</b></span>
              )}
            </div>
            {r!.notes && <div className="info-box">{r!.notes}</div>}
            <Field label="Prioridade">
              <select
                value={r!.priority || "Normal"}
                onChange={async (e) => {
                  const row = { ...r!, priority: e.target.value };
                  if (await commit("requests", { id: r!.id, priority: row.priority }))
                    setModal({ kind: "request-detail", row });
                }}
              >
                <option>Normal</option>
                <option>Alta</option>
                <option>Urgente</option>
              </select>
            </Field>
            <h3>Arquivos anexados</h3>
            {requestAttachmentReason(r!) && <p className="hint">{requestAttachmentReason(r!)}. Os anexos não estão mais disponíveis.</p>}
            {r!.files?.length ? (
              r!.files.map((file: Row) => (
                file.deletedAt || file.previewOnly || requestAttachmentReason(r!) ? (
                  <div className="attached full" key={file.id}><FileText size={18} /> {file.name} <small>{file.previewOnly ? "Arquivo de teste" : "Anexo excluído"}</small></div>
                ) : <button
                  className="attached full"
                  key={file.id}
                  onClick={() => formModal("preview", file)}
                >
                  <FileText size={18} />
                  {file.name}
                  <ExternalLink size={15} />
                </button>
              ))
            ) : (
              <p className="muted">Nenhum arquivo anexado.</p>
            )}
            <Field label="Status do pedido">
              <select
                value={r!.status}
                onChange={async (e) => {
                  if (e.target.value === "Cancelada" && r!.files?.some((file: Row) => !file.deletedAt)
                    && !window.confirm("Cancelar este pedido e excluir definitivamente os anexos?")) return;
                  const row = { ...r!, status: e.target.value };
                  if (await commit("requests", { id: r!.id, status: row.status })) {
                    setModal({ kind: "request-detail", row });
                    message("Status atualizado.");
                  }
                }}
              >
                {["Pendente", "Em preparação", "Concluída", "Cancelada"].map(
                  (s) => (
                    <option key={s}>{s}</option>
                  ),
                )}
              </select>
            </Field>
          </div>
        </Modal>
      );
    if (modal.kind === "schedule")
      return (
        <Modal title={"Equipe de " + fmt(r!.date)} close={close}>
          <form
            className="form-body"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const members = f.getAll("members").map(String);
              if (!members.length) {
                message("Selecione pelo menos um integrante disponível.");
                return;
              }
              setScheduleDraft((current) =>
                (current || sundays(month).map(date => ({
                  id: "s-" + date, date,
                  members: data.schedules.find(s => s.date === date)?.members || [],
                  status: "Rascunho",
                }))).map((x) =>
                  x.date === r!.date
                    ? {
                        ...x,
                        members,
                        status: "Rascunho",
                        warning:
                          members.length < 2
                            ? "Apenas um integrante nesta escala."
                            : "",
                      }
                    : x,
                ),
              );
              close();
              message("Equipe salva no rascunho. Publique a escala completa quando terminar.");
            }}
          >
            <p className="muted">
              Selecione os integrantes disponíveis para este domingo.
            </p>
            {data.members
              .filter((m) => m.active)
              .map((m) => {
                const available = data.availability.some(
                  (a) =>
                    a.memberId === m.id && a.date === r!.date && a.available,
                );
                return (
                  <label className="presence" key={m.id}>
                    <input
                      name="members"
                      type="checkbox"
                      value={m.id}
                      defaultChecked={r!.members.includes(m.id)}
                      disabled={!available}
                    />
                    <Avatar photo={m.avatar} name={m.name} small />
                    <span>
                      <b>{m.name}</b>
                      <small>
                        {available
                          ? "Disponível"
                          : "Não informou disponibilidade"}
                      </small>
                    </span>
                  </label>
                );
              })}
            <footer className="form-footer">
              <button className="btn primary" type="submit">
                <Check size={17} />
                Salvar no rascunho
              </button>
            </footer>
          </form>
        </Modal>
      );
    if (modal.kind === "participation")
      return (
        <Modal title={"Participação de " + r!.name} close={close}>
          <div className="form-body">
            <p className="muted">
              Datas em escalas publicadas. A confirmação de presença está no
              Check.
            </p>
            {data.schedules
              .filter(
                (s) => s.status === "Publicada" && s.members.includes(r!.id),
              )
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((s) => {
                const c = data.checks.find((c) => c.date === s.date);
                return (
                  <div className="participation-row" key={s.id}>
                    <CalendarDays size={18} />
                    <b>
                      {fmt(s.date, {
                        day: "2-digit",
                        month: "long",
                        year: "numeric",
                      })}
                    </b>
                    <Badge
                      tone={
                        c
                          ? c.present.includes(r!.id)
                            ? "green"
                            : "red"
                          : "gray"
                      }
                    >
                      {c
                        ? c.present.includes(r!.id)
                          ? "Presente"
                          : "Ausente"
                        : "Presença não registrada"}
                    </Badge>
                  </div>
                );
              })}
          </div>
        </Modal>
      );
    if (modal.kind === "notice-detail")
      return (
        <Modal title={r!.title} close={close}>
          <div className="form-body">
            <p className="preserve">{r!.body}</p>
            <small className="muted">
              {fmt(r!.date)} · {r!.emailStatus}
            </small>
            <footer className="form-footer">
              <button
                className="btn primary"
                onClick={async () => {
                  await commit("notices", { ...r!, read: true });
                  close();
                }}
              >
                <CheckCheck size={17} />
                Marcar como lido
              </button>
            </footer>
          </div>
        </Modal>
      );
    if (modal.kind === "event")
      return (
        <Modal title={r!.title} close={close}>
          <div className="form-body">
            <Badge tone="blue">
              {fmt(r!.date, { day: "2-digit", month: "long", year: "numeric" })}{" "}
              · {r!.time || "A confirmar"}
            </Badge>
            <p>{r!.description}</p>
            {r!.ti && (
              <div className="info-box">
                <Users size={19} />
                Este evento tem participação do T.I.
              </div>
            )}
          </div>
        </Modal>
      );
    if (modal.kind === "class-link") {
      const link =
        typeof window === "undefined"
          ? ""
          : window.location.origin + classRequestPath(r!, data.classes);
      return (
        <Modal title={"Link da classe · " + r!.name} close={close}>
          <div className="form-body">
            <p>
              Este link já identifica a classe no formulário de solicitação.
            </p>
            <input readOnly value={link} aria-label="Link da classe" />
            <div className="actions">
              <button
                className="btn primary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link);
                    message("Link copiado.");
                  } catch {
                    message("Selecione e copie o link acima.");
                  }
                }}
              >
                <Copy size={17} />
                Copiar link
              </button>
              <button
                className="btn subtle"
                onClick={async () => {
                  try {
                    const { default: QRCode } = await import("qrcode");
                    const url = await QRCode.toDataURL(link, {
                      width: 900,
                      margin: 3,
                      color: { dark: "#173a72", light: "#ffffff" },
                    });
                    downloadFile({
                      id: "qr",
                      name: "QR-" + r!.name + ".png",
                      url,
                    });
                  } catch {
                    message("Não foi possível gerar o QR Code.");
                  }
                }}
              >
                <Download size={17} />
                Baixar QR Code
              </button>
            </div>
            <small className="muted">
              O professor não precisa entrar na plataforma para solicitar.
            </small>
          </div>
        </Modal>
      );
    }
    if (modal.kind === "preview")
      return (
        <Modal title={r!.name} close={close} wide>
          <div className="file-preview">
            {r!.mime?.startsWith("image/") ? (
              <img alt={r!.name} src={r!.url || "/assets/maranata-kids.png"} />
            ) : r!.content ? (
              <pre>{r!.content}</pre>
            ) : r!.mime === "application/pdf" ? (
              <iframe title={r!.name} src={r!.url} />
            ) : r!.previewUrl ? (
              <iframe title={r!.name} src={r!.previewUrl} />
            ) : (
              <Empty
                icon={FileText}
                title="Arquivo disponível para download"
                body="Baixe este documento para abrir em um aplicativo compatível."
              />
            )}
          </div>
          <footer className="form-footer">
            <button className="btn primary" onClick={() => downloadFile(r!)}>
              <Download size={17} />
              Baixar arquivo
            </button>
            {r!.driveUrl && (
              <a
                href={r!.driveUrl}
                className="btn subtle"
                target="_blank"
                rel="noopener noreferrer"
              >
                Abrir no Drive <ExternalLink size={17} />
              </a>
            )}
          </footer>
        </Modal>
      );
    return null;
  };
  if (login && !publicView)
    return <LoginForm message={loginError} onSuccess={async () => { await reload(); setLogin(false); setLoginError(""); }} />;
  if (!loaded)
    return (
      <main className="loading">
        <img src="/assets/maranata-kids.png" alt="Maranata Kids Campo Grande" />
        <Loader2 size={24} className="spin" />
        <p>Carregando…</p>
      </main>
    );
  if (publicView)
    return (
      <main className="public-page">
        <header className="public-header">
          <img
            src="/assets/maranata-kids.png"
            alt="Maranata Kids Campo Grande"
          />
          <span>
            Central T.I. <b>Pedido dos professores</b>
          </span>
        </header>
        <section className="public-intro">
          <h1>Solicitação ao T.I.</h1>
          <p>
            Informe a classe, os materiais ou impressões, as quantidades e a data necessária.
          </p>
        </section>
        <section className="panel public-form">
          {protocol ? (
            <div className="success">
              <CheckCircle2 size={52} />
              <h2>Pedido recebido!</h2>
              <p>Guarde seu protocolo para consultar com a equipe do T.I.</p>
              <strong>{protocol}</strong>
              {mode === "preview" && (
                <p className="preview-note">
                  Este é um protocolo de teste, salvo somente neste navegador.
                </p>
              )}
              <button className="btn primary" onClick={() => setProtocol("")}>
                Fazer outro pedido <Plus size={17} />
              </button>
            </div>
          ) : (
            <>
              <div className="section-head">
                <div>
                  <h2>Solicitação ao T.I.</h2>
                  <p>Preencha os detalhes do seu pedido.</p>
                </div>
                <Printer size={24} />
              </div>
              {requestForm()}
            </>
          )}
        </section>
        <footer className="public-footer">
          Central T.I. · Maranata Kids Campo Grande · v{APP_VERSION}
        </footer>
        {toast && (
          <div className="toast" role="status">
            <Info size={20} />
            {toast}
          </div>
        )}
      </main>
    );
  const renderers: Record<NavId, () => ReactNode> = {
    dashboard: renderDashboard,
    check: renderCheck,
    requests: renderRequests,
    schedules: renderSchedules,
    pch: renderPCH,
    // Tela preservada, sem acesso enquanto a Biblioteca estiver pausada.
    materials: () => MATERIALS_LIBRARY_ENABLED ? renderMaterials() : null,
    calendar: renderCalendar,
    inventory: renderInventory,
    purchases: renderPurchases,
    credentials: renderCredentials,
    members: renderMembers,
    notices: renderNotices,
    settings: renderSettings,
  };
  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">
        Pular para o conteúdo
      </a>
      <header className="kids-header">
        <div className="kids-header-inner">
          <button className="kids-brand" aria-label="Ir para a visão geral" onClick={() => go("dashboard")}>
            <span className="kids-logo">
              <img src="/assets/maranata-kids.png" alt="Maranata Kids Campo Grande" />
            </span>
            <span className="kids-brand-text">
              <span>Central <b>T.I.</b></span>
              <small>Maranata Kids · Campo Grande</small>
            </span>
          </button>
          <div className="kids-header-actions">
            <span className="kids-date">
              <CalendarDays size={17} />
              {fmt(today, { day: "2-digit", month: "long" })}
            </span>
            <button
              className="kids-notification"
              aria-label={"Notificações: " + unread + " não lidas"}
              onClick={() => go("notices")}
            >
              <Bell size={21} />
              {unread > 0 && <span>{unread}</span>}
            </button>
            <UserMenu name={user?.name || "Integrante"} role={isAdmin ? "Administrador" : "Equipe T.I."} photo={user?.avatar}
              onProfile={() => formModal("my-profile")}
              onLogout={() => { if (mode === "preview") window.location.reload(); else fetch("/api/auth/logout", { method: "POST" }).then(() => window.location.reload()); }}
              onPreview={mode === "preview" ? () => formModal("profile") : undefined}
            />
          </div>
        </div>
      </header>
      <div className="kids-navigation">
        <div className="kids-navigation-inner">
          <nav className="kids-primary-nav" aria-label="Menu principal">
            {nav.filter((n) => n.group !== "GESTÃO" && (n.id !== "materials" || MATERIALS_LIBRARY_ENABLED)).map((n) => (
              <button
                key={n.id}
                className={"kids-nav-item " + (navId === n.id ? "active" : "")}
                aria-current={navId === n.id ? "page" : undefined}
                onClick={() => go(n.id)}
              >
                <n.icon size={18} strokeWidth={2} />
                <span>{n.id === "calendar" ? "Calendário" : n.label}</span>
                {n.id === "requests" && openRequests.length > 0 && <span className="kids-nav-count">{openRequests.length}</span>}
              </button>
            ))}
          </nav>
          <div className="kids-management" ref={managementRef}>
            <button
              className={"kids-nav-item management-trigger " + (nav.find((n) => n.id === navId)?.group === "GESTÃO" ? "active" : "")}
              aria-expanded={managementOpen}
              aria-controls="management-navigation"
              onClick={() => setManagementOpen(!managementOpen)}
            >
              <Settings size={18} /> Gestão <ChevronDown size={14} />
            </button>
            {managementOpen && (
              <nav className="kids-management-menu" id="management-navigation" aria-label="Gestão">
                {nav.filter((n) => n.group === "GESTÃO" && (n.id !== "settings" || isAdmin)).map((n) => (
                  <button
                    key={n.id}
                    className={navId === n.id ? "active" : ""}
                    aria-current={navId === n.id ? "page" : undefined}
                    onClick={() => go(n.id)}
                  >
                    <n.icon size={18} /> {n.label}
                    {n.id === "notices" && unread > 0 && <span className="kids-nav-count">{unread}</span>}
                  </button>
                ))}
              </nav>
            )}
          </div>
        </div>
      </div>
      <div className="main-shell">
        <main id="main" className="main-content">
          <div className="page-heading">
            <div>
              <span className="page-kicker"><span /> CENTRAL T.I.</span>
              <h1>{nav.find((n) => n.id === navId)?.label}</h1>
              <p>{descriptions[navId]}</p>
            </div>
            {navId === "dashboard" && (
              <button
                className="btn subtle"
                onClick={() => {
                  window.open("/?publico=1", "_blank", "noopener");
                }}
              >
                <ArrowUpRight size={17} />
                Formulário dos professores
              </button>
            )}
          </div>
          {mode === "preview" && (
            <div className="preview-banner">
              <span>
                <span className="preview-dot" />
                <b>Prévia da Central</b>
                <span className="preview-desktop">
                  {" "}
                  · Dados ilustrativos. Alterações salvas neste navegador.
                </span>
              </span>
              <button onClick={() => formModal("profile")}>
                Testar perfis <ChevronRight size={14} />
              </button>
            </div>
          )}
          {renderers[navId]()}
        </main>
        <footer className="app-footer">
          <span>
            Central T.I. <span className="footer-cross">✦</span> Maranata Kids
            Campo Grande · v{APP_VERSION}
          </span>
        </footer>
      </div>
      {modal?.kind === "profile" ? (
        <Modal title="Explorar a prévia" close={() => setModal(null)}>
          <div className="form-body">
            <p className="muted">
              Os perfis abaixo são apenas para testar os fluxos com dados de
              exemplo.
            </p>
            <Field label="Integrante">
              <select
                value={currentUser}
                onChange={(e) => {
                  setCurrentUser(e.target.value);
                  setPchMember(e.target.value);
                }}
              >
                {data.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Visualizar como">
              <select
                value={previewRole}
                onChange={(e) => setPreviewRole(e.target.value)}
              >
                <option>Administrador</option>
                <option>Integrante</option>
              </select>
            </Field>
            <button
              className="btn primary"
              onClick={() => {
                setModal(null);
                if (navId === "settings") go("dashboard");
              }}
            >
              Explorar Central <ArrowRight size={17} />
            </button>
            <p className="hint">
              No ambiente conectado, as permissões são validadas no servidor.
            </p>
          </div>
        </Modal>
      ) : (
        renderModal()
      )}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={20} />
          <span>{toast}</span>
          <button aria-label="Fechar aviso" onClick={() => setToast("")}>
            <X size={16} />
          </button>
        </div>
      )}
      {busy && (
        <div className="busy-indicator">
          <Loader2 className="spin" size={15} />
          Salvando…
        </div>
      )}
    </div>
  );
}
