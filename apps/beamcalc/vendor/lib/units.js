// Unit conversions for structural engineering quantities.
// Each category maps a unit symbol -> factor to that category's base unit.
// convert(value, from, to) finds the category containing both units.

export const UNITS = {
  length: { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 },
  force: { N: 1, kN: 1000, MN: 1e6, kip: 4448.2216, lbf: 4.4482216 },
  moment: { Nmm: 1, Nm: 1000, kNm: 1e6, MNm: 1e9, 'kip·ft': 1355817.95, 'lbf·ft': 1355.81795 },
  stress: { 'N/mm²': 1, MPa: 1, kPa: 1e-3, Pa: 1e-6, GPa: 1000, psi: 0.00689476, ksi: 6.89476 },
  area: { 'mm²': 1, 'cm²': 100, 'm²': 1e6, 'in²': 645.16, 'ft²': 92903.04 },
  // line (distributed) load, base = N/mm  (note 1 kN/m == 1 N/mm)
  lineLoad: { 'N/mm': 1, 'kN/m': 1, 'kip/ft': 14.5939029, 'lbf/ft': 0.0145939 },
  // area (pressure) load, base = kN/m²  (== kPa)
  areaLoad: { 'kN/m²': 1, kPa: 1, 'N/mm²': 1000, MPa: 1000, psf: 0.04788026, psi: 6.89476 },
};

// Human-readable category labels for UI.
export const UNIT_LABELS = {
  length: 'Length',
  force: 'Force',
  moment: 'Moment',
  stress: 'Stress / pressure',
  area: 'Area',
  lineLoad: 'Distributed load (line)',
  areaLoad: 'Distributed load (area)',
};

export function convert(value, from, to) {
  for (const cat of Object.values(UNITS)) {
    if (from in cat && to in cat) {
      return (value * cat[from]) / cat[to];
    }
  }
  throw new Error(`convert: no category contains both "${from}" and "${to}"`);
}
