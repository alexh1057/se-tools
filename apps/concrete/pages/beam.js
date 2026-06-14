import { calcView } from './_form.js';
import { beamFlexure, minFlexReinf, beamShear } from '../vendor/lib/ec2.js';
import { BAR_SIZES } from '../vendor/lib/rebar.js';
import { CONCRETE_CLASSES } from '../vendor/lib/materials.js';

export const beamPage = {
  id: 'beam',
  label: 'Beam',
  icon: '▭',
  render(view) {
    calcView(view, {
      type: 'rc_beam',
      title: 'RC beam - flexure & shear (rectangular section)',
      sections: [
        { title: 'Geometry', fields: [
          { key: 'b', label: 'Section width, b', units: 'mm', value: 300 },
          { key: 'd', label: 'Effective depth, d', units: 'mm', value: 450 },
        ] },
        { title: 'Materials', fields: [
          { type: 'select', key: 'fck', label: 'Concrete fck', units: 'N/mm²', options: CONCRETE_CLASSES, numeric: true, value: 32 },
          { key: 'fyk', label: 'Steel fyk', units: 'N/mm²', value: 500 },
        ] },
        { title: 'Design actions (ULS)', fields: [
          { key: 'MEd', label: 'Bending moment, MEd', units: 'kNm', value: 150 },
          { key: 'VEd', label: 'Shear force, VEd', units: 'kN', value: 120 },
        ] },
        { title: 'Shear links', fields: [
          { type: 'select', key: 'philink', label: 'Link diameter', units: 'mm', options: BAR_SIZES, numeric: true, value: 10 },
          { key: 'slink', label: 'Link spacing, s', units: 'mm', value: 200 },
          { type: 'select', key: 'nlegs', label: 'No. of legs', options: [2, 3, 4], numeric: true, value: 2 },
        ] },
      ],
      compute(s) {
        const flex = beamFlexure(s);
        const minr = minFlexReinf(s);
        const shear = beamShear({ ...s, Asreq: flex.values.Asreq });
        return {
          records: [...flex.records, ...minr.records, ...shear.records],
          checks: [...flex.checks, ...shear.checks],
        };
      },
      todo: [
        'Select main bars to provide As ≥ As,req and ≥ As,min; check fit/clear spacing (EC2 Cl. 8.2).',
        'Detailing: anchorage & lap lengths (Cl. 8), curtailment, and bar spacing limits (see Anchorage tab).',
        'SLS: deflection (span/depth) and crack-width checks (EC2 Cl. 7) — not covered here.',
        'Confirm cover for exposure class and fire resistance (see Lookups → Cover).',
        'Confirm design actions MEd, VEd from the governing load combination (EC0).',
      ],
    });
  },
};
