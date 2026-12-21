// Console Utilisateurs du compte administrateur, sur l'ancien bouton « Nod-Z Users » de Nodz (js/admin.js le crée et
// émet « nodz-admin ») : comptes, droit administrateur, univers d'un compte en lecture ; onglet Usage : compteurs
// anonymes des gestes et erreurs JavaScript des 14 derniers jours (toolbox/metrics.py).

import { api } from './api.js';
import { h } from './frames.js';
import { locale, t } from './i18n.js';

const get = path => api.request('GET', `toolbox/admin/${path}`);
const when = iso => (iso ? new Date(iso).toLocaleString(locale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
const day = iso => (iso ? new Date(iso).toLocaleDateString(locale()) : t('adm.never'));
const short = iso => new Date(`${iso}T12:00`).toLocaleDateString(locale(), { day: '2-digit', month: '2-digit' });
const EVENTS = ['session', 'guest', 'node', 'link', 'dimension', 'search', 'import', 'export', 'room', 'visit', 'publish', 'remix',
    'mission.node', 'mission.link', 'mission.dimension', 'mission.drop', 'mission.invite', 'mission.all'];
const SHOWN_DAYS = 7;  // colonnes par jour ; le total couvre les 14 jours

export function createAdmin({ say }) {
    let users = null;
    let me = null;
    let tab = 'users';
    const list = { q: '', filter: 'all', sort: 'joined', desc: true };

    const title = h('h2', {}, t('adm.console'));
    const tabs = h('div', { class: 'gl-sizes', role: 'tablist' }, [['users', t('adm.accountsTab')], ['usage', t('adm.usage')]].map(([key, label]) =>
        h('button', { type: 'button', role: 'tab', 'data-tab': key, onclick: () => show(key) }, label)));
    const notice = h('p', { class: 'gl-notice', role: 'status' });
    const body = h('div', { class: 'ga-body' });
    const windowEl = h('div', { class: 'gl-window ga-window ga-console', role: 'dialog', tabindex: '-1', 'aria-label': t('adm.console') },
        h('header', {}, title, tabs, h('button', { type: 'button', class: 'gl-close', onclick: close }, t('adm.close'))), notice, body);
    const modal = h('div', { class: 'gl-modal', hidden: true, onmousedown: event => { if (event.target === modal) close(); } }, windowEl);
    modal.addEventListener('keydown', event => {
        event.stopPropagation();  // la saisie ne déclenche pas les raccourcis de Nodz
        if (event.key === 'Escape') close();
    });
    document.body.append(modal);

    const report = error => { notice.textContent = error.message; notice.classList.add('error'); };
    const ok = text => { notice.textContent = text; notice.classList.remove('error'); };

    // Changement sensible en deux temps, sans confirm() natif.
    function twoStep(label, run, attrs = {}) {
        const button = h('button', { type: 'button', ...attrs }, label);
        button.addEventListener('click', () => {
            if (button.dataset.armed) return run();
            button.dataset.armed = '1';
            button.textContent = t('adm.confirm');
            setTimeout(() => { delete button.dataset.armed; button.textContent = label; }, 3000);
        });
        return button;
    }

    const FILTERS = [['all', t('adm.all')], ['staff', t('adm.administrators')]];
    const COLUMNS = [['email', t('adm.account')], ['joined', t('adm.joined')], ['last_login', t('adm.lastLogin')], ['nodes', 'Nodes'], ['staff', 'Admin'], ['', '']];

    async function renderUsers() {
        if (!users) {
            body.replaceChildren(h('p', { class: 'gl-empty' }, t('adm.readingTheAccounts')));
            try {
                ({ users, me } = await get('users'));
            } catch (error) {
                return report(error);
            }
            if (tab !== 'users') return;
        }
        const search = h('input', { type: 'search', value: list.q, placeholder: t('adm.nameEMailCountry') });
        search.addEventListener('input', () => { list.q = search.value.trim().toLowerCase(); drawRows(); });
        const chips = h('div', { class: 'gl-sizes' }, FILTERS.map(([key, label]) =>
            h('button', { type: 'button', class: list.filter === key ? 'active' : '', onclick: () => { list.filter = key; renderUsers(); } }, label)));
        const tbody = h('tbody', {});
        const counter = h('small', { class: 'gl-hint' });
        const sortBy = key => { list.desc = list.sort === key ? !list.desc : true; list.sort = key; renderUsers(); };
        function drawRows() {
            const rows = users.filter(u => list.filter !== 'staff' || u.staff)
                .filter(u => !list.q || `${u.email} ${u.username} ${u.country}`.toLowerCase().includes(list.q))
                .sort((a, b) => {
                    const va = a[list.sort] ?? '', vb = b[list.sort] ?? '';
                    return (va > vb ? 1 : va < vb ? -1 : 0) * (list.desc ? -1 : 1);
                });
            counter.textContent = t(rows.length > 1 ? 'adm.accountsN' : 'adm.accounts1', { n: rows.length, total: users.length });
            tbody.replaceChildren(...rows.map(userRow));
        }
        body.replaceChildren(h('div', { class: 'gl-search' }, search), chips, counter,
            h('div', { class: 'ga-table-wrap' }, h('table', { class: 'ga-table' },
                h('thead', {}, h('tr', {}, COLUMNS.map(([key, label]) => h('th', key ? { class: 'sortable', onclick: () => sortBy(key) } : {},
                    label, list.sort === key && key ? (list.desc ? ' ↓' : ' ↑') : '')))), tbody)));
        drawRows();
    }

    function show(key) {
        tab = key;
        tabs.querySelectorAll('button').forEach(b => {
            b.classList.toggle('active', b.dataset.tab === key);
            b.setAttribute('aria-selected', String(b.dataset.tab === key));
        });
        (key === 'usage' ? renderUsage : renderUsers)();
    }

    // --- Usage : un geste par ligne, un jour par colonne, puis les erreurs les plus fréquentes.
    async function renderUsage() {
        body.replaceChildren(h('p', { class: 'gl-empty' }, t('adm.readingUsage')));
        let data;
        try {
            data = await get('usage');
        } catch (error) {
            return report(error);
        }
        if (tab !== 'usage') return;
        const days = data.days.slice(0, SHOWN_DAYS);
        const known = [...EVENTS, ...Object.keys(data.events).filter(e => !EVENTS.includes(e)).sort()].filter(e => data.events[e]);
        const total = event => Object.values(data.events[event]).reduce((a, b) => a + b, 0);
        const counts = known.length ? h('div', { class: 'ga-table-wrap' }, h('table', { class: 'ga-table' },
            h('thead', {}, h('tr', {}, h('th', {}, t('adm.event')), days.map(d => h('th', { class: 'nowrap' }, short(d))), h('th', {}, t('adm.total')))),
            h('tbody', {}, known.map(event => h('tr', {}, h('td', {}, t(`adm.ev.${event}`)),
                days.map(d => h('td', {}, data.events[event][d] || '')), h('td', {}, h('strong', {}, total(event))))))))
            : h('p', { class: 'gl-empty' }, t('adm.noData'));
        const errors = data.errors.length ? h('div', { class: 'ga-table-wrap' }, h('table', { class: 'ga-table' },
            h('thead', {}, h('tr', {}, h('th', {}, t('adm.error')), h('th', {}, t('adm.times')), h('th', {}, t('adm.lastSeen')))),
            h('tbody', {}, data.errors.map(e => h('tr', {}, h('td', { class: 'ga-error' }, e.key), h('td', {}, e.count), h('td', { class: 'nowrap' }, short(e.last)))))))
            : h('p', { class: 'gl-empty' }, t('adm.noErrors'));
        body.replaceChildren(h('small', { class: 'gl-hint' }, t('adm.usageNote')), counts, h('h3', {}, t('adm.errors')), errors);
    }

    async function patchUser(u, fields, message) {
        try {
            const { user } = await api.request('PATCH', `toolbox/admin/users/${u.id}`, fields);
            users = users.map(x => (x.id === user.id ? user : x));
            ok(message);
        } catch (error) {
            report(error);
        }
        renderUsers();
    }

    function userRow(u) {
        const self = u.id === me;
        return h('tr', {},
            h('td', {}, h('strong', {}, u.email || u.username), h('small', {}, [u.username, u.country].filter(Boolean).join(' · '))),
            h('td', { class: 'nowrap' }, day(u.joined)), h('td', { class: 'nowrap' }, u.last_login ? when(u.last_login) : t('adm.never')),
            h('td', {}, u.nodes),
            h('td', {}, u.staff ? h('span', { class: 'gl-badge loaded' }, 'ADMIN') : null),
            h('td', { class: 'ga-actions' },
                h('button', { type: 'button', onclick: () => watch(u) }, t('adm.seeTheirUniverse')),
                self ? null : twoStep(u.staff ? t('adm.removeAdmin') : t('adm.makeAdmin'),
                    () => patchUser(u, { staff: !u.staff }, `${u.email} ${u.staff ? "n'est plus administrateur" : 'est administrateur'}`),
                    { class: u.staff ? 'gl-danger' : '' })));
    }

    // --- Univers d'un compte, en lecture (adminload de Nodz ; save() ne fait rien pendant ce temps)

    const banner = h('div', { id: 'ga-watching', hidden: true });
    document.body.append(banner);
    function watch(u) {
        close();
        adminload(u.id, 1);
        banner.replaceChildren(h('span', {}, t('adm.universeOfReadOnly', { v: u.email || u.username })),
            h('button', { type: 'button', onclick: unwatch }, t('adm.backToMyUniverse')));
        banner.hidden = false;
        say(t('adm.universeOfNothingIs', { v: u.email || u.username }), 'notice');
    }
    function unwatch() {
        banner.hidden = true;
        admin = false;
        load(0);
    }

    function open() {
        ok('');
        users = null;
        modal.hidden = false;
        if (!windowEl.contains(document.activeElement)) windowEl.focus({ preventScroll: true });  // Échap et la saisie restent à la fenêtre, pas à Nodz derrière
        show(tab);
    }
    function close() {
        modal.hidden = true;
    }

    document.addEventListener('nodz-admin', open);
    return { open, close };
}
