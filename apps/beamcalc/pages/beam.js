// Tedds-style RC beam analysis & design (EN 1992-1-1, UK NA).
// Single simply supported span: EC0 load combination + elastic analysis, then
// ULS flexure & shear, SLS deflection (span/depth) and crack control, all
// presented as a flowing printable calculation document with clause references
// in the margin — the format used by proprietary calc pads such as Tedds.

import { el, card, numberField, selectField, textField, diagram } from '../vendor/ui/shell.js';
import {
  beamFlexure, minFlexReinf, beamShear, reinforcementCheck, barSpacingCheck,
  beamMomentCapacity, spanDepthCheck, crackControlSpacing,
} from '../vendor/lib/ec2.js';
import { ssBeamCombined } from '../vendor/lib/analysis.js';
import { BAR_SIZES, areaProvided } from '../vendor/lib/rebar.js';
import { CONCRETE_CLASSES, concreteProps, steelProps, GAMMA_C, GAMMA_S } from '../vendor/lib/materials.js';
import { rec, check, calcResult, toJSON } from '../vendor/lib/result.js';
import { renderSheet, ln, chk, note, dom, fmt } from './_sheet.js';

// Cylinder -> cube strength for the C-class label, EC2 Table 3.1.
const CUBE = { 12: 15, 16: 20, 20: 25, 25: 30, 28: 35, 30: 37, 32: 40, 35: 45, 40: 50, 45: 55, 50: 60, 55: 67, 60: 75 };

const PSI2_OPTIONS = [
  { value: 0.3, label: '0.3 — offices / residential (cat. A/B)' },
  { value: 0.6, label: '0.6 — congregation / shopping (cat. C/D)' },
  { value: 0.8, label: '0.8 — storage (cat. E)' },
];
const YESNO = [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }];

