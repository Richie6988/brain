// Documents des nodes : PDF, Word, Excel et PowerPoint dessinés par le navigateur, dans le node, page par page, et leur
// vue en grand. Plus de conversion au serveur (il rend le fichier d'origine) ni d'iframe du lecteur PDF dans chaque node.
// - PDF : pdf.js dessine la page courante dans un canevas, à la résolution de l'écran (redessinée plus fine après un zoom).
// - Word (docx-preview), PowerPoint (pptx-preview), Excel et CSV (SheetJS) : rendus une fois dans un cadre de préparation
//   hors de l'écran (un node caché par le dispatcher ne se mesure pas), puis leur HTML passe dans un cadre isolé du node
//   (sans scripts), qui montre une page, une diapositive ou une feuille à la fois.
// - Vue en grand (double-clic sur le node, ou Agrandir dans sa barre) : le lecteur PDF du navigateur (recherche, zoom,
//   impression ; pdf.js s'il n'y en a pas), sinon le même HTML en entier, avec les onglets des feuilles.
// Le node prend la forme de sa page (attribut ratio, enregistré) ; ‹ › de sa barre tournent les pages.
// Les bibliothèques (static/vendor) ne se chargent qu'au premier document de leur format.
// - Vidéo : lue par le navigateur dans le node ; un clic au centre la lance ou l'arrête (glisser déplace toujours le node),
//   Lecture dans sa barre, plein écran avec les contrôles par double-clic ou Agrandir.
// - Modèle 3D (STL, OBJ, PLY, GLB) : model3d.js.

import { t } from './i18n.js';
import { MODEL, viewModel } from './model3d.js';

const VENDOR = `${NODZ_BASE}/static/vendor`;
const PDFJS = `${VENDOR}/pdfjs-4.10.38`;
export const VIDEO = /\.(mp4|webm|mov|m4v|ogv)$/i;
const KINDS = [['video', VIDEO], ['model', MODEL], ['pdf', /\.pdf$/i], ['word', /\.docx$/i], ['sheet', /\.(xlsx|xlsm|xls|ods|csv)$/i], ['slides', /\.pptx$/i]];
const SIDE = 280;          // côté d'un node à son premier document : à surface égale, la forme suit ensuite la page
const SHEET_RATIO = 1.414; // un classeur : une feuille A4 couchée
const SHEET_VIEW = 760;    // px de tableau montrés dans la largeur du node
const SLIDE_WIDTH = 960;   // px d'une diapositive rendue
const MAX_PIXELS = 2400;   // largeur maximale d'une page PDF dessinée dans un node
const SHARPEN = 300;       // ms après le dernier cran de molette : les pages trop floues sont redessinées

const docs = new Map();    // node → document
const kindOf = name => KINDS.find(([, pattern]) => pattern.test(name || ''))?.[0] || 'other';
const extension = name => (/\.([^.]{1,5})$/.exec(name || '')?.[1] || 'DOC').toUpperCase();

