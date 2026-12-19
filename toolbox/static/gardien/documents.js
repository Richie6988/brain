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

import { t } from './i18n.js';

const VENDOR = `${NODZ_BASE}/static/vendor`;
const PDFJS = `${VENDOR}/pdfjs-4.10.38`;
const KINDS = [['pdf', /\.pdf$/i], ['word', /\.docx$/i], ['sheet', /\.(xlsx|xlsm|xls|ods|csv)$/i], ['slides', /\.pptx$/i]];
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

async function renderSlides(blob) {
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
    const doc = { node, box, kind, name, blob, page: 0, pages: 1, query: '' };
    docs.set(node, doc);
    card(box, name, kind === 'other' ? (/\.(doc|ppt)$/i.test(name) ? t('doc.legacy') : '') : t('doc.loading'));
    if (kind === 'other') return;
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

function forget(node) {
    const doc = docs.get(node);
    if (!doc) return;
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
    if (!doc || doc.kind === 'other') return false;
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
