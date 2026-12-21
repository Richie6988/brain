// Cartes des autres outils (Markdown, texte indenté, OPML, FreeMind / Freeplane, XMind) : un arbre posé tel quel,
// rangé de gauche à droite (branches.js). Données tabulaires. Export : des nodes (sélection, ou ceux que les filtres gardent) en CSV, ouvert tel quel par
// Excel (séparateur « ; », BOM UTF-8). Import automatique : un dataset (CSV, TSV, JSON, Excel) devient un arbre de
// nodes sans réglage : la colonne du libellé et, s'il y en a une, la colonne de regroupement sont devinées ; chaque
// ligne devient un node (son libellé en gras, quelques autres colonnes dessous), rangé autour de son groupe, les
// groupes autour d'un node racine au nom du fichier.

import { api, endpoint } from './api.js';
import { arrange, layout } from './branches.js';
import { bulk } from './bulk.js';
import { attach } from './dropin.js';
import { t } from './i18n.js';
import { placeCode } from './ide.js';

const MAX_ROWS = 500;     // nodes posés au plus par import
const SHOWN_FIELDS = 3;   // colonnes affichées sous le libellé
const LABEL = /^(nom|name|titre|title|label|libell|intitul|text|texte|sujet|subject|produit|product|item)/i;
const GROUP = /^(cat[ée]gor|category|type|group|groupe|famille|family|statut|status|th[èe]me|topic|segment|r[ée]gion|pays|country)/i;
const COLORS = ['#4D96FF', '#33FF99', '#FFD93D', '#FF6B6B', '#C77DFF', '#FF9F45', '#4DD4C6', '#F15BB5'];

// --- export

const cell = value => {
    const text = String(value ?? '');
    return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function toCsv(rows) {
    const columns = [...new Set(rows.flatMap(row => Object.keys(row)))];
    return '﻿' + [columns, ...rows.map(row => columns.map(c => row[c]))].map(line => line.map(cell).join(';')).join('\r\n');
}

export function download(name, text, type = 'text/csv;charset=utf-8') {
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    link.addEventListener('click', event => event.stopPropagation());  // pas l'avertissement « lien externe » de Nodz
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// Ce que la page sait d'un node à l'écran : texte, type, couleur, forme, position, rappel, voisins.
export function describe(node) {
    const siblings = JSON.parse(node.getAttribute('siblings') || '[]');
    return {
        id: node.id, texte: (node.children[0]?.children[0]?.innerText || '').trim(), type: node.getAttribute('type'),
        couleur: node.getAttribute('color'), forme: node.getAttribute('shape'), x: Math.round(node.getAttribute('x')),
        y: Math.round(node.getAttribute('y')), rappel: node.getAttribute('notification') || '', verrou: node.getAttribute('lock') === '1' ? 'oui' : '',
        liens: siblings.join(' '),
    };
}

// Ce qu'un node porte en plus de son texte, pour que son CSV le redonne : l'image et le dessin (leurs données), le
// langage du code. Le fichier d'un document reste sur le serveur : son node revient en texte.
export function content(node) {
    const type = node.getAttribute('type');
    if (type === 'image') return { contenu: node.getAttribute('imagecontent') || '' };
    if (type === 'canvas') return { contenu: node.getAttribute('canvascontent') || '' };
    if (type === 'code') return { langage: node.querySelector('code')?.dataset.lang || '' };
    return {};
}

export const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');

// --- import

// CSV ou TSV : le séparateur le plus présent hors guillemets dans la première ligne ; guillemets doublés, retours
// à la ligne dans une cellule.
export function parseDelimited(text) {
    text = text.replace(/^﻿/, '');
    const first = text.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, '');
    const separator = [';', '\t', ',', '|'].map(s => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const lines = [];
    let row = [], value = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quoted) {
            if (c === '"' && text[i + 1] === '"') { value += '"'; i++; } else if (c === '"') quoted = false; else value += c;
        } else if (c === '"' && !value) quoted = true;
        else if (c === separator) { row.push(value); value = ''; }
        else if (c === '\n' || c === '\r') {
            if (c === '\r' && text[i + 1] === '\n') i++;
            row.push(value);
            if (row.some(v => v.trim())) lines.push(row);
            row = []; value = '';
        } else value += c;
    }
    row.push(value);
    if (row.some(v => v.trim())) lines.push(row);
    const [head = [], ...body] = lines;
    const names = head.map((h, i) => h.trim() || `colonne ${i + 1}`);
    return body.map(values => Object.fromEntries(names.map((name, i) => [name, (values[i] ?? '').trim()])));
}