const loaded = new Map();
const script = src => {
    if (!loaded.has(src)) {
        loaded.set(src, new Promise((resolve, reject) => {
            document.head.append(Object.assign(document.createElement('script'), { src, onload: resolve, onerror: () => reject(new Error(src)) }));
        }));
    }
    return loaded.get(src);
};
let pdfjs = null;
const loadPdf = () => (pdfjs ??= import(`${PDFJS}/pdf.min.js`).then(lib => {
    lib.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.js`;
    return lib;
}));
const openPdf = async data => (await loadPdf()).getDocument({ data, standardFontDataUrl: `${PDFJS}/standard_fonts/`, isEvalSupported: false }).promise;

// --- rendus HTML (Word, PowerPoint, classeurs), préparés hors de l'écran

// Cadre isolé : sandbox sans scripts, même origine (la page le remplit et le mesure).
function frame(width) {
    const box = Object.assign(document.createElement('iframe'), { className: 'gd-stage', tabIndex: -1 });
    box.setAttribute('sandbox', 'allow-same-origin');
    box.setAttribute('aria-hidden', 'true');
    box.style.width = `${width}px`;
    document.body.append(box);
    const doc = box.contentDocument;
    doc.open();
    doc.write('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>');
    doc.close();
    return box;
}

const BASE_CSS = 'html, body { margin: 0; } body { font-family: Calibri, Carlito, Arial, sans-serif; }';
// Classeurs : une table par feuille, quadrillée comme un tableur, la première ligne en en-tête.
const SHEET_CSS = `${BASE_CSS}
table { border-collapse: collapse; font: 13px Calibri, Carlito, Arial, sans-serif; color: #1f2937; background: #fff; }
td { border: 1px solid #d4d4d8; padding: 3px 8px; white-space: nowrap; max-width: 340px; overflow: hidden; text-overflow: ellipsis; }
tr:first-child td { background: #eef2f7; font-weight: 600; position: sticky; top: 0; }
td[t="n"] { text-align: right; font-variant-numeric: tabular-nums; }`;

async function renderWord(blob) {
    await script(`${VENDOR}/jszip-3.10.1/jszip.min.js`);
    await script(`${VENDOR}/docx-preview-0.3.5/docx-preview.min.js`);
    const box = frame(900), doc = box.contentDocument;
    try {
        await window.docx.renderAsync(await blob.arrayBuffer(), doc.body, doc.head,
            { inWrapper: true, breakPages: true, ignoreLastRenderedPageBreak: false, useBase64URL: true, renderComments: false });
        const sections = [...doc.querySelectorAll('section.docx')];
        if (!sections.length) throw new Error('docx vide');
        const width = sections[0].offsetWidth, height = parseFloat(sections[0].style.minHeight) * 96 / 72 || width * 1.414;
        // Une section sans saut de page peut être plus haute qu'une page : elle compte autant de pages que de hauteurs.
        const pages = sections.flatMap((section, index) => Array.from({ length: Math.max(1, Math.round(section.offsetHeight / height)) }, (_, k) => ({ index, shift: k * height })));
        return { html: doc.documentElement.outerHTML, selector: 'section.docx', pages, width, ratio: width / height };
    } finally {
        box.remove();
    }
}

// PowerPoint : pptx-preview dessine les diapositives fidèlement ; s'il échoue (graphique, SmartArt, forme qu'il ne
// connaît pas), le rendu simple prend le relais, pour que toute présentation lisible s'affiche.
async function renderSlides(blob) {
    try {
        return await renderSlidesRich(blob);
    } catch (error) {
        console.warn('pptx-preview : rendu simple', error);
        return renderSlidesPlain(blob);
    }
}

async function renderSlidesRich(blob) {
    await script(`${VENDOR}/pptx-preview-1.0.7/pptx-preview.umd.js`);
    const box = frame(SLIDE_WIDTH + 40), doc = box.contentDocument;
    try {
        const host = doc.createElement('div');
        doc.body.append(host);
        const previewer = window.pptxPreview.init(host, { width: SLIDE_WIDTH, mode: 'list' });
        await previewer.preview(await blob.arrayBuffer());
        const slides = [...host.querySelectorAll('.pptx-preview-slide-wrapper')];
        if (!slides.length) throw new Error('pptx vide');
        const width = slides[0].offsetWidth, height = slides[0].offsetHeight;
        slides.forEach(slide => slide.classList.add('gd-slide'));
        return { html: doc.documentElement.outerHTML, selector: '.gd-slide', pages: slides.map((_, index) => ({ index, shift: 0 })), width, ratio: width / height };
    } finally {
        box.remove();
    }
}

// Rendu simple d'un .pptx, lu par JSZip : chaque diapositive est une page à son format, son fond uni, ses zones de
// texte, ses images et ses tableaux à leur place (positions en EMU, celles du masque pour les espaces réservés). Les
// graphiques sont remplacés par leur cadre. Tout le texte est échappé par le DOM.
const EMU = 914400 / 96;  // EMU par px CSS
// Couleurs du thème Office par défaut, pour les formes colorées par leur thème
const THEME = { accent1: '#4472C4', accent2: '#ED7D31', accent3: '#A5A5A5', accent4: '#FFC000', accent5: '#5B9BD5', accent6: '#70AD47',
    dk1: '#000000', lt1: '#FFFFFF', dk2: '#44546A', lt2: '#E7E6E6', tx1: '#000000', bg1: '#FFFFFF', tx2: '#44546A', bg2: '#E7E6E6' };
async function renderSlidesPlain(blob) {
    await script(`${VENDOR}/jszip-3.10.1/jszip.min.js`);
    const zip = await window.JSZip.loadAsync(blob);
    const xml = async path => {
        const file = zip.file(path);
        return file ? new DOMParser().parseFromString(await file.async('string'), 'application/xml') : null;
    };
    const near = (path, target) => new URL(target, `http://x/${path}`).pathname.slice(1);  // chemin relatif → chemin de l'archive
    const relsOf = async path => {
        const rels = await xml(path.replace(/([^/]+)$/, '_rels/$1.rels'));
        return new Map([...(rels?.getElementsByTagName('Relationship') || [])].map(r => [r.getAttribute('Id'), { target: near(path, r.getAttribute('Target')), type: r.getAttribute('Type') }]));
    };
    const all = (el, name) => [...(el?.getElementsByTagNameNS('*', name) || [])];
    const one = (el, name) => all(el, name)[0] || null;
    const kids = (el, names) => [...(el?.children || [])].filter(c => names.includes(c.localName));
    const presentation = await xml('ppt/presentation.xml');
    if (!presentation) throw new Error('pptx illisible');
    const size = one(presentation, 'sldSz');
    const cx = +size?.getAttribute('cx') || 12192000, cy = +size?.getAttribute('cy') || 6858000;
    const scale = SLIDE_WIDTH / (cx / EMU), height = Math.round(SLIDE_WIDTH * cy / cx);
    const px = emu => `${((+emu || 0) / EMU * scale).toFixed(1)}px`;
    const rels = await relsOf('ppt/presentation.xml');
    const paths = all(presentation, 'sldId').map(id => rels.get(id.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'))?.target).filter(Boolean);
    const box = frame(SLIDE_WIDTH + 40), doc = box.contentDocument;
    const media = new Map();
    const picture = async path => {
        if (!media.has(path)) {
            const file = zip.file(path);
            const type = /\.(png|gif|bmp|webp)$/i.exec(path)?.[1].toLowerCase() || (/\.svg$/i.test(path) ? 'svg+xml' : 'jpeg');
            media.set(path, file ? `data:image/${type};base64,${await file.async('base64')}` : '');
        }
        return media.get(path);
    };
    const color = el => {
        const rgb = one(el, 'srgbClr')?.getAttribute('val');
        if (rgb && /^[0-9a-f]{6}$/i.test(rgb)) return `#${rgb}`;
        return THEME[one(el, 'schemeClr')?.getAttribute('val')] || '';
    };
    // Position d'une forme : la sienne, sinon celle de l'espace réservé du même type dans la mise en page puis le masque.
    const placed = (shape, layouts) => {
        const own = one(kids(shape, ['spPr', 'grpSpPr'])[0], 'xfrm') || kids(shape, ['xfrm'])[0];
        if (own && one(own, 'off')) return own;
        const ph = one(shape, 'ph');
        if (!ph) return null;
        const type = ph.getAttribute('type') || 'body', idx = ph.getAttribute('idx');
        for (const layout of layouts) {
            const match = all(layout, 'ph').find(p => (idx && p.getAttribute('idx') === idx) || (p.getAttribute('type') || 'body') === type);
            let holder = match;
            while (holder && holder.localName !== 'sp') holder = holder.parentNode;
            const xfrm = one(holder, 'xfrm');
            if (xfrm && one(xfrm, 'off')) return xfrm;
        }
        return null;
    };
    try {
        doc.head.append(Object.assign(doc.createElement('style'), { textContent: `${BASE_CSS}
.gd-slide { position: relative; overflow: hidden; width: ${SLIDE_WIDTH}px; height: ${height}px; background: #fff; color: #1f2937; }
.gd-slide > div, .gd-slide > img, .gd-slide > table { position: absolute; box-sizing: border-box; }
.gd-slide p { margin: 0; line-height: 1.15; white-space: pre-wrap; overflow-wrap: break-word; }
.gd-slide table { border-collapse: collapse; } .gd-slide td { border: 1px solid #9ca3af; padding: 2px 6px; vertical-align: top; }
.gd-chart { display: flex; align-items: center; justify-content: center; border: 1px dashed #9ca3af; color: #6b7280; }` }));
        for (const path of paths) {
            const slide = await xml(path);
            if (!slide) continue;
            const links = await relsOf(path);
            const layoutPath = [...links.values()].find(l => /slideLayout/.test(l.type))?.target;
            const layout = layoutPath ? await xml(layoutPath) : null;
            const masterPath = layoutPath ? [...(await relsOf(layoutPath)).values()].find(l => /slideMaster/.test(l.type))?.target : null;
            const layouts = [layout, masterPath ? await xml(masterPath) : null].filter(Boolean);
            const page = doc.createElement('div');
            page.className = 'gd-slide';
            const bg = color(one(slide, 'bg')) || layouts.map(l => color(one(l, 'bg'))).find(Boolean);
            if (bg) page.style.background = bg;
            const title = shape => /^(title|ctrTitle)$/.test(one(shape, 'ph')?.getAttribute('type') || '');
            // Une forme et ses enfants ; `map` ramène les coordonnées d'un groupe à celles de la diapositive.
            const draw = async (shape, map) => {
                const name = shape.localName;
                if (name === 'grpSp') {
                    const xfrm = one(kids(shape, ['grpSpPr'])[0], 'xfrm');
                    const off = one(xfrm, 'off'), ext = one(xfrm, 'ext'), chOff = one(xfrm, 'chOff'), chExt = one(xfrm, 'chExt');
                    const kx = (+ext?.getAttribute('cx') || 1) / (+chExt?.getAttribute('cx') || +ext?.getAttribute('cx') || 1);
                    const ky = (+ext?.getAttribute('cy') || 1) / (+chExt?.getAttribute('cy') || +ext?.getAttribute('cy') || 1);
                    const inner = (x, y, w, h) => map(+off?.getAttribute('x') + (x - (+chOff?.getAttribute('x') || 0)) * kx,
                        +off?.getAttribute('y') + (y - (+chOff?.getAttribute('y') || 0)) * ky, w * kx, h * ky);
                    for (const child of kids(shape, ['sp', 'pic', 'grpSp', 'graphicFrame'])) await draw(child, inner);
                    return;
                }
                const xfrm = placed(shape, layouts);
                if (!xfrm) return;
                const off = one(xfrm, 'off'), ext = one(xfrm, 'ext');
                const [x, y, w, h] = map(+off.getAttribute('x'), +off.getAttribute('y'), +ext?.getAttribute('cx') || 0, +ext?.getAttribute('cy') || 0);
                let el = null;
                if (name === 'pic') {
                    const id = one(shape, 'blip')?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
                    const source = links.get(id)?.target;
                    if (!source) return;
                    el = doc.createElement('img');
                    el.src = await picture(source);
                    el.style.objectFit = 'fill';
                } else if (name === 'graphicFrame') {
                    const table = one(shape, 'tbl');
                    if (table) {
                        el = doc.createElement('table');
                        all(table, 'tr').forEach(row => {
                            const tr = el.insertRow();
                            kids(row, ['tc']).forEach(cell => { tr.insertCell().textContent = all(cell, 't').map(t => t.textContent).join(' '); });
                        });
                        el.style.fontSize = `${(14 * scale).toFixed(1)}px`;
                    } else {
                        el = doc.createElement('div');
                        el.className = 'gd-chart';
                        el.textContent = one(shape, 'chart') ? 'Graphique' : '';
                    }
                } else if (name === 'sp') {
                    const body = one(shape, 'txBody');
                    const spPr = kids(shape, ['spPr'])[0];
                    // remplissage propre, sinon celui du style de la forme (couleur du thème Office)
                    const fill = color(kids(spPr, ['solidFill'])[0]) || (one(spPr, 'prstGeom') && !kids(spPr, ['noFill']).length ? color(one(kids(shape, ['style'])[0], 'fillRef')) : '');
                    if (!body && !fill) return;
                    el = doc.createElement('div');
                    if (fill) el.style.background = fill;
                    if (/ellipse/.test(one(shape, 'prstGeom')?.getAttribute('prst') || '')) el.style.borderRadius = '50%';
                    if (/roundRect/.test(one(shape, 'prstGeom')?.getAttribute('prst') || '')) el.style.borderRadius = `${(12 * scale).toFixed(1)}px`;
                    el.style.padding = `${(5 * scale).toFixed(1)}px ${(10 * scale).toFixed(1)}px`;
                    el.style.display = 'flex';
                    el.style.flexDirection = 'column';
                    el.style.justifyContent = { ctr: 'center', b: 'flex-end' }[one(body, 'bodyPr')?.getAttribute('anchor')] || (fill || title(shape) ? 'center' : 'flex-start');
                    kids(body, ['p']).forEach(par => {
                        const p = doc.createElement('p');
                        p.textContent = all(par, 't').map(t => t.textContent).join('');
                        const run = one(par, 'rPr') || one(par, 'endParaRPr');
                        const sz = +run?.getAttribute('sz') || (title(shape) ? 4000 : fill ? 1800 : 2000);
                        p.style.fontSize = `${(sz / 100 * 96 / 72 * scale).toFixed(1)}px`;
                        if (run?.getAttribute('b') === '1' || title(shape)) p.style.fontWeight = '600';
                        if (color(run)) p.style.color = color(run);
                        else if (fill) p.style.color = '#fff';
                        p.style.textAlign = { ctr: 'center', r: 'right', just: 'justify' }[one(par, 'pPr')?.getAttribute('algn')] || (fill ? 'center' : 'left');
                        el.append(p);
                    });
                }
                if (!el) return;
                Object.assign(el.style, { left: px(x), top: px(y), width: px(w), height: px(h) });
                page.append(el);
            };
            for (const shape of kids(one(slide, 'spTree'), ['sp', 'pic', 'grpSp', 'graphicFrame'])) await draw(shape, (x, y, w, h) => [x, y, w, h]);
            doc.body.append(page);
        }
        const pages = [...doc.querySelectorAll('.gd-slide')];
        if (!pages.length) throw new Error('pptx vide');
        return { html: doc.documentElement.outerHTML, selector: '.gd-slide', pages: pages.map((_, index) => ({ index, shift: 0 })), width: SLIDE_WIDTH, ratio: cx / cy };
    } finally {
        box.remove();
    }
}

async function renderSheet(blob, name) {
    const XLSX = (await script(`${VENDOR}/xlsx-0.18.5/xlsx.full.min.js`), window.XLSX);
    const book = /\.csv$/i.test(name) ? XLSX.read(await blob.text(), { type: 'string' }) : XLSX.read(await blob.arrayBuffer(), { type: 'array' });
    const box = frame(SHEET_VIEW), doc = box.contentDocument;
    try {
        doc.head.append(Object.assign(doc.createElement('style'), { textContent: SHEET_CSS }));
        book.SheetNames.forEach(sheet => {
            const holder = doc.createElement('div');
            holder.className = 'gd-sheet';
            holder.dataset.name = sheet;
            // sheet_to_html : du texte échappé par SheetJS, dans un cadre sans scripts
            holder.innerHTML = XLSX.utils.sheet_to_html(book.Sheets[sheet], { header: '', footer: '' });
            doc.body.append(holder);
        });
        return { html: doc.documentElement.outerHTML, selector: '.gd-sheet', pages: book.SheetNames.map((_, index) => ({ index, shift: 0 })),
            width: SHEET_VIEW, ratio: SHEET_RATIO, names: book.SheetNames };
    } finally {
        box.remove();
    }
}

const RENDERERS = { word: renderWord, slides: renderSlides, sheet: renderSheet };

// Montre la page `page` d'un rendu HTML dans `box` (cadre du node) : seule sa page reste, à la largeur du cadre.
function showPage(box, doc, page) {
    const inner = box.contentDocument;
    if (!inner?.body) return;
    const { index, shift } = doc.view.pages[page];
    inner.querySelectorAll(doc.view.selector).forEach((element, k) => element.classList.toggle('gd-on', k === index));
    inner.documentElement.style.zoom = String(box.clientWidth / doc.view.width || 1);
    inner.body.style.transform = `translateY(${-shift}px)`;
}

const NODE_CSS = `${BASE_CSS}
html, body { overflow: hidden; background: #fff; }
.gd-paged { display: none !important; }
.gd-paged.gd-on { display: block !important; margin: 0 !important; box-shadow: none !important; }
.docx-wrapper { background: #fff !important; padding: 0 !important; display: block !important; }
.pptx-preview-wrapper { background: none !important; padding: 0 !important; overflow: visible !important; height: auto !important; }`;

const VIEW_CSS = `${BASE_CSS}
html { background: #525659; }
body { padding: 24px 0; }
.docx-wrapper { background: none !important; }
.gd-slide { margin: 0 auto 24px !important; box-shadow: 0 4px 18px rgba(0, 0, 0, 0.45); }
.pptx-preview-wrapper { background: none !important; height: auto !important; overflow: visible !important; margin: 0 auto; }
.gd-sheet { display: none; background: #fff; width: max-content; min-width: 100%; }
.gd-sheet.gd-on { display: block; }
html.gd-sheets { background: #fff; } html.gd-sheets body { padding: 0; }`;

// Le HTML d'un rendu, avec la feuille de style du lieu où il s'affiche.
function srcdoc(view, css) {
    return view.html.replace('</head>', `<style>${css}</style></head>`);
}

// --- le document d'un node

function element(node) {
    const container = node.children[0].children[2];
    let box = container.querySelector(':scope > .gd-doc');
    if (!box) {
        box = Object.assign(document.createElement('div'), { className: 'gd-doc' });
        container.prepend(box);
    }
    return box;
}

// Carte d'un fichier sans aperçu (ou en préparation) : son type et son nom.
function card(box, name, note = '') {
    const face = Object.assign(document.createElement('div'), { className: 'gd-card' });
    face.append(Object.assign(document.createElement('b'), { textContent: extension(name) }),
        Object.assign(document.createElement('span'), { textContent: name }));
    if (note) face.append(Object.assign(document.createElement('small'), { textContent: note }));
    box.replaceChildren(face);
}

// La forme de la page : à surface égale, une seule fois (un document relu garde la sienne, enregistrée).
function fit(node, ratio) {
    if (Math.abs((parseFloat(node.getAttribute('ratio')) || 0) - ratio) < 0.01) return;
    const fo = node.children[0];
    const side = Math.max(SIDE, Math.sqrt((parseFloat(fo.getAttribute('width')) || 0) * (parseFloat(fo.getAttribute('height')) || 0)));
    node.setAttribute('ratio', ratio.toFixed(4));
    nodeSizing(node, side, side);
    save(node);
}

function badge(doc) {
    let count = doc.box.querySelector('.gd-count');
    if (doc.pages < 2) return count?.remove();
    if (!count) {
        count = Object.assign(document.createElement('span'), { className: 'gd-count' });
        doc.box.append(count);
    }
    count.textContent = `${doc.page + 1} / ${doc.pages}`;
}

// Page PDF dans le canevas du node, à la taille qu'elle a à l'écran (deux fois celle du node s'il est caché).
async function drawPdf(doc) {
    const box = doc.box, shown = box.getBoundingClientRect().width;
    const width = Math.min(MAX_PIXELS, Math.max(320, (shown || 2 * box.offsetWidth) * devicePixelRatio));
    const page = await doc.pdf.getPage(doc.page + 1);
    const base = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: width / base.width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    doc.task?.cancel();
    doc.task = page.render({ canvasContext: canvas.getContext('2d'), viewport });
    try {
        await doc.task.promise;
    } catch (error) {
        if (error?.name === 'RenderingCancelledException') return;
        throw error;
    }
    doc.pixels = canvas.width;
    doc.viewport = viewport;
    box.querySelector(':scope > canvas')?.remove();
    box.prepend(canvas);
    mark(doc);
}

function draw(doc) {
    if (doc.kind === 'pdf') return drawPdf(doc);
    showPage(doc.frame, doc, doc.page);
    mark(doc);
}

async function show(node, blob, name) {
    [...docs.keys()].filter(other => !other.isConnected).forEach(forget);  // dimension quittée : ses nodes sont partis
    if (!node?.isConnected) return;
    forget(node);
    const kind = kindOf(name), box = element(node);
    box.title = name;  // le nom du fichier au survol (le node n'a plus d'étiquette de nom)
    const doc = { node, box, kind, name, blob, page: 0, pages: 1, query: '' };
    docs.set(node, doc);
    card(box, name, kind === 'other' ? (/\.(doc|ppt)$/i.test(name) ? t('doc.legacy') : '') : t('doc.loading'));
    if (kind === 'other') return;
    if (kind === 'video') return play(doc);
    if (kind === 'model') return model(doc);
    try {
        if (kind === 'pdf') {
            doc.pdf = await openPdf(new Uint8Array(await blob.arrayBuffer()));
            doc.pages = doc.pdf.numPages;
            const first = (await doc.pdf.getPage(1)).getViewport({ scale: 1 });
            if (docs.get(node) !== doc) return;
            fit(node, first.width / first.height);
            box.replaceChildren();
            await drawPdf(doc);
        } else {
            doc.view = await RENDERERS[kind](blob, name);
            if (docs.get(node) !== doc) return;
            doc.pages = doc.view.pages.length;
            fit(node, doc.view.ratio);
            const inner = Object.assign(document.createElement('iframe'), { className: 'gd-frame', tabIndex: -1 });
            inner.setAttribute('sandbox', 'allow-same-origin');
            inner.setAttribute('aria-hidden', 'true');
            inner.srcdoc = srcdoc(doc.view, NODE_CSS);
            box.replaceChildren(inner);
            doc.frame = inner;
            await new Promise(resolve => inner.addEventListener('load', resolve, { once: true }));
            inner.contentDocument.querySelectorAll(doc.view.selector).forEach(page => page.classList.add('gd-paged'));
            showPage(inner, doc, 0);
        }
        doc.resize = new ResizeObserver(() => (doc.kind === 'pdf' ? drawPdf(doc) : showPage(doc.frame, doc, doc.page)));
        doc.resize.observe(box);
        badge(doc);
    } catch (error) {
        console.error('aperçu du document', name, error);
        if (docs.get(node) === doc) card(box, name, t('doc.failed'));
    }
}

// Appui au centre du node, dans le cadre de son aperçu, et pas sur sa couronne (comptée comme si le pointeur touchait le
// cadre : pour Nodz, le disque d'un node sélectionné compte tout entier).
function central(event, doc) {
    const { node, box } = doc;
    const r = box.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) return false;
    return !selectionArea({ clientX: event.clientX, clientY: event.clientY, target: box }, node, 'up');
}

async function model(doc) {
    try {
        const view = await viewModel(doc.node, doc.box, doc.blob, doc.name, event => central(event, doc));
        if (docs.get(doc.node) !== doc) return view.dispose();
        doc.model = view;
        fit(doc.node, 1);
    } catch (error) {
        console.error('modèle 3D', doc.name, error);
        if (docs.get(doc.node) === doc) card(doc.box, doc.name, t('doc.failed'));
    }
}

// Lecture ou pause ; l'icône Lecture se montre à l'arrêt.
function toggle(video) {
    if (video.paused) video.play().catch(() => {});
    else video.pause();
}

// La vidéo prend la forme de son image dès que le navigateur la connaît.
function play(doc) {
    const video = Object.assign(document.createElement('video'), { className: 'gd-video', playsInline: true, loop: true, preload: 'metadata' });
    doc.url = URL.createObjectURL(doc.blob);
    video.addEventListener('loadedmetadata', () => {
        if (docs.get(doc.node) !== doc) return;
        if (video.videoWidth) fit(doc.node, video.videoWidth / video.videoHeight);
        doc.box.replaceChildren(video);
        doc.video = video;
    }, { once: true });
    video.addEventListener('error', () => { if (docs.get(doc.node) === doc) card(doc.box, doc.name, t('doc.failed')); }, { once: true });
    video.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) video.controls = false; });
    ['play', 'pause'].forEach(type => video.addEventListener(type, () => doc.box.classList.toggle('gd-paused', video.paused)));
    doc.box.classList.add('gd-paused');
    // Un clic au centre (sans glisser) lance ou arrête la lecture.
    doc.abort = new AbortController();
    let press = null;
    doc.node.addEventListener('mousedown', event => {
        press = event.button === 0 && doc.video && central(event, doc) ? { x: event.clientX, y: event.clientY } : null;
    }, { capture: true, signal: doc.abort.signal });
    addEventListener('mouseup', event => {
        if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) < 4) toggle(doc.video);
        press = null;
    }, { signal: doc.abort.signal });
    video.src = doc.url;
}

// Plein écran avec les contrôles du navigateur ; ils repartent en sortant.
function big(video) {
    video.controls = true;
    video.requestFullscreen().catch(() => { video.controls = false; });
}

function forget(node) {
    const doc = docs.get(node);
    if (!doc) return;
    doc.video?.pause();
    doc.abort?.abort();
    doc.model?.dispose();
    if (doc.url) URL.revokeObjectURL(doc.url);
    doc.task?.cancel();
    doc.resize?.disconnect();
    doc.pdf?.destroy();
    doc.box.remove();
    docs.delete(node);
}

// --- recherche : la page qui contient le texte, et ses occurrences surlignées

async function pdfHits(doc, query) {
    for (let index = 0; index < doc.pages; index++) {
        const items = (await (await doc.pdf.getPage(index + 1)).getTextContent()).items;
        if (items.some(item => item.str.toLowerCase().includes(query))) return index;
    }
    return -1;
}

// Rectangles des occurrences sur la page PDF dessinée (texte de pdf.js, à la proportion des caractères).
async function mark(doc) {
    doc.box.querySelectorAll('.gd-mark').forEach(m => m.remove());
    const query = doc.query;
    if (doc.kind !== 'pdf') {
        const inner = doc.frame?.contentDocument, win = doc.frame?.contentWindow;
        win?.CSS?.highlights?.delete('gardien-doc');
        if (!query || !inner?.body || !win.Highlight) return;
        const ranges = [];
        const walker = inner.createTreeWalker(inner.body, NodeFilter.SHOW_TEXT);
        for (let leaf = walker.nextNode(); leaf; leaf = walker.nextNode()) {
            const low = leaf.data.toLowerCase();
            for (let at = low.indexOf(query); at >= 0; at = low.indexOf(query, at + query.length)) {
                const range = inner.createRange();
                range.setStart(leaf, at);
                range.setEnd(leaf, at + query.length);
                ranges.push(range);
            }
        }
        if (!inner.getElementById('gd-mark-style')) {
            inner.head.append(Object.assign(inner.createElement('style'), { id: 'gd-mark-style', textContent: '::highlight(gardien-doc) { background: #ffd60080; color: inherit; }' }));
        }
        win.CSS.highlights.set('gardien-doc', new win.Highlight(...ranges));
        return;
    }
    if (!query || !doc.viewport) return;
    const page = await doc.pdf.getPage(doc.page + 1);
    const { items } = await page.getTextContent();
    const lib = await loadPdf(), scale = doc.box.offsetWidth / doc.viewport.width;
    items.forEach(item => {
        const low = item.str.toLowerCase();
        for (let at = low.indexOf(query); at >= 0 && item.str.length; at = low.indexOf(query, at + query.length)) {
            const [a, b, , , e, f] = lib.Util.transform(doc.viewport.transform, item.transform);
            const height = Math.hypot(a, b), width = item.width * doc.viewport.scale;
            const left = e + width * at / item.str.length, span = width * query.length / item.str.length;
            const box = Object.assign(document.createElement('span'), { className: 'gd-mark' });
            Object.assign(box.style, { left: `${left * scale}px`, top: `${(f - height) * scale}px`, width: `${span * scale}px`, height: `${height * 1.15 * scale}px` });
            doc.box.append(box);
        }
    });
}

async function find(node, text) {
    const doc = docs.get(node);
    if (!doc || ['other', 'video', 'model'].includes(doc.kind)) return false;
    doc.query = (text || '').trim().toLowerCase();
    if (!doc.query) return mark(doc), false;
    let page = -1;
    if (doc.kind === 'pdf') page = await pdfHits(doc, doc.query);
    else {
        const inner = doc.frame?.contentDocument;
        const pages = [...(inner?.querySelectorAll(doc.view.selector) || [])];
        const index = pages.findIndex(element => element.textContent.toLowerCase().includes(doc.query));
        page = doc.view.pages.findIndex(p => p.index === index);
    }
    if (page < 0) return mark(doc), false;
    turn(node, page - doc.page);
    return true;
}

function turn(node, step) {
    const doc = docs.get(node);
    if (!doc || doc.pages < 2) return;
    const page = Math.min(doc.pages - 1, Math.max(0, doc.page + step));
    if (page === doc.page) return mark(doc);
    doc.page = page;
    badge(doc);
    draw(doc);
}

// --- vue en grand

let viewer = null;
function createViewer() {
    const root = Object.assign(document.createElement('div'), { id: 'gardien-viewer', hidden: true });
    root.innerHTML = '<div class="gv-panel" role="dialog" aria-modal="true"><header><b class="gv-kind"></b><span class="gv-name"></span>'
        + '<nav class="gv-tabs"></nav><a class="gv-btn gv-download"></a><a class="gv-btn gv-tab" target="_blank" rel="noopener"></a>'
        + '<button type="button" class="gv-btn gv-close"></button></header><div class="gv-body"></div></div>';
    document.body.append(root);
    const panel = root.querySelector('.gv-panel');
    const download = root.querySelector('.gv-download'), tab = root.querySelector('.gv-tab'), close = root.querySelector('.gv-close');
    download.textContent = t('doc.download');
    tab.textContent = t('doc.tab');
    close.textContent = '×';
    close.title = t('doc.close');
    close.setAttribute('aria-label', t('doc.close'));
    let url = '';
    const hide = () => {
        root.hidden = true;
        root.querySelector('.gv-body').replaceChildren();
        if (url) URL.revokeObjectURL(url);
        url = '';
    };
    close.addEventListener('click', hide);
    root.addEventListener('mousedown', event => { if (!panel.contains(event.target)) hide(); });
    document.addEventListener('keydown', event => {
        if (root.hidden || event.key !== 'Escape') return;
        event.preventDefault();
        event.stopImmediatePropagation();
        hide();
    }, true);

    async function pdfPages(doc, body) {  // pas de lecteur PDF dans le navigateur : pdf.js, page après page
        const list = Object.assign(document.createElement('div'), { className: 'gv-pages' });
        body.append(list);
        const width = Math.min(1100, body.clientWidth - 48);
        const pages = [];
        for (let index = 0; index < doc.pages; index++) {
            const canvas = document.createElement('canvas');
            canvas.dataset.page = index;
            list.append(canvas);
            pages.push(canvas);
        }
        const paint = async canvas => {
            const page = await doc.pdf.getPage(Number(canvas.dataset.page) + 1);
            const viewport = page.getViewport({ scale: width * devicePixelRatio / page.getViewport({ scale: 1 }).width });
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            canvas.style.width = `${width}px`;
            await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        };
        const first = (await doc.pdf.getPage(1)).getViewport({ scale: 1 });
        pages.forEach(canvas => { canvas.style.width = `${width}px`; canvas.style.height = `${width * first.height / first.width}px`; });
        const watch = new IntersectionObserver(entries => entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            watch.unobserve(entry.target);
            paint(entry.target);
        }), { root: body, rootMargin: '600px' });
        pages.forEach(canvas => watch.observe(canvas));
        pages[doc.page]?.scrollIntoView();
    }

    return {
        open(doc) {
            const body = root.querySelector('.gv-body'), tabs = root.querySelector('.gv-tabs');
            if (url) URL.revokeObjectURL(url);
            url = URL.createObjectURL(doc.kind === 'pdf' ? new Blob([doc.blob], { type: 'application/pdf' }) : doc.blob);
            root.querySelector('.gv-kind').textContent = extension(doc.name);
            root.querySelector('.gv-name').textContent = doc.name;
            panel.setAttribute('aria-label', doc.name);
            download.href = url;
            download.download = doc.name;
            tab.hidden = doc.kind !== 'pdf';
            tab.href = url;
            tabs.replaceChildren();
            body.replaceChildren();
            root.hidden = false;
            close.focus();
            if (doc.kind === 'pdf') {
                if (navigator.pdfViewerEnabled) {
                    body.append(Object.assign(document.createElement('iframe'), { className: 'gv-frame', title: doc.name,
                        src: `${url}#page=${doc.page + 1}${doc.query ? `&search=${encodeURIComponent(doc.query)}` : ''}` }));
                } else pdfPages(doc, body);
                return;
            }
            const inner = Object.assign(document.createElement('iframe'), { className: 'gv-frame', title: doc.name });
            inner.setAttribute('sandbox', 'allow-same-origin');
            inner.srcdoc = srcdoc(doc.view, VIEW_CSS);
            body.append(inner);
            inner.addEventListener('load', () => {
                const pages = [...inner.contentDocument.querySelectorAll(doc.view.selector)];
                if (doc.kind === 'sheet') {  // une feuille à la fois, et ses onglets
                    inner.contentDocument.documentElement.classList.add('gd-sheets');
                    const pick = index => {
                        pages.forEach((page, k) => page.classList.toggle('gd-on', k === index));
                        tabs.querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === index));
                    };
                    tabs.replaceChildren(...doc.view.names.map((name, index) => Object.assign(document.createElement('button'), {
                        type: 'button', textContent: name, onclick: () => pick(index) })));
                    pick(doc.page);
                    return;
                }
                const { index, shift } = doc.view.pages[doc.page];
                inner.contentWindow.scrollTo(0, (pages[index]?.offsetTop || 0) + shift);
            }, { once: true });
        },
    };
}

