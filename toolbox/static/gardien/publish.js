// Lien public de la dimension ouverte (toolbox/public.py), dans le panneau Inviter : la publier en lecture seule pour
// tout le monde, copier son adresse, la retirer (l'adresse ne mène alors plus nulle part). Qui a le lien peut la
// Remixer : en poser une copie dans son propre univers. Jamais dans l'univers d'un autre (salon).

import { api } from './api.js';
import { t } from './i18n.js';

export function createPublish({ say, origin }) {
    const section = document.createElement('details');
    section.className = 'gsal-public';
    section.innerHTML = `<summary>${t('pub.title')}</summary><p>${t('pub.intro')}</p>`
        + `<div class="gsal-plink"><input readonly aria-label="${t('pub.title')}"><button type="button" class="gsal-copy">${t('room.copy')}</button></div>`
        + `<div class="gsal-actions"><button type="button" class="pub-open">${t('pub.open')}</button><button type="button" class="pub-revoke">${t('pub.revoke')}</button></div>`;
    const $ = selector => section.querySelector(selector);
    let token = null, shown = null;  // shown : la dimension dont l'état est affiché
    const here = () => (typeof layerNumber === 'undefined' ? null : Number(layerNumber));
    const address = () => token && `${origin}/p/${encodeURIComponent(token)}`;

    function paint() {
        $('.gsal-plink').hidden = !token;
        $('.gsal-plink input').value = address() || '';
        $('.pub-open').hidden = !!token;
        $('.pub-revoke').hidden = !token;
    }
    async function call(method, path, body) {
        try {
            token = (await api.request(method, path, body)).token;
            shown = here();
            paint();
            return true;
        } catch (error) {
            say(`${t('pub.title')} : ${error.message}`, 'error');
            return false;
        }
    }
    // L'état du lien, relu à l'ouverture de la section ou quand la dimension a changé.
    async function refresh() {
        if (!section.open || section.hidden || here() === null || here() === shown) return;
        await call('GET', `toolbox/public?layer=${here()}`);
    }
    section.addEventListener('toggle', refresh);
    $('.pub-open').addEventListener('click', async () => {
        if (await call('POST', 'toolbox/public', { layer: here() })) say(t('pub.opened'));
    });
    $('.pub-revoke').addEventListener('click', async () => {
        if (await call('DELETE', `toolbox/public?layer=${here()}`)) say(t('pub.revoked'));
    });
    $('.gsal-copy').addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(address());
            say(t('pub.copied'));
        } catch {
            $('.gsal-plink input').select();
        }
    });
    paint();

    return {
        element: section,
        // own : dans son propre univers (pas en invité d'un salon).
        render(own) {
            section.hidden = !own;
            refresh();
        },
    };
}
