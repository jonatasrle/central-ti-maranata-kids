// Usado exclusivamente pelas rotas do servidor. Nenhuma credencial vai para o navegador.
let accessToken = null;
let refreshing = null;
export class GoogleApiError extends Error {
    constructor(status, reason = "") { super("Não foi possível acessar a integração Google."); this.status = status; this.reason = reason; this.code = status === 429 ? 429 : 503; }
}
export function googleConfigured(env = process.env) {
    return ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN", "GOOGLE_SPREADSHEET_ID", "GOOGLE_ATTACHMENTS_FOLDER_ID", "CENTRAL_PASSWORD_KEY"].every(k => !!env[k]);
}
export async function getAccessToken() {
    if (accessToken && accessToken.expires > Date.now() + 60000)
        return accessToken.value;
    if (!refreshing)
        refreshing = (async () => {
            const response = await fetch("https://oauth2.googleapis.com/token", {
                method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID || "", client_secret: process.env.GOOGLE_CLIENT_SECRET || "", refresh_token: process.env.GOOGLE_REFRESH_TOKEN || "", grant_type: "refresh_token" }),
                cache: "no-store", signal: AbortSignal.timeout(10000),
            });
            const result = await response.json();
            if (!response.ok || !result.access_token)
                throw new GoogleApiError(503);
            const profileResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", { headers: { Authorization: "Bearer " + result.access_token }, cache: "no-store", signal: AbortSignal.timeout(10000) });
            const profile = await profileResponse.json();
            if (!profileResponse.ok || profile.email !== (process.env.GOOGLE_ACCOUNT_EMAIL || "ti.mkidscg@gmail.com") || profile.verified_email !== true)
                throw new GoogleApiError(503);
            accessToken = { value: result.access_token, expires: Date.now() + Number(result.expires_in || 3600) * 1000 };
            return accessToken.value;
        })().finally(() => { refreshing = null; });
    return refreshing;
}
const origins = { sheets: "https://sheets.googleapis.com/v4", drive: "https://www.googleapis.com/drive/v3", upload: "https://www.googleapis.com/upload/drive/v3", gmail: "https://gmail.googleapis.com/gmail/v1" };
export async function googleRequest(service, path, options = {}, retryAuth = true, allowIncomplete = false) {
    if (!origins[service] || !path.startsWith("/"))
        throw new Error("Operação Google inválida.");
    const response = await fetch(origins[service] + path, { ...options, headers: { ...(options.body && typeof options.body === "string" ? { "Content-Type": "application/json" } : {}), ...options.headers, Authorization: "Bearer " + await getAccessToken() }, cache: "no-store", signal: options.signal || AbortSignal.timeout(15000) });
    if (allowIncomplete && response.status === 308) return response;
    if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        if (response.status === 401) {
            accessToken = null;
            if (retryAuth) return googleRequest(service, path, options, false, allowIncomplete);
        }
        throw new GoogleApiError(response.status, String(error.error?.message || ""));
    }
    return response;
}
export async function googleJson(service, path, options = {}) { return (await googleRequest(service, path, options)).json(); }
