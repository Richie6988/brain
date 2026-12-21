// Client de /api/v1 : requêtes JSON.

import { t } from './i18n.js';
const BASE = document.documentElement.dataset.base || '';
// URL absolue : sur /universe, base.js préfixe déjà les fetch('/...') ; une URL complète n'est jamais préfixée deux fois.
export const endpoint = path => `${window.location.origin}${BASE}/api/v1/${path}`;

export function csrfToken() {
    const match = document.cookie.match(/(?:^|;\s*)nodz_csrftoken=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
}

function send(method, path, body, keepalive) {
    return fetch(endpoint(path), {
        method,
        keepalive,  // part même si la page se ferme (metrics.js)
        credentials: 'same-origin',
        headers: method === 'GET' ? {} : { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken() },
        body: body ? JSON.stringify(body) : undefined,
    });
}

export const SIGNED_OUT = t('api.signedOut');
const NO_COOKIE = t('api.noCookie');

async function failure(response) {
    const data = await response.json().catch(() => ({}));
    const message = response.status !== 401 ? data.error || response.statusText
        : data.reason === 'cookie de session absent' ? NO_COOKIE : SIGNED_OUT;
    return Object.assign(new Error(message), { status: response.status, data });
}

async function request(method, path, body, { keepalive = false } = {}) {
    const response = await send(method, path, body, keepalive);
    if (!response.ok) throw await failure(response);
    return response.json();
}

export const api = { request };
