import { randomUUID, randomInt } from "node:crypto";
import { googleJson } from "./google-client.js";
import { TABLES } from "./central-service.js";
const LOCK_SHEET_ID = 2147483000;
const LOCK_TITLE = "_CentralWriteLock";
const LEASE_MS = 120000; // Acima dos 60 segundos máximos das funções deste projeto.
const cell = value => ({ userEnteredValue: { stringValue: String(value) } });
const quote = title => "'" + title.replace(/'/g, "''") + "'";
export class SheetSnapshot {
    constructor(tables = {}, positions = {}, sheetIds = {}, rowCounts = {}) { this.tables = tables; this.positions = positions; this.sheetIds = sheetIds; this.rowCounts = rowCounts; this.changes = new Map(); }
    rows(key) { return this.tables[key] || []; }
    put(key, row) {
        if (!Object.hasOwn(TABLES, key) || !Object.hasOwn(this.tables, key) || typeof row?.id !== "string" || JSON.stringify(row).length > 48000)
            throw Object.assign(new Error("Registro inválido ou muito grande."), { code: 400 });
        this.tables[key] ||= [];
        const i = this.tables[key].findIndex(r => r.id === row.id);
        if (i < 0)
            this.tables[key].push(row);
        else
            this.tables[key][i] = row;
        this.changes.set(key + ":" + row.id, { key, id: row.id, row });
        return row;
    }
    remove(key, id) {
        if (!Object.hasOwn(TABLES, key) || !Object.hasOwn(this.tables, key)) throw new Error("Tabela não carregada para alteração.");
        this.tables[key] = this.rows(key).filter(r => r.id !== id); this.changes.set(key + ":" + id, { key, id, row: null });
    }
    requests(only = null) {
        const requests = [];
        const next = {};
        const capacity = { ...this.rowCounts };
        for (const change of this.changes.values()) {
            if (only && !only.includes(change.key))
                continue;
            const { key, id, row } = change;
            const positions = this.positions[key] || {};
            next[key] ??= Math.max(1, ...Object.values(positions)) + 1;
            const index = positions[id] || (row ? next[key]++ : null);
            if (!index)
                continue;
            if (capacity[key] && index > capacity[key]) {
                const length = Math.max(1000, index - capacity[key]);
                requests.push({ appendDimension: { sheetId: this.sheetIds[key], dimension: "ROWS", length } });
                capacity[key] += length;
            }
            requests.push({ updateCells: { start: { sheetId: this.sheetIds[key], rowIndex: index - 1, columnIndex: 0 }, rows: [{ values: row ? [cell(id), cell(JSON.stringify(row)), cell(new Date().toISOString())] : [{}, {}, {}] }], fields: "userEnteredValue" } });
        }
        return requests;
    }
}
export class SheetsRepository {
    constructor(id, api = googleJson) {
        if (!/^[-_A-Za-z0-9]{10,200}$/.test(id || ""))
            throw new Error("Planilha Google não configurada.");
        this.id = id;
        this.api = api;
        this.schema = null;
    }
    async batch(requests) { return this.api("sheets", `/spreadsheets/${this.id}:batchUpdate`, { method: "POST", body: JSON.stringify({ requests }) }); }
    async metadata() { return this.api("sheets", `/spreadsheets/${this.id}?fields=sheets.properties(sheetId,title,gridProperties.rowCount)`); }
    async ensureSchema() {
        if (this.schema && this.schema.expires > Date.now())
            return this.schema.ids;
        let metadata = await this.metadata();
        const existing = new Map((metadata.sheets || []).map(s => [s.properties.title, s.properties.sheetId]));
        const used = new Set(existing.values());
        const requests = [];
        for (const title of Object.values(TABLES)) {
            if (existing.has(title))
                continue;
            let sheetId;
            do {
                sheetId = randomInt(1, 2000000000);
            } while (used.has(sheetId));
            used.add(sheetId);
            requests.push({ addSheet: { properties: { sheetId, title, gridProperties: { rowCount: 1000, columnCount: 3, frozenRowCount: 1 } } } }, { updateCells: { start: { sheetId, rowIndex: 0, columnIndex: 0 }, rows: [{ values: [cell("id"), cell("dados_json"), cell("atualizado_em")] }], fields: "userEnteredValue" } });
        }
        if (requests.length) {
            try {
                await this.batch(requests);
            }
            catch (error) {
                if (error.status !== 400)
                    throw error;
            }
            metadata = await this.metadata();
        }
        const ids = Object.fromEntries(Object.entries(TABLES).map(([key, title]) => [key, metadata.sheets?.find(s => s.properties.title === title)?.properties.sheetId]));
        if (Object.values(ids).some(id => id == null))
            throw new Error("Não foi possível preparar as tabelas da Central.");
        const rowCounts = Object.fromEntries(Object.entries(TABLES).map(([key, title]) => [key, metadata.sheets.find(s => s.properties.title === title)?.properties.gridProperties?.rowCount]));
        this.schema = { ids, rowCounts, expires: Date.now() + 300000 };
        return ids;
    }
    async load(keys = Object.keys(TABLES)) {
        keys = [...new Set(keys)];
        if (!keys.length || keys.some(key => !Object.hasOwn(TABLES, key))) throw new Error("Tabelas inválidas.");
        const ids = await this.ensureSchema();
        const query = new URLSearchParams();
        keys.forEach(key => query.append("ranges", quote(TABLES[key]) + "!A2:B"));
        const data = await this.api("sheets", `/spreadsheets/${this.id}/values:batchGet?${query}`);
        const tables = {}, positions = {};
        keys.forEach((key, n) => {
            tables[key] = [];
            positions[key] = {};
            (data.valueRanges?.[n]?.values || []).forEach((row, i) => {
                if (!row[0])
                    return;
                let value;
                try {
                    value = JSON.parse(row[1]);
                }
                catch {
                    throw new Error("Há um registro inválido na planilha.");
                }
                if (value?.id !== row[0] || positions[key][value.id])
                    throw new Error("Há um registro duplicado ou inválido na planilha.");
                tables[key].push(value);
                positions[key][value.id] = i + 2;
            });
        });
        return new SheetSnapshot(tables, positions, ids, this.schema.rowCounts);
    }
    async release(lease) {
        // O ID único impede um processo antigo de soltar a trava de outro processo.
        return this.batch([{ deleteNamedRange: { namedRangeId: lease } }, { deleteSheet: { sheetId: LOCK_SHEET_ID } }]);
    }
    async acquire() {
        await this.ensureSchema();
        const lease = "central_" + randomUUID().replace(/-/g, "");
        const range = { sheetId: LOCK_SHEET_ID, startRowIndex: 0, endRowIndex: 2, startColumnIndex: 0, endColumnIndex: 1 };
        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                await this.batch([
                    { addSheet: { properties: { sheetId: LOCK_SHEET_ID, title: LOCK_TITLE, hidden: true, gridProperties: { rowCount: 2, columnCount: 1 } } } },
                    { updateCells: { start: { sheetId: LOCK_SHEET_ID, rowIndex: 0, columnIndex: 0 }, rows: [{ values: [cell(lease)] }, { values: [cell(Date.now() + LEASE_MS)] }], fields: "userEnteredValue" } },
                    { addNamedRange: { namedRange: { namedRangeId: lease, name: lease.toUpperCase(), range } } },
                ]);
                return lease;
            }
            catch (error) {
                if (error.status !== 400)
                    throw error;
                const lock = await this.api("sheets", `/spreadsheets/${this.id}/values/${encodeURIComponent(quote(LOCK_TITLE) + "!A1:A2")}`).catch(() => null);
                const owner = lock?.values?.[0]?.[0], expiry = Number(lock?.values?.[1]?.[0]);
                if (owner === lease && expiry > Date.now())
                    return lease;
                if (owner && /^central_[a-f0-9]{32}$/.test(owner) && expiry && expiry < Date.now())
                    await this.release(owner).catch(() => { });
                else
                    await new Promise(resolve => setTimeout(resolve, 80 + attempt * 80));
            }
        }
        throw Object.assign(new Error("Outra alteração está sendo salva. Tente novamente em instantes."), { code: 429 });
    }
    /** @template T
     * @param {(snapshot: SheetSnapshot) => T | Promise<T>} work
     * @param {{preserveOnError?: string[], keys?: string[]}} options
     */
    async transaction(work, { preserveOnError = [], keys = Object.keys(TABLES) } = {}) {
        if (preserveOnError.some(key => !keys.includes(key))) throw new Error("Tabela de recuperação não carregada.");
        const lease = await this.acquire();
        let released = false;
        try {
            const snapshot = await this.load(keys);
            let result, failure;
            try {
                result = await work(snapshot);
            }
            catch (error) {
                failure = error;
            }
            const writes = snapshot.requests(failure ? preserveOnError : null);
            if (writes.length) {
                // A verificação da posse e as escritas são atômicas: um lease expirado não pode gravar.
                await this.batch([{ deleteNamedRange: { namedRangeId: lease } }, ...writes, { deleteSheet: { sheetId: LOCK_SHEET_ID } }]);
                if (writes.some(request => request.appendDimension))
                    this.schema = null;
                released = true;
            }
            if (failure)
                throw failure;
            return result;
        }
        finally {
            if (!released)
                await this.release(lease).catch(() => { });
        }
    }
}
