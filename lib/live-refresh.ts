type RefreshOptions = {
  refresh: (signal: AbortSignal) => Promise<void>;
  canRefresh: () => boolean;
  onError: () => void;
};
type RefreshEnvironment = {
  document: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;
  window: Pick<Window, "addEventListener" | "removeEventListener">;
  navigator: Pick<Navigator, "onLine">;
};

// One request at a time, only while the page is visible. Never holds a server connection open.
export function startLiveRefresh(options: RefreshOptions, environment: RefreshEnvironment = { document, window, navigator }) {
  let stopped = false;
  let running = false;
  let lastAttempt = -Infinity;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  const visible = () => !environment.document.hidden && environment.navigator.onLine;
  const schedule = (delay = 30000) => {
    clearTimeout(timer);
    if (!stopped && visible()) timer = setTimeout(() => { void run(); }, delay);
  };
  async function run() {
    if (stopped || running || !visible()) return;
    if (!options.canRefresh() || Date.now() - lastAttempt < 5000) { schedule(5000); return; }
    running = true;
    lastAttempt = Date.now();
    controller = new AbortController();
    const timeout = setTimeout(() => controller?.abort(), 25000);
    try {
      await options.refresh(controller.signal);
      failures = 0;
    } catch {
      if (!stopped) { failures++; options.onError(); }
    } finally {
      clearTimeout(timeout);
      controller = undefined;
      running = false;
      schedule(Math.min(120000, 30000 * 2 ** failures));
    }
  }
  const resume = () => {
    if (!visible()) { clearTimeout(timer); return; }
    clearTimeout(timer);
    void run();
  };
  environment.document.addEventListener("visibilitychange", resume);
  for (const event of ["focus", "online", "offline"]) environment.window.addEventListener(event, resume);
  void run();
  return () => {
    stopped = true;
    clearTimeout(timer);
    controller?.abort();
    environment.document.removeEventListener("visibilitychange", resume);
    for (const event of ["focus", "online", "offline"]) environment.window.removeEventListener(event, resume);
  };
}
