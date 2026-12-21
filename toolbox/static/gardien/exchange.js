// Importer / Exporter : tout ce qui entre dans l'univers ou en sort passe par le bouton Export du dock (celui de Nodz,
// sans bouton de plus : le dock garde sa largeur). Un seul panneau :
// - Importer un fichier : un dataset (CSV, TSV, JSON, Excel) ou une carte (Markdown, texte indenté, OPML, FreeMind,
//   XMind), posé dans la dimension ouverte (dataset.js).
// - Exporter la sélection, la dimension ou les nodes gardés par les filtres : CSV, Markdown, OPML, FreeMind ; et le PDF
//   de Nodz, fait en tâche de fond (export.js) : sa progression s'affiche en haut, on continue de travailler.
// Les nodes et leurs pastilles ne portent plus rien de tout cela.

import { FORMATS, forest } from './branches.js';
import { content, describe, download, stamp, toCsv } from './dataset.js';
import { t } from './i18n.js';

const SCOPES = [['selection', t('xx.selection')], ['dimension', t('xx.dimension')], ['filters', t('fx.filters')]];

export function createExchange({ dataset, filters, say, onExport }) {
    let scope = 'dimension', printing = false;
    const make = (tag, props = {}, ...kids) => {
        const el = Object.assign(document.createElement(tag), props);
        el.append(...kids.flat().filter(k => k !== null && k !== undefined));
        return el;
    };
    const panel = make('section', { id: 'gardien-exchange', className: 'nz-panel', hidden: true });
    panel.setAttribute('aria-label', t('xx.title'));
    const close = make('button', { type: 'button', className: 'nz-x', title: t('fx.close'), ariaLabel: t('fx.close'), onclick: () => toggle(false) });
    const pick = make('button', { type: 'button', className: 'gxx-primary', textContent: t('xx.pick'),
        onclick: () => { toggle(false); dataset.pick(); } });
    const scopes = make('div', { className: 'gxx-seg', role: 'group' });
    const formats = make('div', { className: 'gxx-formats' });
    const note = make('p', { className: 'gxx-note' });
    panel.append(
        make('header', {}, make('b', { textContent: t('xx.title') }), close),
        make('h4', { textContent: t('xx.import') }),
        make('p', { className: 'gxx-note', textContent: t('xx.importNote') }),
        pick,
        make('h4', { textContent: t('xx.export') }),
        scopes, formats, note);
    document.body.append(panel);

    const nameOf = () => (layers.find(l => l.id === layerNumber)?.name || 'nodz').replace(/[\\/:*?"<>|\n]+/g, ' ').trim().slice(0, 50) || 'nodz';
    const selection = () => selectedNodes.filter(n => n.isConnected);
    const available = key => key === 'selection' ? selection().length > 0 : key === 'filters' ? filters.refined() : true;

    function save(format) {
        onExport?.();
        const name = `${nameOf()}-${scope === 'selection' ? 'selection' : scope === 'filters' ? 'filtres' : 'carte'}`;
        if (format === 'csv') {
            const rows = scope === 'filters' ? filters.exportRows() : (scope === 'selection' ? selection() : [...universe.querySelectorAll('.node-group')]).map(n => ({ ...describe(n), ...content(n) }));
            return download(`${name}-${stamp()}.csv`, toCsv(rows));
        }
        const [, ext, type, write] = FORMATS.find(([, e]) => e === format);
        const roots = forest(scope === 'selection' ? new Set(selection().map(n => n.id)) : null);
        download(`${name}.${ext}`, write(roots, nameOf()), `${type};charset=utf-8`);
    }

    // PDF en tâche de fond : une ligne en haut suit sa progression, le panneau se ferme, la carte reste à la main.
    async function pdf() {
        const whole = scope !== 'selection';
        const nodes = whole ? [...universe.querySelectorAll('.node-group')] : selection();
        const templates = whole ? [...universe.querySelectorAll('.template')] : selectedTemplates.filter(t => t.isConnected);
        if (printing || !nodes.length && !templates.length) return;
        printing = true;
        onExport?.();
        toggle(false);
        const line = make('p', { className: 'notice', textContent: t('xx.pdfProgress', { pct: 0 }) });
        document.getElementById('gardien-toast').append(line);
        try {
            await window.exportPDF(nodes, templates, done => { line.textContent = t('xx.pdfProgress', { pct: Math.round(done * 100) }); },
                `${nameOf()}${whole ? '' : '-selection'}.pdf`);
            say(t('xx.pdfDone'), 'notice');
        } catch (error) {
            console.error(error);
            say(t('xx.pdfFailed'), 'error');
        } finally {
            line.remove();
            printing = false;
        }
    }

    function render() {
        if (!available(scope)) scope = selection().length ? 'selection' : 'dimension';
        scopes.replaceChildren(...SCOPES.filter(([key]) => key !== 'selection' || selection().length).map(([key, label]) => {  // pas de « Sélection (0) »
            const count = key === 'selection' ? ` (${selection().length})` : '';
            const b = make('button', { type: 'button', textContent: label + count, disabled: !available(key),
                title: key === 'filters' ? t('xx.filtersTitle') : '',
                onclick: () => { scope = key; render(); } });
            b.classList.toggle('on', key === scope);
            return b;
        }));
        const tree = scope !== 'filters';  // les arbres se lisent dans la dimension ouverte ; les filtres traversent les dimensions
        formats.replaceChildren(
            make('button', { type: 'button', textContent: 'CSV', title: t('xx.csvTitle'), onclick: () => save('csv') }),
            ...FORMATS.map(([label, ext]) => make('button', { type: 'button', textContent: label, disabled: !tree,
                title: t('xx.treeTitle', { ext }), onclick: () => save(ext) })),
            make('button', { type: 'button', textContent: 'PDF', disabled: scope === 'filters' || printing, title: t('xx.pdfTitle'), onclick: pdf }));
        note.textContent = scope === 'filters' ? t('xx.filtersNote') : '';
    }

    function toggle(on = panel.hidden) {
        panel.hidden = !on;
        if (on) render();
    }

    // Son libellé dit ce qu'il fait (Nodz y affichait « Save » en invité, « Export » sinon).
    const tooltip = window.createTooltip;
    window.createTooltip = (id, text) => tooltip(id, id === 'exportButton' ? t('xx.title') : text);

    // Le bouton Export du dock ouvre ce panneau.
    document.addEventListener('mousedown', event => {
        if (!event.target.closest?.('#exportButton') || !document.body.classList.contains('gardien-ready')) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        toggle();
    }, true);
    document.addEventListener('mousedown', event => {
        if (!panel.hidden && !panel.contains(event.target) && !event.target.closest?.('#exportButton')) toggle(false);
    }, true);
    document.addEventListener('keydown', event => { if (event.key === 'Escape') toggle(false); });
    return { toggle };
}
