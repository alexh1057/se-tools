import { el, card, numberField, selectField, resultsTable, checksList, checklist, diagram } from '../vendor/ui/shell.js';
import { simplySupportedBeam } from '../vendor/lib/analysis.js';

const LOAD_TYPES = [
  { value: 'udl', label: 'UDL (full span)' },
  { value: 'central', label: 'Point load at midspan' },
  { value: 'offset', label: 'Point load at position a' },
];

export const ssBeamPage = {
  id: 'ssbeam',
  label: 'SS Beam',
  icon: '▭',
  render(view) {
    const state = { L: 6, loadType: 'udl', w: 10, P: 50, a: 2, E: 210, I: 1e8 };

    const loadFields = el('div'); // re-rendered when load type changes
    const results = el('div');

    function loadFieldSpecs() {
      if (state.loadType === 'udl') return [{ key: 'w', label: 'Load intensity, w', units: 'kN/m', value: state.w }];
      if (state.loadType === 'central') return [{ key: 'P', label: 'Point load, P', units: 'kN', value: state.P }];
      return [
        { key: 'P', label: 'Point load, P', units: 'kN', value: state.P },
        { key: 'a', label: 'Distance from left, a', units: 'm', value: state.a },
      ];
    }
    function rebuildLoadFields() {
      loadFields.replaceChildren(...loadFieldSpecs().map((f) => numberField(f, state, recompute)));
    }

    function recompute() {
      let out;
      try {
        if (!(state.L > 0)) throw new Error('Span L must be greater than 0');
        if (state.loadType === 'offset' && !(state.a > 0 && state.a < state.L))
          throw new Error('Position a must be between 0 and L');
        out = simplySupportedBeam(state);
      } catch (e) {
        results.replaceChildren(card('Results', checksList([{ pass: false, message: 'Input error: ' + e.message }])));
        return;
      }
      results.replaceChildren(
        card('Results', [resultsTable(out.records), checksList(out.checks)]),
        card('Shear force diagram', diagram({
          samples: out.samples, key: 'V', label: 'Shear force V (kN)', unit: 'kN',
          span: state.L, color: 'var(--accent)',
        })),
        card('Bending moment diagram', diagram({
          samples: out.samples, key: 'M', label: 'Bending moment M (kNm)', unit: 'kNm',
          span: state.L, color: 'var(--pass)', flip: true,
        })),
      );
    }

    view.appendChild(card('Beam & load', [
      numberField({ key: 'L', label: 'Span, L', units: 'm', value: state.L }, state, recompute),
      selectField({ key: 'loadType', label: 'Load type', options: LOAD_TYPES, value: state.loadType }, state,
        () => { rebuildLoadFields(); recompute(); }),
      loadFields,
    ]));

    view.appendChild(card('Section stiffness (for deflection)', [
      numberField({ key: 'E', label: "Young's modulus, E", units: 'GPa', value: state.E }, state, recompute),
      numberField({ key: 'I', label: 'Second moment of area, I', units: 'mm⁴', step: 'any', value: state.I }, state, recompute),
    ]));
    view.appendChild(el('p', { class: 'hint' }, 'Defaults: E = 210 GPa (steel). For concrete use ~33 GPa; for a rectangular section I = b·h³/12 (mm⁴).'));

    view.appendChild(results);

    view.appendChild(el('p', { class: 'hint' }, 'BMD plotted on the tension side (sagging positive, drawn below the axis); SFD positive above the axis.'));
    view.appendChild(checklist('Assumptions & still to do', [
      'Linear-elastic, small-deflection, prismatic (constant EI) single span on two simple supports.',
      'Self-weight is NOT included unless you add it into the applied load.',
      'Loads entered are unfactored as given — apply ULS/SLS combination factors (EC0) for design.',
      'Deflection is computed numerically; compare against the span/250 (or project) limit.',
    ]));

    rebuildLoadFields();
    recompute();
  },
};
