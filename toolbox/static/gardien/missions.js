// Missions de prise en main : cinq premiers gestes (créer un node, relier, ouvrir une dimension, déposer un fichier,
// inviter), dans une pastille repliable en bas à gauche. Chaque étape se coche d'elle-même quand le geste a lieu
// (gardien.js, 4D.js, dropin.js, room.js) ; ce que l'univers montre déjà (nodes, liens, plusieurs dimensions) est
// coché à l'arrivée. L'état est gardé par navigateur ; « Masquer » la retire pour de bon. Pas dans un salon.

import { t } from './i18n.js';

const KEY = 'nodz-missions';
const STEPS = ['node', 'link', 'dimension', 'drop', 'invite'];

function read() {
    try {
        return { done: [], hidden: false, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
    } catch {
        return { done: [], hidden: false };
    }
}

export function createMissions({ say, onDone }) {
    const state = read();
    const write = () => {
        try {
            localStorage.setItem(KEY, JSON.stringify(state));
        } catch { /* stockage indisponible : l'état vaut pour cette page */ }
    };

    const box = Object.assign(document.createElement('section'), { id: 'gardien-missions', hidden: true });
    const pill = Object.assign(document.createElement('button'), { type: 'button', className: 'gmi-pill' });
    pill.setAttribute('aria-expanded', 'false');
    pill.setAttribute('aria-controls', 'gardien-missions-card');
    const card = Object.assign(document.createElement('div'), { id: 'gardien-missions-card', className: 'nz-panel', hidden: true });
    box.append(card, pill);
    document.body.append(box);

    function draw() {
        const count = state.done.length;
        pill.textContent = t('mi.pill', { n: count, total: STEPS.length });
        pill.style.setProperty('--done', String(count / STEPS.length));
        const head = document.createElement('header');
        head.append(Object.assign(document.createElement('b'), { textContent: t('mi.title') }));
        const hide = Object.assign(document.createElement('button'), { type: 'button', className: 'gmi-hide', textContent: t('mi.hide') });
        hide.addEventListener('click', () => {
            state.hidden = true;
            write();
            box.hidden = true;
        });
        head.append(hide);
        const list = document.createElement('ol');
        STEPS.forEach(step => {
            const done = state.done.includes(step);
            const row = Object.assign(document.createElement('li'), { className: done ? 'done' : '' });
            row.append(Object.assign(document.createElement('b'), { textContent: t(`mi.${step}`) }),
                Object.assign(document.createElement('small'), { textContent: t(`mi.${step}How`) }));
            row.setAttribute('aria-label', `${t(`mi.${step}`)} : ${t(done ? 'mi.done' : 'mi.todo')}`);
            list.append(row);
        });
        card.replaceChildren(head, list);
    }

    function fold(open = card.hidden) {
        card.hidden = !open;
        pill.setAttribute('aria-expanded', String(open));
    }
    pill.addEventListener('click', () => fold());
    document.addEventListener('mousedown', event => { if (!card.hidden && !box.contains(event.target)) fold(false); }, true);
    card.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        fold(false);
        pill.focus();
    });

    function done(step) {
        if (!STEPS.includes(step) || state.done.includes(step)) return;
        state.done.push(step);
        onDone?.(step, state.done.length === STEPS.length);
        write();
        draw();
        if (box.hidden || state.hidden) return;
        pill.classList.remove('gmi-ding');
        void pill.offsetWidth;  // relance l'animation
        pill.classList.add('gmi-ding');
        if (state.done.length === STEPS.length) {
            say(t('mi.all'));
            state.hidden = true;
            write();
            setTimeout(() => { box.hidden = true; }, 2500);
        } else say(t('mi.step', { step: t(`mi.${step}`) }));
    }

    document.addEventListener('nodz-layer-created', () => done('dimension'));
    document.addEventListener('gardien-dropped', () => done('drop'));
    document.addEventListener('gardien-room-opened', () => done('invite'));

    return {
        done,
        // Une fois connecté, hors salon : ce que l'univers montre déjà est acquis, puis la pastille paraît.
        async start() {
            if (state.hidden || new URLSearchParams(location.search).has('room')) return;
            while (isLoading) await new Promise(resolve => setTimeout(resolve, 100));  // l'univers de connexion d'abord
            const quiet = step => { if (!state.done.includes(step)) state.done.push(step); };
            if (document.querySelector('.universe .node-group')) quiet('node');
            if (document.querySelector('.universe .link')) quiet('link');
            if (typeof layers !== 'undefined' && layers.length > 1) quiet('dimension');
            if (state.done.length === STEPS.length) {
                state.hidden = true;
                write();
                return;
            }
            write();
            draw();
            box.hidden = false;
        },
    };
}