// Les lignes d'un fichier : objets {colonne: valeur}. Excel est lu par le serveur.
export async function readRows(file) {
    const name = file.name.toLowerCase();
    if (/\.(xlsx|xlsm)$/.test(name)) {
        const form = new FormData();
        form.append('file', file);
        const response = await fetch(endpoint('toolbox/dataset'), { method: 'POST', body: form, credentials: 'same-origin',
            headers: { 'X-CSRFToken': (document.cookie.match(/(?:^|;\s*)nodz_csrftoken=([^;]+)/) || [])[1] || '' } });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || t('ds.badExcel'));
        return data.rows;
    }
    const text = await file.text();
    if (name.endsWith('.json')) {
        const data = JSON.parse(text);
        const list = Array.isArray(data) ? data : Object.values(data).find(Array.isArray) || [];
        return list.filter(r => r && typeof r === 'object').map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v ?? '')])));
    }
    return parseDelimited(text);
}

// Les colonnes devinées : le libellé (nommé comme tel, sinon la colonne de texte la plus variée) et le regroupement
// (nommé comme tel, sinon une colonne de texte de 2 à 12 valeurs qui se répètent).
export function shape(rows) {
    const columns = [...new Set(rows.flatMap(r => Object.keys(r)))];
    const stats = columns.map(c => {
        const values = rows.map(r => r[c] ?? '').filter(Boolean);
        const numeric = values.length && values.every(v => !Number.isNaN(Number(String(v).replace(',', '.'))));
        return { c, distinct: new Set(values).size, filled: values.length, numeric };
    });
    const texts = stats.filter(s => !s.numeric && s.filled);
    const label = (texts.find(s => LABEL.test(s.c)) || [...texts].sort((a, b) => b.distinct - a.distinct)[0] || stats[0])?.c;
    const groupable = s => s.c !== label && !s.numeric && s.distinct >= 2 && s.distinct <= Math.min(12, Math.max(2, rows.length / 2));
    const group = (stats.find(s => GROUP.test(s.c) && groupable(s)) || stats.find(groupable))?.c || null;
    const details = columns.filter(c => c !== label && c !== group).slice(0, SHOWN_FIELDS);
    return { label, group, details };
}

const escape = text => String(text).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

// Aucun lien ne passe sur un node. Autour d'un parent, un anneau aussi grand qu'il le faut (un node de texte grandit
// avec son texte jusqu'à ~2 × KID de large) et une place laissée vide face à la racine ; à partir de STAGGER lignes,
// deux anneaux en quinconce, plus serrés : chaque lien vers l'extérieur passe entre deux nodes de l'intérieur, à
// CLEAR de chacun (la même règle que la Répulsion, physics.js).
const KID = 175, CLEAR = 40, GAP = 50, STAGGER = 16;
function rings(count) {  // rayons des anneaux de `count` nodes : [intérieur, extérieur]
    const inner = Math.max(240, ((count + 1) * (count >= STAGGER ? KID + CLEAR : 2 * KID + GAP)) / (2 * Math.PI));
    return [inner, count >= STAGGER ? inner + 2 * KID + GAP : inner];
}

