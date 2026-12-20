// IDE des nodes de code, dans le node lui-même : un clic sur le node de code (ou « IDE » dans sa barre) en fait un
// éditeur CodeMirror (Python, JavaScript, Bash, HTML), sans fenêtre. L'éditeur est posé exactement sur le rectangle du
// node à l'écran et le suit (déplacement, zoom), son texte à l'échelle de la carte : CodeMirror place mal le curseur
// dans un élément mis à l'échelle par CSS, d'où un éditeur à l'échelle de l'écran plutôt que dans le SVG. Le node
// grandit avec le code ; sa console et la visionneuse HTML s'affichent dedans, sous le code. Un clic à côté (pas un
// glissé : la carte se déplace sans fermer) ou Échap enregistre et referme ; le ▶ de la barre exécute sans ouvrir.
// Le code vit dans le texte du node (<code data-lang>), donc il se sauvegarde, se recharge et se copie comme un texte.
// Refermé, le node montre le code et le résultat de la dernière exécution (sortie de la console, ou page rendue pour le
// HTML, dans une iframe isolée).
// Exécution dans le navigateur : JavaScript dans une iframe isolée (sandbox, sans accès à la page), Python avec Pyodide
// dans un Web Worker (copie locale dans static/vendor/pyodide si elle existe, sinon le CDN jsdelivr). Bash s'écrit
// mais ne s'exécute pas.
// Chaîne de code : des nodes de code reliés (Node1 → Node2) forment un programme. Un node s'exécute après le code de
// ses nodes en amont (même langage), dans le même espace : variables et fonctions passent d'un node à l'autre. Un node
// non-code relié en aval d'un node de code est une sortie : il affiche le résultat de la chaîne et se recalcule seul
// quand un code en amont est enregistré, exécuté ou relié.

import { setStyle } from './frames.js';
import { t } from './i18n.js';

const CM = `${NODZ_BASE}/static/vendor/codemirror-5.65.18`;
const PYODIDE_CDN = 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/';
const LANGUAGES = [['python', 'Python'], ['javascript', 'JavaScript'], ['bash', 'Bash'], ['html', 'HTML']];
const MODES = { python: 'python', javascript: 'javascript', bash: 'shell', html: 'htmlmixed' };
const PREVIEW_DELAY = 400;  // ms de pause dans la frappe avant de rafraîchir la visionneuse HTML
const FONT = 11;           // px de l'éditeur à l'échelle 1 : la taille du code affiché dans le node
const CHAR = 7.4, LINE = 15.5, HEAD = 34, GUTTER = 64;  // mesures de l'éditeur dans l'univers (à l'échelle 1)
const OUTPUT_LINES = 12;    // lignes de sortie montrées dans le node
const BROWSER_TIMEOUT = 30_000;

