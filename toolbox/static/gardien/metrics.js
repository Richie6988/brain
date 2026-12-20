// Métriques anonymes (toolbox/metrics.py, onglet Usage de la console administrateur). Les gestes comptés partent par
// lots, une fois par minute et quand la page se cache ou se ferme ; les erreurs JavaScript de Nodz (pas celles des
// extensions du navigateur), cinq par page au plus. Rien qui désigne quelqu'un : un nom de geste et un nombre ; pour une
// erreur, son message, son fichier et sa ligne, que le serveur débarrasse encore de ce qu'ils citent.

import { api } from './api.js';

const FLUSH = 60000;
const MAX_ERRORS = 5;
const FRAME = /(https?:\/\/[^\s()]+?):(\d+):\d+/;  // premier « fichier:ligne:colonne » d'une pile

export function createMetrics() {
    const pending = new Map();
    const errors = [];
    const seen = new Set();
    const ready = () => typeof isLoggedIn !== 'undefined' && isLoggedIn;

    function count(event, n = 1) {
        pending.set(event, (pending.get(event) || 0) + n);
    }
    function report(message, source, line) {
        if (!source?.startsWith(location.origin) || seen.size >= MAX_ERRORS) return;
        const key = `${source}:${line} ${message}`;
        if (seen.has(key)) return;
        seen.add(key);
        errors.push({ message: String(message).slice(0, 300), source: source.slice(0, 300), line });
        flush();
    }
    function flush(keepalive = false) {
        if (!ready()) return;  // avant la connexion, tout attend
        errors.splice(0).forEach(error => api.request('POST', 'toolbox/jserror', error, { keepalive }).catch(() => {}));
        if (!pending.size) return;
        const counts = Object.fromEntries(pending);
        pending.clear();
        api.request('POST', 'toolbox/metrics', { counts }, { keepalive }).catch(() => {});
    }

    addEventListener('error', event => report(event.message, event.filename, event.lineno));
    addEventListener('unhandledrejection', event => {
        const reason = event.reason, frame = FRAME.exec(reason?.stack || '');
        if (frame) report(reason?.message || String(reason), frame[1], Number(frame[2]));
    });
    document.addEventListener('nodz-layer-created', () => count('dimension'));
    document.addEventListener('gardien-dropped', () => count('import'));
    document.addEventListener('gardien-room-opened', () => count('room'));
    document.addEventListener('gardien-visit', () => count('visit'));
    setInterval(flush, FLUSH);
    addEventListener('pagehide', () => flush(true));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); });

    return {
        count,
        // Une fois connecté : une session de plus, et ce qui attendait part.
        start() {
            count('session');
            flush();
        },
    };
}