// L'arbre posé dans la dimension, autour du centre de la vue : racine, groupes en cercle, lignes en anneaux.
export async function plant(rows, title, { bridge, center }) {
    const taken = rows.slice(0, MAX_ROWS);
    const { label, group, details } = shape(taken);
    const groups = new Map();
    taken.forEach(row => {
        const key = group ? row[group] || '(sans valeur)' : '';
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
    });
    const refs = [];
    const put = async (ref, x, y, text, color, form) => {
        await bridge.perform({ op: 'create', ref, x: Math.round(x), y: Math.round(y), text, color, shape: form });
        refs.push(ref);
    };
    await put('ds-root', center.x, center.y, `📊 <b>${escape(title)}</b><br>${taken.length} lignes${group ? ` · par ${escape(group)}` : ''}`, '#6848A6', 'square');
    const hubs = [...groups.keys()];
    // Groupes assez loin de la racine et les uns des autres pour que leurs anneaux ne se touchent pas.
    const reach = Math.max(...[...groups.values()].map(items => rings(items.length)[1]));
    const spread = !group ? 0 : hubs.length < 2 ? reach + 420 : Math.max(reach + 420, (reach + 260) / Math.sin(Math.PI / hubs.length));
    let row = 0;
    for (const [g, key] of hubs.entries()) {
        const angle = (2 * Math.PI * g) / hubs.length - Math.PI / 2;
        const hub = { x: center.x + spread * Math.cos(angle), y: center.y + spread * Math.sin(angle) };
        const color = COLORS[g % COLORS.length];
        let parent = 'ds-root';
        if (group) {
            parent = `ds-g${g}`;
            await put(parent, hub.x, hub.y, `<b>${escape(key)}</b><br>${groups.get(key).length}`, color, 'square');
            await bridge.perform({ op: 'link', source: 'ds-root', target: parent });
        }
        const items = groups.get(key), around = rings(items.length);
        for (const [slot, item] of items.entries()) {
            // La place 0 (face à la racine) reste vide : le lien racine → groupe y passe, et en quinconce la première et
            // la dernière ligne, toutes deux à l'intérieur, ne se touchent pas.
            const a = angle + Math.PI + (2 * Math.PI * (slot + 1)) / (items.length + 1);
            const radius = around[slot % 2];
            const ref = `ds-r${row++}`;
            const extra = details.filter(c => item[c]).map(c => `<br>${escape(c)} : ${escape(String(item[c]).slice(0, 60))}`).join('');
            await put(ref, hub.x + radius * Math.cos(a), hub.y + radius * Math.sin(a), `<b>${escape(String(item[label] ?? '').slice(0, 80) || '(vide)')}</b>${extra}`,
                group ? color : COLORS[row % COLORS.length]);
            await bridge.perform({ op: 'link', source: parent, target: ref });
        }
    }
    return { refs, label, group, total: rows.length, placed: taken.length };
}

// Un CSV (ou un JSON) au format de l'export de Nodz (describe et content : texte, type, couleur, forme, x, y, verrou,
// liens, contenu, fichier, langage) : chaque ligne redevient le node qu'elle décrit, à sa place relative autour du
// centre de la vue, relié comme avant ; pas un node qui afficherait ces colonnes en texte. Selon le type :
// - image, file : `contenu` est une adresse data: ou http(s), le fichier qu'elle donne (nommé `fichier`) devient
//   l'image ou le document du node, PDF, Word, PowerPoint, Excel, vidéo ou 3D, comme s'il avait été choisi ;
// - canvas : `contenu` est le dessin (le JSON de canvascontent) ;
// - code : le texte est le code, `langage` son langage (python par défaut).
// Un contenu illisible laisse un node de texte.
const OWN = ['texte', 'couleur', 'forme', 'x', 'y'];
const SOURCE = /^(data:|https?:\/\/)/i;

async function fileOf(row) {
    const response = await fetch(row.contenu, { credentials: 'omit' });
    if (!response.ok) throw new Error(`${response.status}`);
    const blob = await response.blob();
    return new File([blob], row.fichier || `${row.type}.${(blob.type.split('/')[1] || 'bin').replace(/\W.*/, '')}`, { type: blob.type });
}
export const ownExport = rows => rows.length > 0 && OWN.every(c => c in rows[0]);

