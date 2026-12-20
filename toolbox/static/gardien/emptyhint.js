// Toile vide : une phrase discrète au centre dit le premier geste (« Double-clic pour poser ta première idée »).
// Elle s'efface dès qu'un node existe dans la dimension ouverte ; pas en hyperspace, ni chez qui regarde un salon.

import { t } from './i18n.js';

const EVERY = 700;  // ms entre deux regards : une requête querySelector, rien de plus

export function createEmptyHint() {
    const touch = matchMedia('(pointer: coarse)').matches;
    const hint = document.createElement('p');
    hint.id = 'gardien-empty';
    hint.setAttribute('aria-live', 'polite');
    hint.hidden = true;
    hint.append(Object.assign(document.createElement('b'), { textContent: t(touch ? 'empty.tap' : 'empty.click') }),
        Object.assign(document.createElement('span'), { textContent: t('empty.more') }));
    document.body.append(hint);

    const room = new URLSearchParams(location.search).has('room');
    setInterval(() => {
        const body = document.body.classList;
        const show = body.contains('gardien-ready') && !body.contains('gardien-side-on') && !body.contains('nz-templates')
            && !room && !document.querySelector('.gl-modal:not([hidden])') && !svg.querySelector('.node-group');
        if (hint.hidden === show) hint.hidden = !show;
    }, EVERY);
}