function open(node) {
    const doc = docs.get(node);
    if (doc?.video) return big(doc.video), true;
    if (doc?.model) return doc.model.open(), true;
    if (!doc || doc.kind === 'other' || !(doc.pdf || doc.view)) return false;
    viewer ??= createViewer();
    viewer.open(doc);
    return true;
}

// Une page PDF trop floue après un zoom est redessinée à la taille qu'elle a à l'écran.
let timer = 0;
addEventListener('wheel', () => {
    clearTimeout(timer);
    timer = setTimeout(() => docs.forEach(doc => {
        if (doc.kind !== 'pdf' || !doc.pixels || !doc.node.isConnected) return;
        const shown = doc.box.getBoundingClientRect();
        if (!shown.width || shown.right < 0 || shown.left > innerWidth || shown.bottom < 0 || shown.top > innerHeight) return;
        if (Math.min(MAX_PIXELS, shown.width * devicePixelRatio) > doc.pixels * 1.3) drawPdf(doc);
    }), SHARPEN);
}, { passive: true });

// Double-clic sur un document : la vue en grand (au lieu de centrer la vue sur le node).
svg.addEventListener('dblclick', event => {
    const node = event.target.closest?.('.node-group');
    if (node?.getAttribute('type') === 'file' && open(node)) {
        event.preventDefault();
        event.stopImmediatePropagation();
    }
}, true);