// Les lignes d'une même dimension (colonne `dimension`), posées ensemble autour de `center`.
async function place(rows, { bridge, center }, refs, start) {
    const mid = axis => {
        const values = rows.map(r => Number(r[axis]) || 0);
        return (Math.min(...values) + Math.max(...values)) / 2;
    };
    const mx = mid('x'), my = mid('y');
    let unread = 0;
    const loading = [];  // images et documents encore en lecture ou en envoi
    for (const [k, row] of rows.entries()) {
        const ref = `cv-${start + k}`;
        refs.set(row.id || ref, { ref, layer: layerNumber });
        await bridge.perform({ op: 'create', ref, x: Math.round(center.x + (Number(row.x) || 0) - mx), y: Math.round(center.y + (Number(row.y) || 0) - my),
            text: escape(row.texte || '').replace(/\r?\n/g, '<br>'), color: /^#[0-9a-f]{3,8}$/i.test(row.couleur) ? row.couleur : undefined,
            shape: ['circle', 'square'].includes(row.forme) ? row.forme : undefined });
        const node = document.getElementById(bridge.idOf(ref));
        if (row.type === 'code') {
            await bridge.perform({ op: 'set_type', ref, content_type: 'code' });
            placeCode(node, row.langage || 'python', row.texte || '');
        } else if (['image', 'file'].includes(row.type) && SOURCE.test(row.contenu || '')) {
            try {
                await attach(bridge, ref, await fileOf(row));
                loading.push(node);
            } catch {
                unread++;
            }
        } else if (row.type === 'canvas') {
            await bridge.perform({ op: 'set_type', ref, content_type: 'canvas' });
            if (row.contenu) node.setAttribute('canvascontent', row.contenu);  // le canevas se redessine seul (canvas.js)
            save(node);
        }
        if (row.verrou === 'oui') await bridge.perform({ op: 'style', ref, lock: true });
    }
    const done = new Set();
    for (const row of rows) {
        for (const other of String(row.liens || '').split(/\s+/).filter(id => refs.get(id)?.layer === layerNumber)) {
            const pair = [row.id, other].sort().join(' ');
            if (other === row.id || done.has(pair)) continue;
            done.add(pair);
            await bridge.perform({ op: 'link', source: refs.get(row.id).ref, target: refs.get(other).ref });
        }
    }
    // Avant de quitter la dimension : chaque image lue, chaque document envoyé (au plus une minute).
    await new Promise(resolve => setTimeout(resolve, 50));
    const ready = node => (node.getAttribute('type') === 'image' ? (node.getAttribute('imagecontent') || '').startsWith('data:')
        : node.querySelector('.waitingspinner')?.style.display !== 'block');
    for (const end = Date.now() + 60_000; loading.some(n => !ready(n)) && Date.now() < end;) await new Promise(resolve => setTimeout(resolve, 100));
    return unread;
}

// Plusieurs dimensions (colonne `dimension`) : la première se pose dans la dimension ouverte (qui en prend le nom si
// elle est vide), chacune des autres dans une dimension neuve à son nom ; un lien entre deux dimensions devient un
// portail. La vue revient ensuite dans la dimension de départ.
export async function restore(rows, { bridge, center }) {
    const taken = rows.slice(0, MAX_ROWS);
    const groups = new Map();
    taken.forEach(row => {
        const key = String(row.dimension ?? '').trim();
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(row);
    });
    const home = layerNumber, empty = !document.querySelector('.node-group');
    const refs = new Map();  // id d'une ligne → { ref, layer }
    let unread = 0, start = 0, moved = false;
    for (const [g, [name, list]] of [...groups].entries()) {
        if (g) await bridge.perform({ op: 'dimension', name });
        else if (name && empty) await bridge.perform({ op: 'name_dimension', name });
        moved ||= g > 0 || Boolean(name && empty);
        unread += await bulk(() => place(list, { bridge, center: g ? bridge.center() : center }, refs, start));
        start += list.length;
    }
    const portals = new Set();
    for (const row of taken.filter(r => refs.has(r.id))) {
        for (const other of String(row.liens || '').split(/\s+/).filter(id => refs.has(id) && refs.get(id).layer !== refs.get(row.id).layer)) {
            const pair = [row.id, other].sort().join(' ');
            if (portals.has(pair)) continue;
            portals.add(pair);
            await api.request('POST', 'toolbox/portal', { a: bridge.idOf(refs.get(row.id).ref), b: bridge.idOf(refs.get(other).ref) }).catch(() => unread++);
        }
    }
    if (moved || portals.size) {  // la dimension de départ relue : son nom, ses portails
        await (layerNumber === home ? bridge.reload() : bridge.enter(home));
    }
    return { refs: [...refs.values()].filter(r => r.layer === home).map(r => r.ref), total: rows.length, placed: taken.length, unread,
        dimensions: groups.size, portals: portals.size };
}

// --- cartes (arbres)

const OUTLINE = /\.(md|markdown|txt|opml|mm|xmind)$/i;
const MAX_TOPICS = 800;
const clean = text => String(text || '').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)').replace(/(\*\*|__|`)/g, '').replace(/\s+/g, ' ').trim();

