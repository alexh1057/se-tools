import { calcView } from './_form.js';
import { columnSlenderness, columnMoment, columnReinfCheck } from '../vendor/lib/ec2.js';
import { BAR_SIZES, areaProvided } from '../vendor/lib/rebar.js';
import { CONCRETE_CLASSES } from '../vendor/lib/materials.js';

export const columnPage = {
  id: 'column',
  label: 'Column',
  icon: '▯',
  render(view) {
    calcView(view, {
      type: 'rc_column',
      title: 'RC column - axial load with minimum eccentricity (braced)',
      sections: [
        { title: 'Geometry', fields: [
          { key: 'b', label: 'Width, b (⊥ to bending)', units: 'mm', value: 300 },
          { key: 'h', label: 'Depth, h (in plane of bending)', units: 'mm', value: 300 },
          { key: 'Lcol', label: 'Clear height, Lcol', units: 'mm', value: 3000 },
          { type: 'select', key: 'kEff', label: 'Effective length factor', options: [
            { value: 0.5, label: '0.5 (fixed both ends)' },
            { value: 0.75, label: '0.75 (braced, nominal restraint)' },
            { value: 1.0, label: '1.0 (pinned both ends)' },
          ], numeric: true, value: 0.75 },
        ] },
        { title: 'Materials', fields: [
          { type: 'select', key: 'fck', label: 'Concrete fck', units: 'N/mm²', options: CONCRETE_CLASSES, numeric: true, value: 30 },
          { key: 'fyk', label: 'Steel fyk', units: 'N/mm²', value: 500 },
        ] },
        { title: 'Reinforcement & cover', fields: [
          { type: 'select', key: 'phimain', label: 'Main bar diameter', units: 'mm', options: BAR_SIZES, numeric: true, value: 20 },
          { type: 'select', key: 'nface', label: 'Bars per face', options: [2, 3, 4, 5], numeric: true, value: 2 },
          { key: 'cnom', label: 'Nominal cover, cnom', units: 'mm', value: 30 },
          { type: 'select', key: 'philink', label: 'Link diameter', units: 'mm', options: BAR_SIZES, numeric: true, value: 8 },
        ] },
        { title: 'Design action (ULS)', fields: [
          { key: 'NEd', label: 'Axial load, NEd', units: 'kN', value: 500 },
        ] },
      ],
      compute(s) {
        const As = areaProvided(s.phimain, 2 * s.nface);
        const d = s.h - (s.cnom + s.philink + s.phimain / 2);
        const slen = columnSlenderness({ ...s, As, alphaCC: 1.0 });
        const mom = columnMoment({ ...s, d }, slen.values);
        const reinf = columnReinfCheck({ NEd: s.NEd, fyd: slen.values.fyd, Ac: slen.values.Ac, As });
        return {
          records: [
            ...slen.records,
            ...mom.records,
            { name: 'Asprov', description: `Reinforcement provided, As,prov = 2 x ${s.nface} x bar area`, symbol: 'A_s,prov', value: As, units: 'mm2', style: 'output', numfmt: '0' },
            ...reinf.records,
          ],
          checks: [
            ...slen.checks,
            { pass: true, message: `Trial reinforcement: 2 × ${s.nface}φ${s.phimain} = ${As.toFixed(0)} mm² (d = ${d.toFixed(0)} mm)` },
            ...reinf.checks,
          ],
        };
      },
      todo: [
        'Check section capacity against (NEd, MEd) using an N-M interaction diagram — not computed here.',
        'Link spacing ≤ min(20·φmain, b, 400 mm) (Cl. 9.5.3); confirm link diameter ≥ max(6, φmain/4).',
        'Confirm effective length factor against actual end restraints.',
        'Confirm effective creep ratio φef (assumed 2.0) for 2nd-order moment (Annex B).',
        'Confirm NEd from the governing load combination (EC0); biaxial bending if applicable.',
      ],
    });
  },
};
