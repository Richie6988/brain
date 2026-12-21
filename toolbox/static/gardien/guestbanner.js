// Invité : un bandeau discret en haut dit que l'univers n'est gardé que dans ce navigateur et propose de le garder
// pour de bon. « Garder mon univers » ouvre trois champs (adresse, mot de passe, pseudo) : le même compte devient le
// sien, nodes et dimensions compris (route toolbox/claim). Il apparaît au premier node posé ; la croix le cache pour
// la session de l'onglet.

import { api } from './api.js';
import { t } from './i18n.js';

const LATER = 'nodz-claim-later';
const EVERY = 1500;  // ms entre deux regards : l'invité a-t-il posé son premier node ?

export function createGuestBanner({ say }) {
    const log = document.getElementById('log');
    if (log?.dataset.private) return;
    try {
        if (sessionStorage.getItem(LATER) === '1') return;
    } catch { /* stockage indisponible : le bandeau reste proposé */ }

    const make = (tag, props = {}, ...kids) => {
        const el = Object.assign(document.createElement(tag), props);
        el.append(...kids);
        return el;
    };
    const email = make('input', { type: 'email', required: true, autocomplete: 'email', placeholder: t('claim.email') });
    const password = make('input', { type: 'password', required: true, autocomplete: 'new-password', minLength: 8, placeholder: t('claim.password') });
    const name = make('input', { type: 'text', autocomplete: 'nickname', maxLength: 40, placeholder: t('claim.name') });
    [email, password, name].forEach(input => input.setAttribute('aria-label', input.placeholder));
    const error = make('p', { className: 'gcl-error', role: 'alert' });
    const form = make('form', { className: 'gcl-form', hidden: true }, email, password, name,
        make('button', { type: 'submit', className: 'gcl-go', textContent: t('claim.go') }), error);
    const open = make('button', { type: 'button', className: 'gcl-open', textContent: t('claim.open') });
    const later = make('button', { type: 'button', className: 'nz-x', title: t('claim.later'), ariaLabel: t('claim.later') });
    later.setAttribute('aria-label', t('claim.later'));
    const banner = make('aside', { id: 'gardien-claim', hidden: true },
        make('div', { className: 'gcl-line' }, make('span', { textContent: t('claim.text') }), open, later), form);
    banner.setAttribute('aria-label', t('claim.open'));
    banner.addEventListener('keydown', event => event.stopPropagation());  // pas de raccourci de Nodz en tapant
    document.body.append(banner);
    // Les messages du haut (#gardien-toast) passent sous le bandeau au lieu d'être cachés par lui.
    new ResizeObserver(() => document.body.style.setProperty('--gardien-claim', `${banner.hidden ? 0 : banner.offsetHeight + 12}px`)).observe(banner);

    const close = () => {
        banner.remove();
        clearInterval(watch);
    };
    open.addEventListener('click', () => {
        form.hidden = !form.hidden;
        if (!form.hidden) email.focus();
    });
    later.addEventListener('click', () => {
        try {
            sessionStorage.setItem(LATER, '1');
        } catch { /* stockage indisponible */ }
        close();
    });
    form.addEventListener('submit', async event => {
        event.preventDefault();
        error.textContent = '';
        try {
            const done = await api.request('POST', 'toolbox/claim', { email: email.value, password: password.value, name: name.value });
            guestUser = false;
            log.dataset.guest = '';
            const button = document.getElementById('exportButton');
            if (button) button.className = 'export';  // comme un compte (LSD.js)
            close();
            say(t('claim.done', { name: done.name }));
        } catch (failure) {
            error.textContent = failure.message;
        }
    });

    // Seulement un invité (pas un visiteur de salon) qui a commencé : un premier node dans l'univers.
    const watch = setInterval(() => {
        if (typeof guestUser === 'undefined' || !guestUser || log?.dataset.visitor || new URLSearchParams(location.search).has('room')) return;
        if (svg.querySelector('.node-group')) {
            banner.hidden = false;
            clearInterval(watch);
        }
    }, EVERY);
}