// Markdown (titres, listes) ou texte indenté (tabulations ou espaces) : la profondeur de chaque ligne fait l'arbre.
export function parseIndented(text, markdown) {
    const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim() && !/^\s*(---|```|<!--)/.test(l));
    const headings = lines.map(l => l.match(/^(#{1,6})\s/)?.[1].length).filter(Boolean);
    const top = headings.length ? Math.min(...headings) : 1;
    const spaces = lines.map(l => l.match(/^( +)\S/)?.[1].length).filter(Boolean);
    const unit = spaces.length ? Math.min(...spaces) : 2;
    let base = 0;  // profondeur sous le dernier titre, où se rangent listes et paragraphes
    const items = lines.map(l => {
        const heading = markdown && l.match(/^(#{1,6})\s+(.*)$/);
        if (heading) {
            base = heading[1].length - top + 1;
            return { depth: base - 1, text: clean(heading[2]) };
        }
        const indent = l.match(/^[\t ]*/)[0].replace(/\t/g, ' '.repeat(unit)).length;
        const bullet = l.trim().replace(/^([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, '');
        return { depth: (markdown ? base : 0) + Math.round(indent / unit), text: clean(bullet) };
    });
    return nest(items);
}

// Une liste à plat {depth, text} devient un arbre {text, kids} ; plusieurs racines : une racine commune.
function nest(items) {
    const root = { text: '', kids: [] }, stack = [{ depth: -1, node: root }];
    items.filter(i => i.text).forEach(({ depth, text }) => {
        while (stack.length > 1 && stack[stack.length - 1].depth >= depth) stack.pop();
        const node = { text, kids: [] };
        stack[stack.length - 1].node.kids.push(node);
        stack.push({ depth, node });
    });
    return root.kids.length === 1 ? root.kids[0] : root;
}

function parseXml(text, tag, label) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error(t('ds.badXml'));
    const walk = el => ({ text: clean(label(el)), kids: [...el.children].filter(c => c.tagName === tag).map(walk) });
    const start = tag === 'outline' ? doc.querySelector('body') : doc.documentElement;
    const kids = [...(start?.children || [])].filter(c => c.tagName === tag).map(walk);
    return kids.length === 1 ? kids[0] : { text: doc.querySelector('head > title')?.textContent || '', kids };
}
const freemindText = el => el.getAttribute('TEXT') || [...el.children].find(c => c.tagName === 'richcontent')?.textContent || '';

// L'arbre d'un fichier de carte. XMind (une archive) est lu par le serveur.
export async function readOutline(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith('.xmind')) {
        const form = new FormData();
        form.append('file', file);
        const response = await fetch(endpoint('toolbox/outline'), { method: 'POST', body: form, credentials: 'same-origin',
            headers: { 'X-CSRFToken': (document.cookie.match(/(?:^|;\s*)nodz_csrftoken=([^;]+)/) || [])[1] || '' } });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || t('ds.badXmind'));
        return data.tree;
    }
    const text = await file.text();
    if (name.endsWith('.opml')) return parseXml(text, 'outline', el => el.getAttribute('text') || el.getAttribute('title') || '');
    if (name.endsWith('.mm')) return parseXml(text, 'node', freemindText);
    return parseIndented(text, /\.(md|markdown)$/.test(name));
}

// L'arbre posé autour du centre de la vue, puis rangé avec la vraie taille de ses nodes.
export async function plantTree(root, title, { bridge, center }) {
    if (!root.text) root.text = title;
    let count = 0;
    const tag = (t, depth = 0) => {
        if (count >= MAX_TOPICS) return null;
        t.id = `ot-${count++}`;
        t.depth = depth;
        t.kids = t.kids.map(k => tag(k, depth + 1)).filter(Boolean);
        return t;
    };
    tag(root);
    const spots = layout(root, center, () => ({ w: 90, h: 45 }));
    const walk = async (t, parent) => {
        const p = spots.get(t.id);
        await bridge.perform({ op: 'create', ref: t.id, x: Math.round(p.x), y: Math.round(p.y),
            text: t.depth ? escape(t.text.slice(0, 300)) : `<b>${escape(t.text.slice(0, 300))}</b>`,
            color: COLORS[Math.min(t.depth, COLORS.length - 1)], shape: t.depth < 2 ? 'square' : undefined });
        if (parent) await bridge.perform({ op: 'link', source: parent, target: t.id });
        for (const k of t.kids) await walk(k, t.id);
    };
    await walk(root, null);
    const rootNode = document.getElementById(bridge.idOf(root.id));
    if (rootNode) await arrange(rootNode);
    return { refs: [...spots.keys()], placed: count };
}

// Import d'un fichier (panneau Importer / Exporter, exchange.js) : choisir un fichier, l'arbre se pose, la caméra le cadre.
// Pas de bouton de plus dans le dock : il en changerait la largeur, et le dock est la zone des gestes de l'univers.
export function createDataset({ bridge, say, onDone = () => {} }) {
    const picker = Object.assign(document.createElement('input'), { type: 'file', hidden: true,
        accept: '.csv,.tsv,.json,.xlsx,.xlsm,.md,.markdown,.txt,.opml,.mm,.xmind' });
    document.body.append(picker);
    picker.addEventListener('change', () => {
        const file = picker.files[0];
        picker.value = '';
        if (file) take(file);
    });

    // Une carte ou un tableau posé autour de `center` (centre de la vue, ou point de dépôt : dropin.js).
    async function take(file, center = bridge.center()) {
        try {
            if (OUTLINE.test(file.name)) {  // une carte : son arbre tel quel
                const root = await readOutline(file);
                say(t('ds.importMap', { name: file.name }));
                const done = await bulk(() => plantTree(root, file.name.replace(/\.[^.]+$/, ''), { bridge, center }));  // enregistrés groupés
                say(t('ds.tree', { n: done.placed, max: done.placed >= MAX_TOPICS ? ` (${t('ds.atMost', { n: MAX_TOPICS })})` : '' }));
                return onDone(done.refs);
            }
            const rows = await readRows(file);
            if (!rows.length) return say(t('ds.noRows', { name: file.name }), 'error');
            say(t('ds.importing', { name: file.name, n: Math.min(rows.length, MAX_ROWS) }));
            if (ownExport(rows)) {  // un export de Nodz : les nodes tels qu'ils étaient
                const back = await restore(rows, { bridge, center });  // enregistrés groupés, dimension par dimension
                const max = back.total > back.placed ? ` (${t('ds.atMost', { n: MAX_ROWS })})` : '';
                say(back.dimensions > 1 ? t('ds.restoredDims', { n: back.placed, d: back.dimensions, p: back.portals, max }) : t('ds.restored', { n: back.placed, max }));
                if (back.unread) say(t('ds.unread', { n: back.unread }), 'error');
                return onDone(back.refs);
            }
            const done = await bulk(() => plant(rows, file.name.replace(/\.[^.]+$/, ''), { bridge, center }));
            say(t('ds.placed', { n: done.placed, label: done.label, group: done.group ? t('ds.grouped', { group: done.group }) : '',
                left: done.total > done.placed ? t('ds.left', { n: done.total - done.placed, max: MAX_ROWS }) : '' }));
            onDone(done.refs);
        } catch (error) {
            say(`${file.name} : ${error.message}`, 'error');
        }
    }

    // Éclater en nodes (barre d'un node document) : son plan (titres, diapositives, signets) en arbre à sa droite,
    // relié à lui ; le document reste entier.
    document.addEventListener('gardien-split', async ({ detail: { node } }) => {
        const name = node.getAttribute('filename') || '';
        try {
            const response = await fetch(endpoint(`toolbox/headings?id=${encodeURIComponent(node.id)}`), { credentials: 'same-origin' });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error);
            if (!data.kids.length) return say(t('doc.splitNone', { name }), 'error');
            const r = node.getBoundingClientRect();
            const center = bridge.at(r.right + Math.max(160, r.width), r.top + r.height / 2);
            const root = { text: name.replace(/\.[^.]+$/, ''), kids: data.kids };
            const done = await bulk(async () => {
                const tree = await plantTree(root, name, { bridge, center });
                await bridge.perform({ op: 'link', source: node.id, target: root.id });
                return tree;
            });
            say(t('ds.tree', { n: done.placed, max: '' }));
            onDone([node.id, ...done.refs]);
        } catch (error) {
            say(`${name} : ${error.message}`, 'error');
        }
    });
    return { pick: () => picker.click(), take };
}
