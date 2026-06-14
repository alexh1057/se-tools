import { calcView } from './_form.js';
import { slabStrip } from '../vendor/lib/ec2.js';
import { BAR_SIZES, spacingForArea } from '../vendor/lib/rebar.js';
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
          { type: 'select', key: 'phimain', label: 'Main bar diameter', units: 'mm', options: BAR_SIZES, numeric: true, value: 16 },
        ] },
        { title: 'Materials', fields: [
          { type: 'select', key: 'fck', label: 'Concrete fck', units: 'N/mm²', options: CONCRETE_CLASSES, numeric: true, value: 32 },
          { key: 'fyk', label: 'Steel fyk', units: 'N/mm²', value: 500 },
        ] },
        { title: 'Design action (ULS)', fields: [
          { key: 'MEd', label: 'Moment per metre, MEd', units: 'kNm/m', value: 80 },
        ] },
      ],
      compute(s) {
        const d = s.h - (s.cnom + s.phimain / 2);
        const r = slabStrip({ ...s, d });
        const As = Math.max(r.values.Asreq, r.values.Asmin);
        const sReq = Math.min(spacingForArea(s.phimain, As), r.values.sMax);
        const sRound = Math.floor(sReq / 25) * 25; // round down to 25 mm
        return {
          records: [
            { name: 'd', description: 'Effective depth, d = h - cnom - φ/2', symbol: 'd', value: d, units: 'mm', style: 'output', numfmt: '0' },
            ...r.records,
            { name: 'sprov', description: `Suggested φ${s.phimain} spacing (≤ s_max, rounded to 25 mm)`, symbol: 's', value: sRound, units: 'mm', style: 'output', numfmt: '0' },
          ],
          checks: r.checks,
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
