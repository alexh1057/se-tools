import { el, card } from '../vendor/ui/shell.js';

// EC2 Table 4.4N - minimum cover cmin,dur for structural class S4 (reinforcement).
const EXPOSURE = [
  ['X0', 'No risk of corrosion/attack (e.g. unreinforced, or very dry)', 10],
  ['XC1', 'Dry or permanently wet', 15],
  ['XC2', 'Wet, rarely dry (e.g. foundations)', 25],
  ['XC3', 'Moderate humidity (external concrete sheltered from rain)', 25],
  ['XC4', 'Cyclic wet and dry (external, exposed to rain)', 30],
  ['XD1', 'Moderate humidity, chlorides (not seawater)', 35],
  ['XD2', 'Wet, rarely dry, chlorides', 40],
  ['XD3', 'Cyclic wet/dry, chlorides (e.g. car park decks)', 45],
  ['XS1', 'Airborne salt, near coast', 35],
  ['XS2', 'Permanently submerged, seawater', 40],
  ['XS3', 'Tidal, splash and spray zones', 45],
];

export const coverPage = {
  id: 'cover',
  label: 'Cover',
  icon: '▢',
  render(view) {
    const head = el('tr', {}, [el('th', {}, 'Class'), el('th', {}, 'Description'), el('th', {}, 'cmin,dur (mm)')]);
    const body = EXPOSURE.map((r) =>
      el('tr', {}, [el('td', {}, r[0]), el('td', { style: 'text-align:left;white-space:normal' }, r[1]), el('td', {}, String(r[2]))])
    );
    view.appendChild(card('Minimum cover – exposure (EC2 Table 4.4N, class S4)', el('div', { style: 'overflow-x:auto' }, el('table', { class: 'data' }, [el('thead', {}, head), el('tbody', {}, body)]))));
    view.appendChild(el('p', { class: 'hint' }, 'cmin = max(cmin,dur, cmin,b = bar φ, 10 mm). Nominal cover cnom = cmin + Δcdev (typically Δcdev = 10 mm). Values shown for structural class S4 (50-year design life); adjust class per BS 8500 for concrete grade and life.'));

    const spacing = [
      ['Beams – max clear spacing (crack control)', 'Per EC2 Table 7.3N, depends on σs and crack width (≈ 100–300 mm)'],
      ['Slabs – principal reinf', 'smax = min(3h, 400 mm) — EC2 Cl. 9.3.1.1(3)'],
      ['Slabs – secondary reinf', 'smax = min(3.5h, 450 mm) — EC2 Cl. 9.3.1.1(3)'],
      ['Slabs near concentrated loads', 'smax = min(2h, 250 mm)'],
      ['Min clear bar spacing', 'max(φ, dg + 5 mm, 20 mm) — EC2 Cl. 8.2'],
      ['Column links – max spacing', 'min(20φmain, b, 400 mm) — EC2 Cl. 9.5.3'],
    ];
    view.appendChild(card('Bar spacing rules (EC2 Cl. 8 / 9)', el('table', { class: 'data' }, el('tbody', {}, spacing.map((r) =>
      el('tr', {}, [el('td', { style: 'text-align:left' }, r[0]), el('td', { style: 'text-align:left;white-space:normal' }, r[1])]))))));
  },
};