// Nodz (LSD.js, elementsCreation.js) remet ici chaque fichier lu ou envoyé ; ceux arrivés avant le module attendent.
window.gardienDocument = (node, blob, name) => show(node, blob, name);
(window.gardienDocuments || []).forEach(args => show(...args));
window.gardienDocuments = null;

export const documents = {
    has: node => docs.has(node) && docs.get(node).kind !== 'other',
    pages: node => docs.get(node)?.pages || 0,
    page: node => docs.get(node)?.page || 0,
    turn,
    open,
    // La vidéo du node, ou rien : Lecture ou pause par la barre du node.
    video: node => docs.get(node)?.video || null,
    toggle,
    // Le modèle 3D du node, ou rien : rotation, rendu et recentrage par la barre du node.
    model: node => docs.get(node)?.model || null,
    find,
    forget,
    // Image de la page affichée d'un PDF (vue de côté), ou rien.
    picture: node => docs.get(node)?.box.querySelector(':scope > canvas')?.toDataURL('image/jpeg', 0.85) || '',
    // Image de la première page d'un PDF lu au serveur (documents des autres dimensions de la vue de côté).
    async thumbnail(blob, width = 480) {
        const pdf = await openPdf(new Uint8Array(await blob.arrayBuffer()));
        try {
            const page = await pdf.getPage(1);
            const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
            const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(viewport.width), height: Math.round(viewport.height) });
            await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
            return canvas.toDataURL('image/jpeg', 0.85);
        } finally {
            pdf.destroy();
        }
    },
};
