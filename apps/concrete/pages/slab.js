import { calcView } from './_form.js';
import { slabStrip, reinforcementCheck } from '../vendor/lib/ec2.js';
import { BAR_SIZES, areaPerMetre, spacingForArea } from '../vendor/lib/rebar.js';
import { CONCRETE_CLASSES } from '../vendor/lib/materials.js';

export const slabPage = {
  id: 'slab',
  label: 'Slab/Wall',
  icon: '▤',
  render(view) {
    calcView(view, {
      type: 'rc_slab',
      title: 'RC slab / wall strip - flexure per metre width',
      sections: [
        { title: 'Geometry (per 1 m strip)', fields: [
          { key: 'h', label: 'Thickness, h', units: 'mm', value: 250 },
          { key: 'cnom', label: 'Nominal cover, cnom', units: 'mm', value: 30 },
        ] },
        { title: 'Materials', fields: [
          { type: 'select', key: 'fck', label: 'Concrete fck', units: 'N/mm²', options: CONCRETE_CLASSES, numeric: true, value: 32 },
          { key: 'fyk', label: 'Steel fyk', units: 'N/mm²', value: 500 },
        ] },
        { title: 'Design action (ULS)', fields: [
          { key: 'MEd', label: 'Moment per metre, MEd', units: 'kNm/m', value: 80 },
        ] },
        { title: 'Main reinforcement provided', fields: [
          { type: 'select', key: 'phimain', label: 'Bar diameter', units: 'mm', options: BAR_SIZES, numeric: true, value: 16 },
          { key: 'sprov', label: 'Bar spacing, s', units: 'mm', value: 150 },
        ] },
      ],
      compute(s) {
        const d = s.h - (s.cnom + s.phimain / 2);
        const r = slabStrip({ ...s, d });
        const Asprov = areaPerMetre(s.phimain, s.sprov);
        const reinf = reinforcementCheck({ Asreq: r.values.Asreq, Asmin: r.values.Asmin, Asprov, units: 'mm2/m' });
        const sMaxCheck = { pass: s.sprov <= r.values.sMax, message: s.sprov <= r.values.sMax
          ? `PASS - spacing provided (${s.sprov} mm) <= s_max (${r.values.sMax.toFixed(0)} mm)`
          : `FAIL - spacing provided (${s.sprov} mm) > s_max (${r.values.sMax.toFixed(0)} mm); reduce spacing` };
        const sSuggest = Math.floor(Math.min(spacingForArea(s.phimain, Math.max(r.values.Asreq, r.values.Asmin)), r.values.sMax) / 25) * 25;
        return {
          records: [
            { name: 'd', description: 'Effective depth, d = h - cnom - φ/2', symbol: 'd', value: d, units: 'mm', style: 'output', numfmt: '0' },
            ...r.records,
            ...reinf.records,
            { name: 'ssuggest', description: `Suggested φ${s.phimain} spacing (≤ s_max, rounded to 25 mm)`, symbol: 's', value: sSuggest, units: 'mm', style: 'output', numfmt: '0' },
          ],
          checks: [...r.checks, ...reinf.checks, sMaxCheck],
        };
      },
      todo: [
        'Provide secondary (transverse) reinforcement ≥ As,sec; check max spacing for secondary bars.',
        'SLS: deflection (span/depth ratio) and crack control (Cl. 7) — not covered here.',
        'For walls: check vertical/horizontal reinforcement minima (Cl. 9.6) and any axial/out-of-plane effects.',
        'Anchorage & laps at supports/edges (Cl. 8 — see Anchorage tab).',
        'Confirm cover for exposure & fire (see Lookups → Cover) and design moment from analysis.',
      ],
    });
  },
};
