// Animation d'un salon (room.js) : un minuteur et un vote, lancés par l'hôte, vus de tous.
// Minuteur : l'hôte choisit une durée, lance, met en pause, arrête ; chacun voit le temps restant à droite
// (orange dans la dernière minute), et « Temps écoulé » à la fin. Le message porte le temps restant, pas une heure :
// les horloges des uns et des autres n'ont pas à s'accorder.
// Vote : des gommettes sur les nodes. L'hôte donne N voix à chacun (hôte et invités ; pas le lien de lecture) ; un clic
// sur un node donne une voix, Maj+clic la reprend ; chaque node porte son total. Chaque navigateur compte les voix
// signées par le serveur (from.id) avec les mêmes règles (plafond, une voix par node sans cumul) : un vote de trop est
// ignoré partout, le total est le même pour tous. À la clôture, le classement ; l'hôte peut le garder dans sa carte.

import { show, setStyle } from './frames.js';
import { t } from './i18n.js';
import { KNOB_ROOM, shapeOf } from './nodebar.js';

const QUICK = [1, 3, 5, 10];   // minutes
const HOUR = 3600000;
const clock = ms => {
    const s = Math.ceil(Math.max(0, ms) / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const NODE = /^N-\d+$/;
const count = n => (n === 1 ? t('room.poll.one') : t('room.poll.count', { n }));

const CLOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9.5 2.5h5"/></svg>';
const BALLOT = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 12.2l2.4 2.4 4.6-5"/></svg>';

export function createRoomTools({ send, say, bridge, host, voter, me }) {
    const byId = id => document.getElementById(id);

    // --- minuteur
    let timer = null;  // { running, left (ms, au moment `at`), at, total }
    let rang = false;
    const left = () => (!timer ? 0 : timer.running ? timer.left - (performance.now() - timer.at) : timer.left);
    function setTimer(state) {
        timer = state && { ...state, at: performance.now() };
        rang = !!timer && left() <= 0;
        drawTimer();
    }
    const timerMessage = () => (timer ? { t: 'timer', running: timer.running, left: Math.round(left()), total: timer.total } : { t: 'timer', stop: true });
    function command(state) {  // l'hôte : appliqué ici, envoyé à tous
        setTimer(state);
        send(timerMessage());
        render();
    }

    // --- vote
    let poll = null;    // { id, votes, stack, open, ballots: Map(votant → Map(node → voix)) }
    let voting = true;  // mode vote (un clic vote) ou édition, au choix de chacun
    const mine = () => poll?.ballots.get(me()?.id) || new Map();
    const spent = ballot => [...ballot.values()].reduce((a, b) => a + b, 0);
    const totals = () => {
        const sum = new Map();
        poll?.ballots.forEach(ballot => ballot.forEach((n, node) => sum.set(node, (sum.get(node) || 0) + n)));
        return sum;
    };
    // Une voix (+1) ou son retrait (-1) : mêmes règles chez tous, d'où le même compte.
    function tally(voterId, node, delta) {
        if (!poll?.open || !NODE.test(node) || (delta !== 1 && delta !== -1)) return false;
        if (!poll.ballots.has(voterId)) poll.ballots.set(voterId, new Map());
        const ballot = poll.ballots.get(voterId);
        const here = ballot.get(node) || 0;
        if (delta === 1 && (spent(ballot) >= poll.votes || (!poll.stack && here > 0))) return false;
        if (delta === -1 && here === 0) return false;
        if (here + delta) ballot.set(node, here + delta);
        else ballot.delete(node);
        return true;
    }
    function vote(node, delta) {
        if (!tally(me().id, node.id, delta)) {
            if (delta === 1) say(poll.stack || !mine().has(node.id) ? t('room.poll.none') : t('room.poll.once'));
            return;
        }
        send({ t: 'vote', poll: poll.id, node: node.id, delta });
        node.classList.remove('gsal-voted');
        void node.getBoundingClientRect();
        node.classList.add('gsal-voted');  // petit rebond
        drawHud();
    }
    function setPoll(m) {
        if (m.state === 'off') poll = null;
        else if ((m.state === 'open' || m.state === 'closed') && poll?.id !== m.id) {  // clos : un arrivant voit le classement
            poll = { id: String(m.id).slice(0, 40), votes: Math.min(10, Math.max(1, parseInt(m.votes, 10) || 3)), stack: !!m.stack, open: true, ballots: new Map() };
            voting = true;
        }
        if (poll && m.state === 'closed' && poll.id === m.id) poll.open = false;
        if (poll && Array.isArray(m.ballots)) {  // état complet, pour un arrivant (de l'hôte seulement)
            const open = poll.open;
            poll.open = true;
            m.ballots.forEach(([voterId, node, n]) => { for (let i = 0; i < Math.min(10, n); i++) tally(voterId, String(node), 1); });
            poll.open = open && m.state !== 'closed';
        }
        drawHud();
        render();
    }
    const pollMessage = () => !poll ? { t: 'poll', state: 'off' } : {
        t: 'poll', id: poll.id, state: poll.open ? 'open' : 'closed', votes: poll.votes, stack: poll.stack,
        ballots: [...poll.ballots].flatMap(([voterId, ballot]) => [...ballot].map(([node, n]) => [voterId, node, n])),
    };
    function hostPoll(message) {
        setPoll(message);
        send(message);
    }
    const labelOf = id => {
        const node = byId(id);
        const text = (node?.querySelector('.node-text-input')?.innerText || node?.getAttribute('filename') || id).replace(/\s+/g, ' ').trim();
        return text.length > 40 ? `${text.slice(0, 39)}…` : text || id;
    };
    const ranking = () => [...totals()].filter(([id]) => byId(id)).sort((a, b) => b[1] - a[1]).slice(0, 10);

    // Garder les résultats : un node texte au centre de la vue, le classement en clair (enregistré chez l'hôte).
    async function keep() {
        const box = document.createElement('div');
        box.append(Object.assign(document.createElement('b'), { textContent: t('room.poll.results') }));
        ranking().forEach(([id, n], i) => box.append(document.createElement('br'), `${i + 1}. ${labelOf(id)} · ${count(n)}`));
        const at = bridge.center();
        await bridge.perform({ op: 'create', ref: `poll-${poll.id}`, x: Math.round(at.x), y: Math.round(at.y), text: box.innerHTML });
        say(t('room.poll.kept'));
    }

    // --- affichage : le minuteur et la barre de vote à droite (sous le cube Hyperspace), les gommettes sur les nodes
    const hud = Object.assign(document.createElement('div'), { id: 'gsal-hud' });
    const pill = Object.assign(document.createElement('div'), { className: 'gsal-timer', role: 'timer', hidden: true });
    pill.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg><b></b><i></i>';
    const bar = Object.assign(document.createElement('div'), { className: 'gsal-vote', hidden: true });
    hud.append(pill, bar);
    document.body.append(hud);
    const badges = Object.assign(document.createElement('div'), { id: 'gsal-badges' });
    document.body.append(badges);
    const dots = new Map();

    function drawTimer() {
        pill.hidden = !timer;
        if (!timer) return;
        const ms = left();
        pill.querySelector('b').textContent = clock(ms);
        pill.querySelector('i').style.setProperty('--p', String(timer.total ? Math.max(0, ms) / timer.total : 0));
        pill.classList.toggle('late', ms > 0 && ms <= 60000);
        pill.classList.toggle('done', ms <= 0);
        pill.classList.toggle('paused', !timer.running && ms > 0);
        if (ms <= 0 && !rang) {
            rang = true;
            say(t('room.timer.done'));
            render();
        }
    }

    function drawHud() {
        bar.hidden = !poll;
        if (!poll) return;
        bar.replaceChildren();
        if (poll.open) {
            const can = voter();
            const rest = poll.votes - spent(mine());
            bar.append(Object.assign(document.createElement('b'), { textContent: can ? t('room.poll.left', { n: rest }) : t('room.poll.watch') }),
                Object.assign(document.createElement('small'), { textContent: can ? (voting ? t('room.poll.hint') : t('room.poll.paused')) : t('room.poll.reader') }));
            if (can) {
                const toggle = Object.assign(document.createElement('button'), { type: 'button', textContent: voting ? t('room.poll.edit') : t('room.poll.vote') });
                toggle.addEventListener('click', () => { voting = !voting; drawHud(); });
                bar.append(toggle);
            }
        } else {
            const rows = ranking();
            const list = document.createElement('ol');
            rows.forEach(([id, n]) => {
                const go = Object.assign(document.createElement('button'), { type: 'button', textContent: labelOf(id) });
                go.addEventListener('click', () => bridge.perform({ op: 'frame', refs: [id] }));
                const item = document.createElement('li');
                item.append(go, Object.assign(document.createElement('span'), { textContent: count(n) }));
                list.append(item);
            });
            bar.append(Object.assign(document.createElement('b'), { textContent: t('room.poll.results') }),
                rows.length ? list : Object.assign(document.createElement('small'), { textContent: t('room.poll.empty') }));
            const close = Object.assign(document.createElement('button'), { type: 'button', className: 'gsal-hud-x', textContent: '×', title: t('room.close') });
            close.addEventListener('click', () => { bar.hidden = true; });
            bar.append(close);
        }
        document.body.classList.toggle('gsal-voting', !!poll.open && voter() && voting);
    }

    (function draw() {
        if (timer) drawTimer();
        const sum = poll ? totals() : new Map();
        const own = mine();
        dots.forEach((dot, id) => { if (!sum.has(id)) { dot.remove(); dots.delete(id); } });
        sum.forEach((n, id) => {
            const node = byId(id);
            if (!dots.has(id)) dots.set(id, badges.appendChild(Object.assign(document.createElement('span'), { className: 'gsal-dot' })));
            const dot = dots.get(id);
            const shape = node?.isConnected && node.style.display !== 'none' && shapeOf(node);
            const r = shape?.getBoundingClientRect();
            if (!r || Math.max(r.width, r.height) / 2 < KNOB_ROOM || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) return show(dot, false);
            const square = node.getAttribute('shape') === 'square';
            const half = Math.max(r.width, r.height) / 2;
            const x = square ? r.left : r.left + r.width / 2 - half * Math.SQRT1_2;  // coin haut gauche (les likes : haut droit)
            const y = square ? r.top : r.top + r.height / 2 - half * Math.SQRT1_2;
            if (dot.textContent !== String(n)) dot.textContent = n;
            dot.classList.toggle('mine', own.has(id));
            setStyle(dot, 'transform', `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`);
            show(dot, true);
        });
        requestAnimationFrame(draw);
    })();

    // Mode vote : un clic sur un node vote (Maj+clic reprend) ; ni sélection, ni déplacement, ni écriture. Le vide
    // reste à la caméra.
    let press = null;
    const target = event => (document.body.classList.contains('gsal-voting') && !event.target.closest?.('#gsal-hud, #gardien-room')
        ? event.target.closest?.('.node-group') : null);
    document.addEventListener('mousedown', event => {
        const node = target(event);
        press = node && event.button === 0 ? { node, x: event.clientX, y: event.clientY } : null;
        if (node) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    }, true);
    ['mouseup', 'dblclick'].forEach(type => document.addEventListener(type, event => { if (target(event)) event.stopImmediatePropagation(); }, true));
    document.addEventListener('click', event => {
        const node = target(event);
        if (!node) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (press?.node === node && Math.hypot(event.clientX - press.x, event.clientY - press.y) < 6) vote(node, event.shiftKey || event.altKey ? -1 : 1);
        press = null;
    }, true);

    // --- commandes de l'hôte, dans le panneau du salon
    let section = null;
    function mount(container) {
        section = container;
        section.innerHTML = `<h4>${CLOCK}${t('room.timer')}</h4><div class="gsal-row gsal-quick">${QUICK.map(m => `<button type="button" data-min="${m}">${m} ${t('room.timer.min')}</button>`).join('')}`
            + `<input type="number" class="gsal-minutes" min="1" max="180" value="15" aria-label="${t('room.timer.minutes')}"><button type="button" class="gsal-go">${t('room.timer.start')}</button></div>`
            + `<div class="gsal-row gsal-running"><button type="button" class="gsal-pause"></button><button type="button" class="gsal-plus">+1 ${t('room.timer.min')}</button><button type="button" class="gsal-stop">${t('room.timer.stop')}</button></div>`
            + `<h4>${BALLOT}${t('room.poll')}</h4><div class="gsal-row gsal-new"><label>${t('room.poll.votes')} <input type="number" class="gsal-votes" min="1" max="10" value="3"></label>`
            + `<label class="gsal-check"><input type="checkbox" class="gsal-stack"> ${t('room.poll.stack')}</label><button type="button" class="gsal-poll">${t('room.poll.start')}</button></div>`
            + `<div class="gsal-row gsal-live"><span class="gsal-status"></span><button type="button" class="gsal-closepoll">${t('room.poll.close')}</button></div>`
            + `<div class="gsal-row gsal-after"><button type="button" class="gsal-keep">${t('room.poll.keep')}</button><button type="button" class="gsal-clear">${t('room.poll.clear')}</button></div>`;
        const $ = s => section.querySelector(s);
        const start = minutes => command({ running: true, left: minutes * 60000, total: minutes * 60000 });
        section.querySelectorAll('[data-min]').forEach(b => b.addEventListener('click', () => start(Number(b.dataset.min))));
        $('.gsal-go').addEventListener('click', () => start(Math.min(180, Math.max(1, Number($('.gsal-minutes').value) || 1))));
        $('.gsal-pause').addEventListener('click', () => command({ ...timer, running: !timer.running, left: Math.max(0, left()) }));
        $('.gsal-plus').addEventListener('click', () => command({ ...timer, left: Math.max(0, left()) + 60000, total: Math.max(timer.total, Math.max(0, left()) + 60000) }));
        $('.gsal-stop').addEventListener('click', () => command(null));
        $('.gsal-poll').addEventListener('click', () => hostPoll({ t: 'poll', state: 'open', id: Date.now().toString(36),
            votes: Math.min(10, Math.max(1, parseInt($('.gsal-votes').value, 10) || 3)), stack: $('.gsal-stack').checked }));
        $('.gsal-closepoll').addEventListener('click', () => hostPoll({ t: 'poll', state: 'closed', id: poll.id }));
        $('.gsal-keep').addEventListener('click', keep);
        $('.gsal-clear').addEventListener('click', () => hostPoll({ t: 'poll', state: 'off' }));
        section.querySelectorAll('input').forEach(input => ['keydown', 'keyup', 'keypress'].forEach(type => input.addEventListener(type, e => e.stopPropagation())));
    }
    function render() {
        if (!section) return;
        section.hidden = !host();
        const $ = s => section.querySelector(s);
        const ticking = !!timer && left() > 0;
        $('.gsal-running').hidden = !timer;
        $('.gsal-pause').hidden = !ticking;
        $('.gsal-pause').textContent = timer?.running ? t('room.timer.pause') : t('room.timer.resume');
        $('.gsal-plus').hidden = !timer;
        $('.gsal-new').hidden = !!poll;
        $('.gsal-live').hidden = !poll?.open;
        $('.gsal-after').hidden = !poll || poll.open;
        $('.gsal-keep').disabled = !ranking().length;
        if (poll?.open) {
            const cast = [...poll.ballots.values()].reduce((sum, ballot) => sum + spent(ballot), 0);
            $('.gsal-status').textContent = t('room.poll.status', { n: cast, voters: [...poll.ballots.values()].filter(b => b.size).length });
        }
    }

    return {
        mount,
        render,
        // Un message du salon (déjà signé par le serveur ; minuteur et vote ne viennent que de l'hôte).
        receive(m, who) {
            if (m.t === 'timer' && who.host) {
                const ms = Number(m.left), total = Number(m.total);
                if (m.stop) setTimer(null);
                else if (Number.isFinite(ms) && Number.isFinite(total)) setTimer({ running: !!m.running, left: Math.min(HOUR * 3, ms), total: Math.min(HOUR * 3, Math.max(0, total)) });
                render();
            } else if (m.t === 'poll' && who.host) {
                if (m.state === 'open' && !m.ballots && poll?.id !== m.id) say(t('room.poll.opened', { name: who.name, n: m.votes }));
                if (m.state === 'closed' && poll?.open) say(t('room.poll.closed'));
                setPoll(m);
            } else if (m.t === 'vote' && poll && m.poll === poll.id && !who.reader && tally(who.id, String(m.node), Number(m.delta))) {
                drawHud();
                render();
            }
        },
        // L'hôte, à un arrivant : le minuteur et le vote en cours.
        welcome(to) {
            if (timer) send({ ...timerMessage(), to });
            if (poll) send({ ...pollMessage(), to });
        },
        reset() {
            setTimer(null);
            poll = null;
            document.body.classList.remove('gsal-voting');
            drawHud();
        },
    };
}