function download(name, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// Full calculation: analysis + design. Returns the sheet sections plus the
// flat records/checks lists for the JSON export.
// ---------------------------------------------------------------------------
function compute(s) {
  const { L, b, h, cnom, fck, fyk, phimain, nmain, philink, slink, nlegs } = s;
  if (!(L > 0)) throw new Error('Span L must be greater than 0');
  if (!(b > 0 && h > 0)) throw new Error('Section dimensions b and h must be greater than 0');
  if (!(cnom >= 0)) throw new Error('Cover cnom must be zero or positive');
  if (!(slink > 0)) throw new Error('Link spacing must be greater than 0');
  const d = h - cnom - philink - phimain / 2;
  if (!(d > 0)) throw new Error('Effective depth d = h − cnom − φlink − φ/2 must be greater than 0');

  // ---- Loading & analysis ---------------------------------------------------
  const sw = s.includeSW === 'yes' ? (25 * b * h) / 1e6 : 0; // kN/m, 25 kN/m3
  const wG = s.gk + sw;
  const wULS = 1.35 * wG + 1.5 * s.qk;
  const wQP = wG + s.psi2 * s.qk;
  const points = s.points.filter((p) => (p.PG || 0) !== 0 || (p.PQ || 0) !== 0);
  const ptsULS = points.map((p) => ({ P: 1.35 * (p.PG || 0) + 1.5 * (p.PQ || 0), a: p.a }));
  const ptsQP = points.map((p) => ({ P: (p.PG || 0) + s.psi2 * (p.PQ || 0), a: p.a }));
  const uls = ssBeamCombined({ L, w: wULS, points: ptsULS });
  const qp = ssBeamCombined({ L, w: wQP, points: ptsQP });
  const MEd = uls.values.Mmax;
  const VEd = uls.values.Vmax;
  const Mqp = qp.values.Mmax;

  // ---- Materials -------------------------------------------------------------
  const cp = concreteProps(fck);
  const sp = steelProps({ fyk });

  // ---- ULS design -------------------------------------------------------------
  const flex = beamFlexure({ b, d, fck, fyk, MEd });
  const minr = minFlexReinf({ b, d, fck, fyk });
  const Asmax = 0.04 * b * h;
  const Asprov = areaProvided(phimain, nmain);
  const reinf = reinforcementCheck({ Asreq: flex.values.Asreq, Asmin: minr.values.Asmin, Asprov });
  const spacing = barSpacingCheck({ b, cnom, philink, phimain, nmain });
  const cap = beamMomentCapacity({ b, d, fck, fyk, Asprov, MEd });
  const shear = beamShear({ b, d, fck, fyk, VEd, Asreq: flex.values.Asreq, philink, slink, nlegs });

  // ---- SLS checks --------------------------------------------------------------
  const defl = spanDepthCheck({ leff: L, b, d, fck, Asreq: flex.values.Asreq, Asprov, brittle: s.brittle === 'yes' });
  const sbar = nmain > 1 ? (b - 2 * cnom - 2 * philink - phimain) / (nmain - 1) : null;
  const crack = crackControlSpacing({ fyk, Asreq: flex.values.Asreq, Asprov, Mqp, MEd, sbar });

  const AsmaxPass = Asprov <= Asmax;
  const v = flex.values;

  // ---- Design summary -----------------------------------------------------------
  const utils = [
    ['Bending (MEd / MRd)', MEd / cap.values.MRd, MEd <= cap.values.MRd && v.K <= v.Kprime],
    ['Reinforcement (As,gov / As,prov)', reinf.values.util, reinf.values.pass && AsmaxPass && spacing.values.pass],
    ['Shear links (VEd / VRd,s)', VEd / shear.values.VRds, VEd <= shear.values.VRds && shear.values.rhow >= shear.values.rhowmin && slink <= shear.values.slmax],
    ['Shear strut (VEd / VRd,max)', VEd / shear.values.VRdmax, VEd <= shear.values.VRdmax],
    ['Deflection (l/d actual / allowable)', defl.values.ldActual / defl.values.ldAllow, defl.values.pass],
    ['Crack control (s / smax)', sbar == null ? null : sbar / crack.values.smax, crack.values.pass],
  ];
  const allPass = utils.every(([, , ok]) => ok);
  const maxUtil = Math.max(...utils.map(([, u]) => u ?? 0));

  const summaryTable = el('table', { class: 'data' }, [
    el('thead', {}, el('tr', {}, [el('th', {}, 'Check'), el('th', {}, 'Utilisation'), el('th', {}, 'Status')])),
    el('tbody', {}, utils.map(([label, util, ok]) => el('tr', {}, [
      el('td', {}, label),
      el('td', {}, util == null ? 'n/a' : fmt(util, 2)),
      el('td', { style: `color: var(--${ok ? 'pass' : 'fail'}); font-weight:700` }, ok ? 'PASS' : 'FAIL'),
    ]))),
  ]);

  // ---- Sheet sections --------------------------------------------------------
  const sections = [];

  sections.push({
    title: 'Design summary',
    items: [
      dom(summaryTable),
      ln(null, `Governing utilisation = ${fmt(maxUtil, 2)}`, null),
    ],
  });

  sections.push({
    title: 'Beam details & materials',
    ref: 'EN 1992-1-1',
    items: [
      ln('Beam geometry (simply supported, rectangular section)',
        `L = ${fmt(L, 2)} m;  b = ${fmt(b, 0)} mm;  h = ${fmt(h, 0)} mm;  cnom = ${fmt(cnom, 0)} mm`, null),
      ln('Concrete strength class', null, `C${fck}/${CUBE[fck] ?? '-'}`, 'Table 3.1'),
      ln('Partial factors (persistent & transient)', `γC = ${fmt(GAMMA_C, 2)};  γS = ${fmt(GAMMA_S, 2)}`, null, 'Table 2.1N'),
      ln('Design compressive strength', `fcd = αcc·fck/γC = 0.85 × ${fck} / ${fmt(GAMMA_C, 2)}`, `${fmt(cp.fcd, 1)} N/mm²`, 'Exp 3.15'),
      ln('Mean tensile strength', `fctm = 0.30·fck^(2/3)`, `${fmt(cp.fctm, 2)} N/mm²`, 'Table 3.1'),
      ln('Reinforcement yield strength', `fyk = ${fyk} N/mm²;  fyd = fyk/γS = ${fyk} / ${fmt(GAMMA_S, 2)}`, `${fmt(sp.fyd, 1)} N/mm²`, 'Cl. 3.2.7'),
    ],
  });

  const loadItems = [];
  if (sw > 0) {
    loadItems.push(ln('Beam self-weight (25 kN/m³)',
      `sw = 25 × ${fmt(b / 1000, 3)} × ${fmt(h / 1000, 3)}`, `${fmt(sw, 2)} kN/m`, 'EC1-1-1'));
  }
  loadItems.push(
    ln('Characteristic uniform loads',
      `gk = ${fmt(s.gk, 2)} kN/m${sw > 0 ? ` (+ sw = ${fmt(sw, 2)} kN/m)` : ''};  qk = ${fmt(s.qk, 2)} kN/m`, null),
  );
  points.forEach((p, i) => {
    loadItems.push(ln(`Point load ${i + 1} at a = ${fmt(p.a, 2)} m`,
      `PG = ${fmt(p.PG || 0, 1)} kN;  PQ = ${fmt(p.PQ || 0, 1)} kN;  PEd = 1.35×${fmt(p.PG || 0, 1)} + 1.5×${fmt(p.PQ || 0, 1)}`,
      `${fmt(ptsULS[i].P, 1)} kN`, 'EC0 Exp 6.10'));
  });
  loadItems.push(
    ln('Design (ULS) uniform load',
      `wEd = 1.35×(gk + sw) + 1.5×qk = 1.35×${fmt(wG, 2)} + 1.5×${fmt(s.qk, 2)}`, `${fmt(wULS, 2)} kN/m`, 'EC0 Exp 6.10'),
    ln('Support reactions (ULS)',
      `RA = ${fmt(uls.values.R1, 1)} kN;  RB = ${fmt(uls.values.R2, 1)} kN`, null),
    ln('Design bending moment', `MEd = Mmax at x = ${fmt(uls.values.xMmax, 2)} m`, `${fmt(MEd, 1)} kNm`),
    ln('Design shear force', `VEd = Vmax (at support)`, `${fmt(VEd, 1)} kN`),
    ln('Quasi-permanent moment (for crack control)',
      `wqp = gk + sw + ψ2·qk = ${fmt(wG, 2)} + ${fmt(s.psi2, 1)}×${fmt(s.qk, 2)} = ${fmt(wQP, 2)} kN/m;  Mqp`,
      `${fmt(Mqp, 1)} kNm`, 'EC0 Exp 6.16b'),
    dom(diagram({ samples: uls.samples, key: 'V', label: 'ULS shear force V (kN)', unit: 'kN', span: L, color: 'var(--accent)' })),
    dom(diagram({ samples: uls.samples, key: 'M', label: 'ULS bending moment M (kNm)', unit: 'kNm', span: L, color: 'var(--pass)', flip: true })),
  );
  sections.push({ title: 'Loading & analysis', ref: 'EN 1990', items: loadItems });

  sections.push({
    title: 'Flexural design (ULS)',
    ref: 'Cl. 6.1',
    items: [
      ln('Effective depth (single layer of tension bars)',
        `d = h − cnom − φlink − φ/2 = ${fmt(h, 0)} − ${fmt(cnom, 0)} − ${fmt(philink, 0)} − ${fmt(phimain / 2, 0)}`, `${fmt(d, 0)} mm`),
      ln('Relative flexural stress',
        `K = MEd/(b·d²·fck) = ${fmt(MEd, 1)}×10⁶ / (${fmt(b, 0)} × ${fmt(d, 0)}² × ${fck})`, fmt(v.K, 3), 'CCIP-060'),
      chk(v.K <= v.Kprime, v.K <= v.Kprime
        ? `K = ${fmt(v.K, 3)} ≤ K′ = ${fmt(v.Kprime, 3)} — singly reinforced section OK`
        : `K = ${fmt(v.K, 3)} > K′ = ${fmt(v.Kprime, 3)} — compression steel required; increase section`),
      ln('Lever arm', `z = d·min(0.5 + √(0.25 − K/1.134), 0.95)`, `${fmt(v.z, 0)} mm`, 'CCIP-060'),
      ln('Neutral axis depth', `x = (d − z)/0.4`, `${fmt(v.x, 0)} mm`),
      ln('Tension reinforcement required',
        `As,req = MEd/(fyd·z) = ${fmt(MEd, 1)}×10⁶ / (${fmt(sp.fyd, 1)} × ${fmt(v.z, 0)})`, `${fmt(v.Asreq, 0)} mm²`),
      ln('Minimum reinforcement',
        `As,min = max(0.26·fctm/fyk·b·d, 0.0013·b·d) = max(${fmt(minr.values.Asmin1, 0)}, ${fmt(minr.values.Asmin2, 0)})`,
        `${fmt(minr.values.Asmin, 0)} mm²`, 'Cl. 9.2.1.1'),
      ln('Maximum reinforcement', `As,max = 0.04·b·h`, `${fmt(Asmax, 0)} mm²`, 'Cl. 9.2.1.1(3)'),
      ln('Reinforcement provided', `${nmain} × H${phimain}`, `As,prov = ${fmt(Asprov, 0)} mm²`),
      chk(reinf.values.pass,
        reinf.values.pass
          ? `As,prov = ${fmt(Asprov, 0)} mm² ≥ max(As,req, As,min) = ${fmt(reinf.values.Asgovern, 0)} mm² — PASS (util ${fmt(reinf.values.util, 2)})`
          : `As,prov = ${fmt(Asprov, 0)} mm² < max(As,req, As,min) = ${fmt(reinf.values.Asgovern, 0)} mm² — FAIL: add reinforcement`),
      chk(AsmaxPass, AsmaxPass
        ? `As,prov = ${fmt(Asprov, 0)} mm² ≤ As,max = ${fmt(Asmax, 0)} mm² — PASS`
        : `As,prov = ${fmt(Asprov, 0)} mm² > As,max = ${fmt(Asmax, 0)} mm² — FAIL: section too small`, 'Cl. 9.2.1.1(3)'),
      ln('Clear spacing between bars',
        `s,clear = (b − 2·cnom − 2·φlink − ${nmain}·φ)/${Math.max(nmain - 1, 1)}`, `${fmt(spacing.values.clear, 0)} mm`, 'Cl. 8.2'),
      chk(spacing.values.pass, spacing.values.pass
        ? `Clear bar spacing ${fmt(spacing.values.clear, 0)} mm ≥ min ${fmt(spacing.values.smin, 0)} mm — PASS`
        : `Clear bar spacing ${fmt(spacing.values.clear, 0)} mm < min ${fmt(spacing.values.smin, 0)} mm — FAIL: use two layers or a wider section`, 'Cl. 8.2'),
      ln('Moment capacity with As,prov',
        `MRd = As,prov·fyd·z = ${fmt(Asprov, 0)} × ${fmt(sp.fyd, 1)} × ${fmt(cap.values.z, 0)}×10⁻⁶`, `${fmt(cap.values.MRd, 1)} kNm`),
      chk(MEd <= cap.values.MRd, MEd <= cap.values.MRd
        ? `MEd = ${fmt(MEd, 1)} kNm ≤ MRd = ${fmt(cap.values.MRd, 1)} kNm — PASS (util ${fmt(MEd / cap.values.MRd, 2)})`
        : `MEd = ${fmt(MEd, 1)} kNm > MRd = ${fmt(cap.values.MRd, 1)} kNm — FAIL`),
    ],
  });

  const sv = shear.values;
  sections.push({
    title: 'Shear design (ULS)',
    ref: 'Cl. 6.2',
    items: [
      ln('Shear resistance without links',
        `VRd,c (k = ${fmt(sv.k, 2)}, ρl = ${fmt(sv.rhol, 4)})`, `${fmt(sv.VRdc, 1)} kN`, 'Cl. 6.2.2'),
      note(sv.linksRequired
        ? `VEd = ${fmt(VEd, 1)} kN > VRd,c — shear reinforcement is required; links designed below.`
        : `VEd = ${fmt(VEd, 1)} kN ≤ VRd,c — links not required for strength; minimum links still provided.`),
      ln('Links provided',
        `${nlegs} legs H${philink} @ ${fmt(slink, 0)} mm (Asw = ${fmt(sv.Asw, 0)} mm²)`, null),
      ln('Shear resistance of links (cot θ = 2.5)',
        `VRd,s = (Asw/s)·0.9d·fywd·cot θ = (${fmt(sv.Asw, 0)}/${fmt(slink, 0)}) × ${fmt(sv.zv, 0)} × ${fmt(sv.fywd, 1)} × 2.5`,
        `${fmt(sv.VRds, 1)} kN`, 'Cl. 6.2.3'),
      chk(VEd <= sv.VRds, VEd <= sv.VRds
        ? `VEd = ${fmt(VEd, 1)} kN ≤ VRd,s = ${fmt(sv.VRds, 1)} kN — PASS (util ${fmt(VEd / sv.VRds, 2)})`
        : `VEd = ${fmt(VEd, 1)} kN > VRd,s = ${fmt(sv.VRds, 1)} kN — FAIL: more/closer links`),
      ln('Maximum shear (concrete strut)',
        `VRd,max (ν1 = ${fmt(sv.v1, 3)})`, `${fmt(sv.VRdmax, 1)} kN`, 'Cl. 6.2.3'),
      chk(VEd <= sv.VRdmax, VEd <= sv.VRdmax
        ? `VEd = ${fmt(VEd, 1)} kN ≤ VRd,max = ${fmt(sv.VRdmax, 1)} kN — PASS`
        : `VEd = ${fmt(VEd, 1)} kN > VRd,max = ${fmt(sv.VRdmax, 1)} kN — FAIL: section too small for shear`),
      ln('Shear reinforcement ratios',
        `ρw = Asw/(s·b) = ${fmt(sv.rhow, 4)};  ρw,min = 0.08·√fck/fyk = ${fmt(sv.rhowmin, 4)}`, null, 'Cl. 9.2.2'),
      chk(sv.rhow >= sv.rhowmin, sv.rhow >= sv.rhowmin
        ? `ρw ≥ ρw,min — minimum shear reinforcement PASS`
        : `ρw < ρw,min — FAIL: reduce link spacing or increase diameter`, 'Cl. 9.2.2(5)'),
      chk(slink <= sv.slmax, slink <= sv.slmax
        ? `Link spacing ${fmt(slink, 0)} mm ≤ 0.75d = ${fmt(sv.slmax, 0)} mm — PASS`
        : `Link spacing ${fmt(slink, 0)} mm > 0.75d = ${fmt(sv.slmax, 0)} mm — FAIL`, 'Cl. 9.2.2(6)'),
    ],
  });

  const dv = defl.values;
  sections.push({
    title: 'Deflection control (SLS)',
    ref: 'Cl. 7.4.2',
    items: [
      ln('Reinforcement ratios',
        `ρ = As,req/(b·d) = ${fmt(dv.rho, 4)};  ρ0 = √fck×10⁻³ = ${fmt(dv.rho0, 4)}`, null),
      ln(`Basic span/depth ratio (Exp 7.16${dv.lightlyReinforced ? 'a' : 'b'}, K = 1.0 simply supported)`,
        `l/d(basic)`, fmt(dv.basic, 1), 'Exp 7.16'),
      ln('Modification factors',
        `F1 = ${fmt(dv.F1, 2)} (rectangular);  F2 = ${fmt(dv.F2, 2)}${s.brittle === 'yes' ? ' (brittle partitions)' : ''};  F3 = min(As,prov/As,req, 1.5) = ${fmt(dv.F3, 2)}`,
        null, 'UK NA'),
      ln('Allowable span/depth', `(l/d)allow = ${fmt(dv.basic, 1)} × ${fmt(dv.F1, 2)} × ${fmt(dv.F2, 2)} × ${fmt(dv.F3, 2)}`, fmt(dv.ldAllow, 1)),
      ln('Actual span/depth', `(l/d)actual = ${fmt(L * 1000, 0)} / ${fmt(d, 0)}`, fmt(dv.ldActual, 1)),
      chk(dv.pass, dv.pass
        ? `(l/d)actual = ${fmt(dv.ldActual, 1)} ≤ (l/d)allow = ${fmt(dv.ldAllow, 1)} — deflection PASS (util ${fmt(dv.ldActual / dv.ldAllow, 2)})`
        : `(l/d)actual = ${fmt(dv.ldActual, 1)} > (l/d)allow = ${fmt(dv.ldAllow, 1)} — FAIL: increase d or As,prov, or calculate deflection directly`),
    ],
  });

  const cv = crack.values;
  sections.push({
    title: 'Crack control (SLS)',
    ref: 'Cl. 7.3.3',
    items: [
      ln('Service steel stress (quasi-permanent)',
        `σs = fyd·(As,req/As,prov)·(Mqp/MEd) = ${fmt(sp.fyd, 1)} × ${fmt(v.Asreq / Asprov, 3)} × ${fmt(Mqp / MEd, 3)}`,
        `${fmt(cv.sigmas, 0)} N/mm²`),
      ln('Maximum bar spacing for wk = 0.3 mm', `smax (Table 7.3N, interpolated)`, `${fmt(cv.smax, 0)} mm`, 'Table 7.3N'),
      sbar == null
        ? note('Single bar in the tension layer — the bar-spacing limit is not applicable.')
        : ln('Actual bar centre-to-centre spacing', `s = ${fmt(sbar, 0)} mm`, null),
      chk(cv.pass, sbar == null
        ? 'Crack control by bar spacing — not applicable for a single bar'
        : cv.pass
          ? `Bar spacing ${fmt(sbar, 0)} mm ≤ smax = ${fmt(cv.smax, 0)} mm — crack control PASS`
          : `Bar spacing ${fmt(sbar, 0)} mm > smax = ${fmt(cv.smax, 0)} mm — FAIL: add bars or reduce steel stress`),
    ],
  });

  sections.push({
    title: 'Notes & limitations',
    items: [
      note('Single simply supported rectangular span; loads applied as entered (characteristic values) and combined per EC0 Exp 6.10 (ULS) and Exp 6.16b (quasi-permanent).'),
      note('Tension reinforcement assumed in a single layer at midspan, constant along the beam; compression reinforcement not designed (K ≤ K′ enforced).'),
      note('Still to check: anchorage & lap lengths (Cl. 8), curtailment, torsion, fire resistance, and cover for the exposure class (see the Concrete and Lookups apps).'),
    ],
  });

  // ---- Flat records/checks for the JSON export -------------------------------
  const inputRecs = [
    rec('L', 'Span (simply supported)', 'L', L, 'm', { style: 'input_y', numfmt: '0.00' }),
    rec('b', 'Section width', 'b', b, 'mm', { style: 'input_y', numfmt: '0' }),
    rec('h', 'Section depth', 'h', h, 'mm', { style: 'input_y', numfmt: '0' }),
    rec('cnom', 'Nominal cover', 'c_nom', cnom, 'mm', { style: 'input_y', numfmt: '0' }),
    rec('d', 'Effective depth, d = h - cnom - philink - phi/2', 'd', d, 'mm', { numfmt: '0' }),
    rec('gk', 'Permanent UDL (excl. self-weight)', 'g_k', s.gk, 'kN/m', { style: 'input_y' }),
    rec('qk', 'Variable UDL', 'q_k', s.qk, 'kN/m', { style: 'input_y' }),
    rec('sw', 'Self-weight (25 kN/m3)', 'sw', sw, 'kN/m', { numfmt: '0.00' }),
    rec('wULS', 'Design UDL, wEd = 1.35(gk+sw) + 1.5qk', 'w_Ed', wULS, 'kN/m', { ref: 'EC0 Exp 6.10' }),
    rec('MEd', 'Design bending moment', 'M_Ed', MEd, 'kNm', { numfmt: '0.0' }),
    rec('VEd', 'Design shear force', 'V_Ed', VEd, 'kN', { numfmt: '0.0' }),
    rec('Mqp', 'Quasi-permanent moment', 'M_qp', Mqp, 'kNm', { ref: 'EC0 Exp 6.16b', numfmt: '0.0' }),
  ];
  const records = [
    ...inputRecs, ...uls.records, ...flex.records, ...minr.records,
    rec('Asmax', 'Max reinforcement, As,max = 0.04.b.h', 'A_s,max', Asmax, 'mm2', { ref: 'EC2 Cl. 9.2.1.1(3)', numfmt: '0' }),
    ...reinf.records, ...spacing.records, ...cap.records, ...shear.records, ...defl.records, ...crack.records,
  ];
  const checks = [
    ...flex.checks, ...reinf.checks,
    check(AsmaxPass, AsmaxPass
      ? `PASS - As,prov (${Asprov.toFixed(0)} mm2) <= As,max (${Asmax.toFixed(0)} mm2)`
      : `FAIL - As,prov (${Asprov.toFixed(0)} mm2) > As,max (${Asmax.toFixed(0)} mm2)`),
    ...spacing.checks, ...cap.checks, ...shear.checks, ...defl.checks, ...crack.checks,
  ];

  return { sections, records, checks, allPass, maxUtil };
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export const beamPage = {
  id: 'beam',
  label: 'Beam design',
  icon: '📄',
  render(view) {
    const state = {
      project: '', jobRef: '', member: 'Beam B1', calcsBy: '', date: new Date().toISOString().slice(0, 10),
      L: 6.0, b: 300, h: 500, cnom: 30,
      fck: 32, fyk: 500,
      gk: 12, qk: 8, includeSW: 'yes', psi2: 0.3, brittle: 'no', points: [],
      phimain: 20, nmain: 3, philink: 10, slink: 200, nlegs: 2,
    };

    const sheetWrap = el('div');

    function recompute() {
      let out;
      try {
        out = compute(state);
      } catch (e) {
        sheetWrap.replaceChildren(renderSheet({
          title: 'RC BEAM ANALYSIS & DESIGN (EN 1992-1-1)',
          header: state,
          status: { pass: false, text: 'INPUT ERROR' },
          sections: [{ title: 'Input error', items: [note(e.message)] }],
        }));
        state.__out = null;
        return;
      }
      state.__out = out;
      sheetWrap.replaceChildren(renderSheet({
        title: 'RC BEAM ANALYSIS & DESIGN (EN 1992-1-1)',
        header: state,
        status: {
          pass: out.allPass,
          text: out.allPass
            ? `DESIGN SUMMARY — PASS (governing utilisation ${fmt(out.maxUtil, 2)})`
            : 'DESIGN SUMMARY — FAIL (see checks below)',
        },
        sections: out.sections,
      }));
    }

    // ---- Point-load rows -----------------------------------------------------
    const ptWrap = el('div');
    function rebuildPoints() {
      ptWrap.replaceChildren(...state.points.map((p, i) =>
        el('div', { class: 'ptrow' }, [
          numberField({ key: 'PG', label: `PG,${i + 1} (perm.)`, units: 'kN', value: p.PG }, p, recompute),
          numberField({ key: 'PQ', label: `PQ,${i + 1} (var.)`, units: 'kN', value: p.PQ }, p, recompute),
          numberField({ key: 'a', label: 'Position a', units: 'm', value: p.a }, p, recompute),
          el('button', {
            class: 'btn-remove',
            onclick: () => { state.points.splice(i, 1); rebuildPoints(); recompute(); },
          }, '✕'),
        ])));
    }
    const addPointBtn = el('button', {
      class: 'btn secondary',
      onclick: () => {
        state.points.push({ PG: 0, PQ: 50, a: Math.round((state.L / 2) * 100) / 100 });
        rebuildPoints();
        recompute();
      },
    }, '+ Add point load');

    // ---- Input form ----------------------------------------------------------
    const noPrint = (node) => el('div', { class: 'no-print' }, node);

    view.appendChild(noPrint(card('Project details (sheet header)', [
      textField({ key: 'project', label: 'Project', placeholder: 'Project name' }, state, recompute),
      textField({ key: 'jobRef', label: 'Job no.', placeholder: 'e.g. 24-105' }, state, recompute),
      textField({ key: 'member', label: 'Member reference' }, state, recompute),
      textField({ key: 'calcsBy', label: 'Calcs by (initials)' }, state, recompute),
      textField({ key: 'date', label: 'Date' }, state, recompute),
    ])));

    view.appendChild(noPrint(card('Geometry & materials', [
      numberField({ key: 'L', label: 'Span, L (simply supported)', units: 'm', value: state.L }, state, recompute),
      numberField({ key: 'b', label: 'Section width, b', units: 'mm', value: state.b }, state, recompute),
      numberField({ key: 'h', label: 'Overall depth, h', units: 'mm', value: state.h }, state, recompute),
      numberField({ key: 'cnom', label: 'Nominal cover, cnom', units: 'mm', value: state.cnom }, state, recompute),
      selectField({ key: 'fck', label: 'Concrete fck', units: 'N/mm²', options: CONCRETE_CLASSES, numeric: true, value: state.fck }, state, recompute),
      numberField({ key: 'fyk', label: 'Steel fyk', units: 'N/mm²', value: state.fyk }, state, recompute),
    ])));

    view.appendChild(noPrint(card('Loading (characteristic values)', [
      numberField({ key: 'gk', label: 'Permanent UDL, gk (excl. self-weight)', units: 'kN/m', value: state.gk }, state, recompute),
      numberField({ key: 'qk', label: 'Variable UDL, qk', units: 'kN/m', value: state.qk }, state, recompute),
      selectField({ key: 'includeSW', label: 'Include beam self-weight (25 kN/m³)', options: YESNO, value: state.includeSW }, state, recompute),
      selectField({ key: 'psi2', label: 'Quasi-permanent factor, ψ2', options: PSI2_OPTIONS, numeric: true, value: state.psi2 }, state, recompute),
      selectField({ key: 'brittle', label: 'Supports brittle partitions (deflection F2)', options: YESNO, value: state.brittle }, state, recompute),
      ptWrap,
      addPointBtn,
    ])));

    view.appendChild(noPrint(card('Reinforcement', [
      selectField({ key: 'phimain', label: 'Main bar diameter', units: 'mm', options: BAR_SIZES, numeric: true, value: state.phimain }, state, recompute),
      selectField({ key: 'nmain', label: 'No. of main bars (single layer)', options: [2, 3, 4, 5, 6, 7, 8], numeric: true, value: state.nmain }, state, recompute),
      selectField({ key: 'philink', label: 'Link diameter', units: 'mm', options: BAR_SIZES, numeric: true, value: state.philink }, state, recompute),
      numberField({ key: 'slink', label: 'Link spacing, s', units: 'mm', value: state.slink }, state, recompute),
      selectField({ key: 'nlegs', label: 'No. of link legs', options: [2, 3, 4], numeric: true, value: state.nlegs }, state, recompute),
    ])));

    view.appendChild(sheetWrap);

    view.appendChild(noPrint(card(null, [
      el('button', { class: 'btn', onclick: () => window.print() }, 'Print / save as PDF'),
      el('button', {
        class: 'btn secondary',
        onclick: () => {
          const out = state.__out;
          if (!out) return;
          const { __out, points, ...inputs } = state;
          const result = calcResult({
            type: 'rc_beam_design',
            title: 'RC beam analysis & design (EN 1992-1-1)',
            inputs: { ...inputs, points },
            records: out.records,
            checks: out.checks,
          });
          download(`rc_beam_design_${new Date().toISOString().slice(0, 10)}.json`, toJSON(result));
        },
      }, 'Export inputs + results (JSON)'),
    ])));

    rebuildPoints();
    recompute();
  },
};