let loading = null;
function loadEditor() {
    const script = src => new Promise((resolve, reject) => {
        const el = Object.assign(document.createElement('script'), { src, onload: resolve, onerror: () => reject(new Error(`${src} introuvable`)) });
        document.head.append(el);
    });
    loading ??= (async () => {
        document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${CM}/codemirror.css` }));
        await script(`${CM}/codemirror.js`);
        for (const extra of ['mode/python', 'mode/javascript', 'mode/shell', 'mode/xml', 'mode/css', 'mode/htmlmixed', 'addon/matchbrackets', 'addon/closebrackets', 'addon/comment', 'addon/active-line']) {
            await script(`${CM}/${extra}.js`);
        }
    })();
    return loading;
}

// JavaScript isolé : iframe sandbox (scripts seulement, origine opaque), console renvoyée par postMessage.
function runJavaScript(code, print) {
    return new Promise(resolve => {
        const frame = Object.assign(document.createElement('iframe'), { hidden: true });
        frame.setAttribute('sandbox', 'allow-scripts');
        const finish = status => {
            window.removeEventListener('message', listen);
            clearTimeout(timer);
            frame.remove();
            resolve(status);
        };
        const listen = event => {
            if (event.source !== frame.contentWindow) return;
            const { kind, text } = event.data || {};
            if (kind === 'done') finish('ok');
            else if (kind === 'fail') { print(text, 'err'); finish('erreur'); }
            else print(text, kind === 'err' ? 'err' : 'out');
        };
        const timer = setTimeout(() => { print(`délai dépassé (${BROWSER_TIMEOUT / 1000} s)`, 'err'); finish('délai'); }, BROWSER_TIMEOUT);
        window.addEventListener('message', listen);
        const bootstrap = `<script>
const send = (kind, args) => parent.postMessage({ kind, text: args.map(a => typeof a === 'string' ? a : (() => { try { return JSON.stringify(a); } catch { return String(a); } })()).join(' ') }, '*');
console.log = (...a) => send('out', a); console.info = console.log; console.warn = (...a) => send('err', a); console.error = (...a) => send('err', a);
(async () => { ${code}\n })().then(() => parent.postMessage({ kind: 'done' }, '*'), e => parent.postMessage({ kind: 'fail', text: String(e && e.stack || e) }, '*'));
<\/script>`;
        frame.srcdoc = bootstrap;
        document.body.append(frame);
    });
}

// Python : Pyodide dans un Worker gardé entre deux exécutions (son chargement prend quelques secondes). C'est
// l'environnement de l'univers, son « .venv » par défaut : les nodes de code y partagent leurs variables, et les
// paquets qu'ils importent s'y installent tout seuls (ceux de Pyodide, sinon depuis PyPI par micropip), une fois.
let python = null;
async function pyodideBase() {
    const local = `${location.origin}${NODZ_BASE}/static/vendor/pyodide/`;
    try {
        if ((await fetch(`${local}pyodide.js`, { method: 'HEAD' })).ok) return local;
    } catch { /* hors ligne ou absent : le CDN */ }
    return PYODIDE_CDN;
}
async function runPython(code, print) {
    if (!python) {
        const base = await pyodideBase();
        const source = `importScripts('${base}pyodide.js');
let py = null;
const note = text => postMessage({ kind: 'info', text });
onmessage = async ({ data }) => {
  try {
    if (!py) { py = await loadPyodide({ indexURL: '${base}' }); await py.loadPackage('micropip'); postMessage({ kind: 'ready' }); }
    await py.loadPackagesFromImports(data.code, { messageCallback: text => /^Loaded /.test(text) && note(text) });
    const missing = py.runPython('import importlib.util as u\\nfrom pyodide.code import find_imports\\n[m for m in {i.split(".")[0] for i in find_imports(CODE)} if u.find_spec(m) is None]',
      { locals: py.toPy({ CODE: data.code }) }).toJs();
    for (const name of missing) {
      note('pip install ' + name);
      await py.pyimport('micropip').install(name).catch(e => note(name + ' : ' + String(e.message || e).trim().split('\\n').at(-1)));
    }
    py.setStdout({ batched: text => postMessage({ kind: 'out', text }) });
    py.setStderr({ batched: text => postMessage({ kind: 'err', text }) });
    const result = await py.runPythonAsync(data.code);
    if (result !== undefined && result !== null) postMessage({ kind: 'out', text: String(result) });
    postMessage({ kind: 'done' });
  } catch (e) { postMessage({ kind: 'fail', text: String(e.message || e) }); }
};`;
        python = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));
        print(`Chargement de Python dans le navigateur (${base === PYODIDE_CDN ? 'CDN' : 'copie locale'})…`, 'info');
    }
    const worker = python;
    return new Promise(resolve => {
        let timer = 0;
        const arm = () => {  // boucle infinie : le Worker est arrêté (le prochain en recharge un) ; chaque message relance le délai
            clearTimeout(timer);
            timer = setTimeout(() => {
                worker.terminate();
                python = null;
                print(`délai dépassé (${BROWSER_TIMEOUT / 1000} s)`, 'err');
                resolve('délai');
            }, BROWSER_TIMEOUT * 2);
        };
        arm();
        worker.onmessage = ({ data }) => {
            arm();
            if (data.kind === 'ready') return print('Python prêt.', 'info');
            if (data.kind === 'done' || data.kind === 'fail') {
                clearTimeout(timer);
                if (data.kind === 'fail') print(data.text, 'err');
                resolve(data.kind === 'done' ? 'ok' : 'erreur');
                return;
            }
            print(data.text, data.kind);
        };
        worker.onerror = event => { clearTimeout(timer); print(event.message || t('ide.noPython'), 'err'); python = null; resolve('erreur'); };
        worker.postMessage({ code });
    });
}

// Exécute du code (hors HTML, rendu par la visionneuse) dans le navigateur. Rend 'ok' ou la raison de l'échec ; la
// sortie passe par print.
async function runCode(lang, code, print) {
    try {
        if (lang === 'bash') {
            print(t('ide.noBash'), 'err');
            return 'erreur';
        }
        if (lang === 'javascript') return await runJavaScript(code, print);
        return await runPython(code, print);
    } catch (error) {
        print(error.message, 'err');
        return 'erreur';
    }
}

// Un node de code est un rectangle, comme un bloc de code (Nodz ne change de forme que par son bouton).
function rectangle(target) {
    for (let i = 0; i < 3 && target.getAttribute('shape') !== 'square'; i++) {
        const previous = [...selectedNodes];
        previous.forEach(n => nodeUnselection(n));
        nodeSelection(target);
        target.tools.type.children[5].children[0].click();
        nodeUnselection(target);
        previous.forEach(n => nodeSelection(n));
    }
}

// Le résultat montré dans le node : la page rendue (HTML) ou les dernières lignes de la console.
function rendered(lang, source, lines) {
    if (lang === 'html') {
        const frame = document.createElement('iframe');
        frame.className = 'code-output';
        frame.setAttribute('sandbox', 'allow-scripts');
        frame.setAttribute('srcdoc', source);
        return frame;
    }
    const pre = document.createElement('pre');
    pre.className = 'code-output';
    pre.textContent = lines.length ? lines.join('\n').split('\n').slice(-OUTPUT_LINES).join('\n') : t('ide.noOutput');
    return pre;
}

// Le code retourne dans le node (texte échappé sous <code>), suivi du résultat de la dernière exécution (celui
// d'avant s'il n'y en a pas eu), et le node devient un rectangle à sa taille, puis Nodz sauve.
function write(node, lang, source, shown) {
    if (!node?.isConnected) return;
    const code = document.createElement('code');
    code.dataset.lang = lang;
    code.textContent = source;
    const input = node.children[0].children[0];
    const kept = shown || input.querySelector('.code-output');
    input.replaceChildren(code, ...(kept ? [kept] : []));
    node.setAttribute('textcontent', input.innerHTML);
    const lines = source.split('\n');
    const below = !kept ? 0 : kept.tagName === 'IFRAME' ? 210 : kept.textContent.split('\n').length * 15.5 + 14;
    const w = Math.min(640, Math.max(kept?.tagName === 'IFRAME' ? 340 : 180, Math.max(...lines.map(l => l.length)) * 7.4 + 24));
    const hgt = Math.min(720, Math.max(60, lines.length * 15.5 + 16 + below));
    rectangle(node);
    node.setAttribute('ratio', (w / hgt).toFixed(4));
    nodeSizing(node, w, hgt);
    save(node);
}

// Un node de code posé par un import (dataset.js) : à la taille de son code, une page HTML montrée telle qu'écrite.
export const placeCode = (node, lang, source) => write(node, lang, source, lang === 'html' ? rendered('html', source) : null);

export function createIde({ say, bridge }) {
    const h = (tag, props = {}, ...children) => {
        const el = Object.assign(document.createElement(tag), props);
        el.append(...children);
        return el;
    };
    const language = h('select', { title: t('ide.language') }, ...LANGUAGES.map(([value, label]) => h('option', { value }, label)));
    const run = h('button', { type: 'button', className: 'gi-run', title: t('ide.runTitle') }, `▶ ${t('ide.run')}`);
    const clear = h('button', { type: 'button', title: t('ide.clearTitle') }, t('ide.clear'));
    const done = h('button', { type: 'button', className: 'gi-save', title: t('ide.saveTitle') }, t('sch.save'));
    const host = h('div', { className: 'gi-editor' });
    const preview = h('iframe', { className: 'gi-preview', title: t('ide.preview') });
    preview.setAttribute('sandbox', 'allow-scripts');  // origine opaque : la page ne touche ni Nodz ni ses cookies
    const out = h('pre', { className: 'gi-console' });
    const status = h('span', { className: 'gi-status' });
    const box = h('section', { id: 'gardien-ide', hidden: true, role: 'dialog', ariaLabel: 'IDE' },
        h('header', {}, language, run, clear, status, done), h('div', { className: 'gi-main' }, host, preview), out);
    document.body.append(box);

    let editor = null, node = null, output = null, previewTimer = 0, growTimer = 0, refreshTimer = 0, scale = 0;
    const print = (text, kind = 'out') => {
        out.append(h('span', { className: kind }, `${text}`.replace(/\n?$/, '\n')));
        out.scrollTop = out.scrollHeight;
        if (output && kind !== 'info') output.push(`${text}`.replace(/\n$/, ''));
        clearTimeout(growTimer);
        growTimer = setTimeout(grow, 60);
    };
    const codeOf = target => target?.children[0]?.children[0]?.querySelector('code');
    const links = () => [...document.querySelectorAll('.link')];
    const ends = (link, side) => document.getElementById(link.getAttribute(side));
    // Les nodes de code en amont de `target` (même langage), du plus lointain au plus proche, chacun une fois.
    function upstream(target, lang, seen = new Set([target.id])) {
        return links().filter(l => l.getAttribute('Node2') === target.id).map(l => ends(l, 'Node1'))
            .filter(n => n && !seen.has(n.id) && codeOf(n)?.dataset.lang === lang)
            .flatMap(n => (seen.add(n.id), [...upstream(n, lang, seen), n]));
    }
    // Le programme d'un node : le code de la chaîne en amont, puis le sien.
    const program = (target, lang, own) => [...upstream(target, lang).map(n => codeOf(n).textContent), own].join('\n');
    const html = () => language.value === 'html';
    const showLanguage = () => {
        editor?.setOption('mode', MODES[language.value]);
        box.classList.toggle('html', html());
        if (html()) preview.srcdoc = editor?.getValue() || '';
        grow();
    };
    // Le clic qui sélectionne un node déjà sélectionné met son texte en édition 300 ms plus tard (Nodz) : l'IDE garde la main.
    const guarded = new WeakSet();

    // Pendant l'édition, le node prend la taille du code, de sa console et de sa visionneuse (enregistrée à la fermeture).
    function grow() {
        if (!node || !editor) return;
        const lines = editor.getValue().split('\n');
        const shown = out.textContent ? Math.min(12, out.textContent.trimEnd().split('\n').length) * LINE + 18 : 0;
        const w = Math.min(900, Math.max(380, Math.max(...lines.map(l => l.length)) * CHAR + GUTTER));
        const hgt = Math.min(1000, Math.max(180, HEAD + lines.length * LINE + 22 + shown + (html() ? 240 : 0)));
        node.setAttribute('ratio', (w / hgt).toFixed(4));
        nodeSizing(node, w, hgt);
    }

    // L'éditeur suit le rectangle du node à l'écran ; son texte suit l'échelle de la carte.
    function follow() {
        if (!node) return;
        const shape = node.children[2];
        if (!node.isConnected || node.style.display === 'none') return close();  // dimension quittée, ou node hors de la vue
        const r = shape.getBoundingClientRect(), inset = 2 * scale;
        setStyle(box, 'transform', `translate(${Math.round(r.left + inset)}px, ${Math.round(r.top + inset)}px)`);
        setStyle(box, 'width', `${Math.max(0, Math.round(r.width - 2 * inset))}px`);
        setStyle(box, 'height', `${Math.max(0, Math.round(r.height - 2 * inset))}px`);
        const s = r.width / (parseFloat(shape.getAttribute('width')) || r.width);
        if (Math.abs(s - scale) > 0.004) {
            scale = s;
            box.style.fontSize = `${(FONT * s).toFixed(2)}px`;
            clearTimeout(refreshTimer);
            refreshTimer = setTimeout(() => editor?.refresh(), 90);
        }
        requestAnimationFrame(follow);
    }

    // La caméra montre le node en entier, son code lisible. Rend vrai si elle a bougé.
    async function frameNode() {
        const shape = node.children[2], r = shape.getBoundingClientRect();
        const w = parseFloat(shape.getAttribute('width')) || r.width, hgt = parseFloat(shape.getAttribute('height')) || r.height;
        const s = r.width / w;
        if (s >= 0.75 && r.left >= 8 && r.top >= 70 && r.right <= innerWidth - 8 && r.bottom <= innerHeight - 90) return false;
        const zoom = Math.max(0.7, Math.min(1, (innerWidth - 120) / w, (innerHeight - 250) / hgt));
        await bridge.perform({ op: 'focus', ref: node.id, zoom }).catch(() => {});
        return true;
    }

    // `at` : le point cliqué sur le node, où se pose le curseur (sinon à la fin du code).
    async function open(target, at) {
        if (node === target) return editor?.focus();
        if (node) close();
        await loadEditor();
        node = target;
        rectangle(node);
        const code = codeOf(node);
        language.value = code?.dataset.lang || 'python';
        if (!editor) {
            editor = window.CodeMirror(host, { theme: 'nodz', lineNumbers: true, indentUnit: 4, tabSize: 4, matchBrackets: true,
                autoCloseBrackets: true, styleActiveLine: true, extraKeys: { 'Ctrl-Enter': execute_, 'Cmd-Enter': execute_, 'Ctrl-/': 'toggleComment', Esc: close } });
            editor.on('change', () => {
                clearTimeout(previewTimer);
                if (html()) previewTimer = setTimeout(() => { preview.srcdoc = editor.getValue(); }, PREVIEW_DELAY);
                clearTimeout(growTimer);
                growTimer = setTimeout(grow, 120);
            });
        }
        editor.setValue(code ? code.textContent : '');
        out.replaceChildren();
        status.textContent = '';
        showLanguage();
        node.classList.add('gi-editing');
        const moved = await frameNode();
        if (node !== target) return;  // refermé pendant le cadrage
        scale = 0;
        box.hidden = false;
        follow();
        editor.refresh();
        editor.setCursor(at && !moved ? editor.coordsChar({ left: at[0], top: at[1] }, 'window') : { line: editor.lastLine() });
        editor.focus();
        const input = node.children[0].children[0];
        if (!guarded.has(input)) {
            guarded.add(input);
            input.addEventListener('focus', () => { if (!box.hidden && node?.children[0].children[0] === input) editor.focus(); });
        }
    }

    function close() {
        const target = node;
        if (!target) return;
        node = null;
        box.hidden = true;
        target.classList.remove('gi-editing');
        const source = editor.getValue();
        write(target, language.value, source, html() ? rendered('html', source) : null);  // une page se montre telle qu'écrite
        refresh(target);
    }

    // Bouton ▶ de la barre du node : le code du node (après sa chaîne en amont) tourne sans ouvrir l'IDE, son résultat
    // s'écrit dans le node, puis ses sorties en aval se recalculent.
    async function runNode(target) {
        const code = codeOf(target);
        if (!code?.textContent.trim()) return { result: 'vide', lines: [] };
        const lang = code.dataset.lang || 'python';
        const lines = [];
        const result = lang === 'html' ? 'ok'
            : await runCode(lang, program(target, lang, code.textContent), text => lines.push(`${text}`.replace(/\n$/, '')));
        write(target, lang, code.textContent, rendered(lang, code.textContent, lines));
        await refresh(target);
        return { result, lines };
    }

    // Les sorties en aval de `start` (lui compris et les nodes de code qui le suivent) : chaque node non-code relié à un
    // node de code reçoit le résultat de la chaîne qui y mène, exécutée dans le navigateur.
    let refreshing = Promise.resolve();
    function refresh(start) {
        refreshing = refreshing.then(async () => {
            const lang = codeOf(start)?.dataset.lang;
            if (!lang || lang === 'html' || lang === 'bash') return;
            const code = [start], outputs = new Map();  // sortie → nodes de code qui l'alimentent
            for (let i = 0; i < code.length; i++) {
                links().filter(l => l.getAttribute('Node1') === code[i].id).map(l => ends(l, 'Node2')).filter(Boolean).forEach(next => {
                    if (codeOf(next)) {
                        if (codeOf(next).dataset.lang === lang && !code.includes(next)) code.push(next);
                    } else if (next.getAttribute('type') === 'text') {
                        outputs.set(next, [...(outputs.get(next) || []), code[i]]);
                    }
                });
            }
            for (const [target, sources] of outputs) {
                const lines = [];
                for (const source of sources) {
                    await runCode(lang, program(source, lang, codeOf(source).textContent), text => lines.push(`${text}`.replace(/\n$/, '')));
                }
                const pre = rendered(lang, '', lines);
                const input = target.children[0].children[0];
                input.replaceChildren(pre);
                target.setAttribute('textcontent', input.innerHTML);
                save(target);
            }
        }).catch(error => say(t('ide.outputError', { error: error.message }), 'error'));
        return refreshing;
    }

    async function execute_() {
        if (!editor || run.disabled) return;
        const code = editor.getValue();
        if (!code.trim()) return;
        run.disabled = true;
        const started = performance.now();
        const place = html() ? 'visionneuse' : 'navigateur';
        print(`▶ ${LANGUAGES.find(([v]) => v === language.value)[1]} · ${place}`, 'info');
        output = [];
        let result = 'ok';
        if (html()) preview.srcdoc = code;
        else result = await runCode(language.value, program(node, language.value, code), print);
        status.textContent = `${result === 'ok' ? 'terminé' : result} en ${Math.round(performance.now() - started)} ms`;
        status.className = `gi-status ${result === 'ok' ? 'ok' : 'bad'}`;
        run.disabled = false;
        if (!node) return;  // refermé pendant l'exécution : la fermeture a enregistré le code
        write(node, language.value, code, rendered(language.value, code, output));
        output = null;
        grow();  // write a remis le node à la taille du code affiché : il reprend celle de l'éditeur
        refresh(node);
        editor.focus();
    }

    language.addEventListener('change', showLanguage);
    run.addEventListener('click', execute_);
    clear.addEventListener('click', () => { out.replaceChildren(); status.textContent = ''; grow(); });
    done.addEventListener('click', close);
    box.addEventListener('keydown', event => event.stopPropagation());  // la saisie ne déclenche pas les raccourcis de Nodz
    // La molette sur l'éditeur fait défiler le code s'il dépasse, sinon elle zoome la carte comme ailleurs.
    box.addEventListener('wheel', event => {
        const scroller = editor?.getScrollerElement();
        if (scroller?.contains(event.target) && scroller.scrollHeight > scroller.clientHeight + 1 && !event.ctrlKey) return;
        event.preventDefault();
        svg.dispatchEvent(new WheelEvent('wheel', { deltaX: event.deltaX, deltaY: event.deltaY, deltaMode: event.deltaMode,
            clientX: event.clientX, clientY: event.clientY, ctrlKey: event.ctrlKey, shiftKey: event.shiftKey, bubbles: true, cancelable: true }));
    }, { passive: false });
    // Un clic hors du node (pas un glissé : la carte se déplace sans fermer) enregistre et referme l'éditeur.
    let press = null;
    document.addEventListener('pointerdown', event => {
        press = node && !box.contains(event.target) && !event.target.closest?.('#gardien-nodebar') ? [event.clientX, event.clientY] : null;
    }, true);
    document.addEventListener('pointerup', event => {
        if (press && Math.hypot(event.clientX - press[0], event.clientY - press[1]) < 5) close();
        press = null;
    }, true);
    // Un lien créé à la main depuis un node de code (pas au chargement : Nodz passe alors son id) : ses sorties se calculent.
    const nodzLink = window.createLink;
    window.createLink = function (a, b, id) {
        const link = nodzLink(a, b, id);
        if (!id && codeOf(a)) refresh(a);
        return link;
    };
    document.addEventListener('gardien-code', ({ detail }) => {
        const task = detail.action === 'run' ? runNode(detail.node) : open(detail.node);
        task.catch(error => say(`${detail.action === 'run' ? 'Exécution' : 'IDE'} : ${error.message}`, 'error'));
    });
    return { open, close };
}
