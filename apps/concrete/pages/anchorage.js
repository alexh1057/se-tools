import { calcView } from './_form.js';
import { el, card } from '../vendor/ui/shell.js';
import { anchorage } from '../vendor/lib/ec2.js';
import { BAR_SIZES } from '../vendor/lib/rebar.js';
import { CONCRETE_CLASSES } from '../vendor/lib/materials.js';

// Table 8.3: alpha6 from percentage of bars lapped.
const ALPHA6 = { '<25%': 1.0, '33%': 1.15, '50%': 1.4, '>50%': 1.5 };

export const anchoragePage = {
  id: 'anchor',
  label: 'Anchorage',
  icon: '⚓',
  render(view) {
    // --- Calculator ---
    calcView(view, {
      type: 'rc_anchorage',
      title: 'Anchorage & lap length (EC2 Cl. 8.4 / 8.7)',
      sections: [
        { title: 'Bar & concrete', fields: [
          { type: 'select', key: 'phi', label: 'Bar diameter, φ', units: 'mm', options: BAR_SIZES, numeric: true, value: 20 },
          { type: 'select', key: 'fck', label: 'Concrete fck', units: 'N/mm²', options: CONCRETE_CLASSES, numeric: true, value: 30 },
          { key: 'fyk', label: 'Steel fyk', units: 'N/mm²', value: 500 },
        ] },
        { title: 'Conditions', fields: [
          { type: 'select', key: 'bond', label: 'Bond condition', options: [
            { value: 'good', label: 'Good (η1 = 1.0)' }, { value: 'poor', label: 'Poor (η1 = 0.7)' }] , value: 'good' },
          { type: 'select', key: 'shape', label: 'Bar shape (α1)', options: [
            { value: 'straight', label: 'Straight (α1 = 1.0)' },
            { value: 'bent', label: 'Bent/hooked, Cd > 3φ (α1 = 0.7)' }], value: 'straight' },
          { type: 'select', key: 'stressFrac', label: 'Bar stress σsd / fyd', options: [
            { value: 1.0, label: '1.0 (fully stressed)' },
            { value: 0.8, label: '0.8' }, { value: 0.6, label: '0.6' }], numeric: true, value: 1.0 },
          { type: 'select', key: 'pctLapped', label: '% bars lapped (α6, Table 8.3)', options: Object.keys(ALPHA6), value: '>50%' },
        ] },
      ],
      compute(s) {
        const fyd = s.fyk / 1.15;
        const out = anchorage({
          phi: s.phi, fck: s.fck, fyk: s.fyk,
          bond: s.bond,
          alpha1: s.shape === 'bent' ? 0.7 : 1.0,
          alpha6: ALPHA6[s.pctLapped],
          sigmaSd: s.stressFrac * fyd,
        });
        return { records: out.records, checks: [
          { pass: true, message: `Bond ${s.bond}; η2 = ${out.values.eta2.toFixed(2)}; σsd = ${(s.stressFrac * fyd).toFixed(0)} N/mm². Anchorage in tension.` },
        ] };
      },
      todo: [
        'For bent/hooked bars, confirm Cd > 3φ and concrete cover before applying α1 = 0.7.',
        'Apply α2 (cover), α3 (links) and α5 (transverse pressure) reductions only with justification; product α2·α3·α5 ≥ 0.7 (Exp 8.5).',
        'Compression anchorage uses lb,min = max(0.6·lb,rqd, 10φ, 100 mm) — calculator shows tension.',
        'Provide transverse reinforcement in lap zones for φ ≥ 20 mm (Cl. 8.7.4).',
        'Stagger laps; check clear spacing and % lapped per section (Cl. 8.7.2).',
      ],
    });

    // --- Lookup table: design anchorage length lbd (mm), good bond, straight, σsd = fyd ---
    const cols = [25, 30, 35, 40, 50].filter((c) => CONCRETE_CLASSES.includes(c));
    const head = el('tr', {}, [el('th', {}, 'φ \\ fck'), ...cols.map((c) => el('th', {}, `C${c}`))]);
    const body = BAR_SIZES.filter((d) => d >= 10).map((d) =>
      el('tr', {}, [
        el('td', {}, `φ${d}`),
        ...cols.map((c) => {
          const lbd = anchorage({ phi: d, fck: c, bond: 'good' }).values.lbd;
          return el('td', {}, String(Math.ceil(lbd / 5) * 5));
        }),
      ])
    );
    view.appendChild(card('Lookup: design anchorage length l_bd (mm)',
      el('div', { style: 'overflow-x:auto' }, el('table', { class: 'data' }, [el('thead', {}, head), el('tbody', {}, body)]))));
    view.appendChild(el('p', { class: 'hint' }, 'Good bond, straight bars, σsd = fyd = 435 N/mm², α = 1.0, rounded up to 5 mm. For >50% lapped straight bars, lap length l0 = 1.5 × l_bd. Poor bond: divide η1 → multiply by 1/0.7 ≈ 1.43.'));
  },
};
