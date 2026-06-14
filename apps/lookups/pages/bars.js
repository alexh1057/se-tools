import { el, card, selectField } from '../vendor/ui/shell.js';
import { BAR_SIZES, BAR_AREAS, barArea, areaProvided, areaPerMetre } from '../vendor/lib/rebar.js';

const N_BARS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const SPACINGS = [75, 100, 125, 150, 175, 200, 250, 300];

export const barsPage = {
  id: 'bars',
  label: 'Bars',
  icon: '▬',
  render(view) {
    // Single-bar areas.
    const single = el('table', { class: 'data' }, [
      el('thead', {}, el('tr', {}, [el('th', {}, 'φ (mm)'), el('th', {}, 'Area (mm²)')])),
      el('tbody', {}, BAR_SIZES.map((d) => el('tr', {}, [el('td', {}, String(d)), el('td', {}, BAR_AREAS[d].toFixed(1))]))),
    ]);
    view.appendChild(card('Single bar areas (UK standard)', single));

    // Areas for N bars of a chosen diameter.
    const state = { phi: 20 };
    const nTableWrap = el('div');
    function rebuildN() {
      const rows = N_BARS.map((n) => el('tr', {}, [el('td', {}, String(n)), el('td', {}, areaProvided(state.phi, n).toFixed(0))]));
      nTableWrap.replaceChildren(el('table', { class: 'data' }, [
        el('thead', {}, el('tr', {}, [el('th', {}, 'No. bars'), el('th', {}, `Area φ${state.phi} (mm²)`)])),
        el('tbody', {}, rows),
      ]));
    }
    view.appendChild(card('Total area for N bars', [
      selectField({ key: 'phi', label: 'Bar diameter', options: BAR_SIZES, numeric: true, value: 20 }, state, rebuildN),
      nTableWrap,
    ]));
    rebuildN();

    // Area per metre (mm²/m) vs spacing, for each bar size.
    const head = el('tr', {}, [el('th', {}, 'φ \\ s (mm)'), ...SPACINGS.map((s) => el('th', {}, String(s)))]);
    const body = BAR_SIZES.map((d) =>
      el('tr', {}, [el('td', {}, `φ${d}`), ...SPACINGS.map((s) => el('td', {}, areaPerMetre(d, s).toFixed(0)))])
    );
    const wrap = el('div', { style: 'overflow-x:auto' }, el('table', { class: 'data' }, [el('thead', {}, head), el('tbody', {}, body)]));
    view.appendChild(card('Area per metre width (mm²/m)', wrap));
  },
};
