import { calcView } from './_form.js';
import { beamFlexure, minFlexReinf, beamShear, reinforcementCheck, barSpacingCheck } from '../vendor/lib/ec2.js';
import { BAR_SIZES, areaProvided } from '../vendor/lib/rebar.js';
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
          { key: 'cnom', label: 'Nominal cover, cnom', units: 'mm', value: 30 },
        ] },
        { title: 'Materials', fields: [
          { type: 'select', key: 'fck', label: 'Concrete fck', units: 'N/mm²', options: CONCRETE_CLASSES, numeric: true, value: 32 },
          { key: 'fyk', label: 'Steel fyk', units: 'N/mm²', value: 500 },
        ] },
        { title: 'Design actions (ULS)', fields: [
          { key: 'MEd', label: 'Bending moment, MEd', units: 'kNm', value: 150 },
          { key: 'VEd', label: 'Shear force, VEd', units: 'kN', value: 120 },
        ] },
        { title: 'Main reinforcement (tension)', fields: [
          { type: 'select', key: 'phimain', label: 'Bar diameter', units: 'mm', options: BAR_SIZES, numeric: true, value: 20 },
          { type: 'select', key: 'nmain', label: 'No. of bars', options: [2, 3, 4, 5, 6, 7, 8], numeric: true, value: 3 },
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
        const Asprov = areaProvided(s.phimain, s.nmain);
        const reinf = reinforcementCheck({ Asreq: flex.values.Asreq, Asmin: minr.values.Asmin, Asprov });
        const spacing = barSpacingCheck({ b: s.b, cnom: s.cnom, philink: s.philink, phimain: s.phimain, nmain: s.nmain });
        return {
          records: [...flex.records, ...minr.records, ...reinf.records, ...spacing.records, ...shear.records],
          checks: [...flex.checks, ...reinf.checks, ...spacing.checks, ...shear.checks],
        };
      },
      todo: [
        'Detailing: anchorage & lap lengths (Cl. 8), curtailment, and bar spacing limits (see Anchorage tab).',
        'SLS: deflection (span/depth) and crack-width checks (EC2 Cl. 7) — not covered here.',
        'Confirm cover for exposure class and fire resistance (see Lookups → Cover).',
        'Confirm design actions MEd, VEd from the governing load combination (EC0).',
      ],
    });
  },
};
