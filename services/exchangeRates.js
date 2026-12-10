// Сыртқы қызмет: ашық валюта бағамдары API (https://open.er-api.com, кілт қажет емес).
// URL орта айнымалысымен ауыстырылады (тесттер үшін mock-сервер қолдануға болады).
const { HttpError } = require('../helpers');

const API_URL = () => (process.env.EXCHANGE_API_URL || 'https://open.er-api.com/v6/latest').replace(/\/$/, '');
const TIMEOUT_MS = () => Number(process.env.EXTERNAL_TIMEOUT_MS) || 5000;
const TTL_MS = () => (process.env.EXCHANGE_CACHE_TTL_SECONDS !== undefined ? Number(process.env.EXCHANGE_CACHE_TTL_SECONDS) : 300) * 1000;

const cache = new Map(); // base -> { at, payload }
const clearCache = () => cache.clear();

async function getRates(base = 'KZT') {
    const hit = cache.get(base);
    if (hit && Date.now() - hit.at < TTL_MS()) return { ...hit.payload, cached: true };

    let response;
    try {
        response = await fetch(`${API_URL()}/${encodeURIComponent(base)}`, { signal: AbortSignal.timeout(TIMEOUT_MS()) });
    } catch (e) {
        if (e.name === 'TimeoutError' || e.name === 'AbortError') throw new HttpError(504, 'Сыртқы валюта қызметі уақытында жауап бермеді');
        throw new HttpError(503, 'Сыртқы валюта қызметі қолжетімсіз');
    }
    if (response.status === 404) throw new HttpError(400, `Белгісіз базалық валюта: ${base}`);
    if (!response.ok) throw new HttpError(502, `Сыртқы валюта қызметі қате қайтарды (HTTP ${response.status})`);

    let json;
    try { json = await response.json(); } catch { throw new HttpError(502, 'Сыртқы қызметтің жауабы JSON емес'); }
    if (json.result && json.result !== 'success') throw new HttpError(400, `Белгісіз базалық валюта: ${base}`);
    if (!json.rates || typeof json.rates !== 'object') throw new HttpError(502, 'Сыртқы қызметтің жауап форматы күтілгендей емес');

    const payload = {
        provider: 'open.er-api.com',
        base: json.base_code || base,
        updatedAt: json.time_last_update_utc || null,
        rates: json.rates,
    };
    cache.set(base, { at: Date.now(), payload });
    return { ...payload, cached: false };
}

module.exports = { getRates, clearCache };
