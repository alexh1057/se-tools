// EC2 (BS EN 1992-1-1) preliminary design calculations, UK National Annex.
// Formulas ported from the Excel examples in examples/rc_beam, rc_column, rc_roadbay.
// Each function returns { values, records, checks } so the same logic drives both
// the UI and the Node test harness, and serialises for the Excel handoff.

import { concreteProps, steelProps, GAMMA_C, GAMMA_S } from './materials.js';
import { rec, check } from './result.js';
import { barArea } from './rebar.js';

// ---------------------------------------------------------------------------
// Beam / slab flexure (singly reinforced rectangular section), CCIP-060 method.
// Inputs: b, d (mm), fck, fyk (MPa), MEd (kNm). Optional gammaC, gammaS, alphaCC, Kprime.
// ---------------------------------------------------------------------------
export function beamFlexure(inp) {
  const { b, d, fck, fyk = 500, MEd, gammaC = GAMMA_C, gammaS = GAMMA_S, alphaCC = 0.85, Kprime = 0.167 } = inp;
  const cp = concreteProps(fck, { gammaC, alphaCC });
  const sp = steelProps({ fyk, gammaS });

  const K = (MEd * 1e6) / (b * d * d * fck);
  const z = d * Math.min(0.5 + Math.sqrt(Math.max(0.25 - K / 1.134, 0)), 0.95);
  const x = (d - z) / 0.4;
  const Asreq = (MEd * 1e6) / (sp.fyd * z);

  const values = { K, Kprime, z, x, Asreq, fcd: cp.fcd, fyd: sp.fyd, fctm: cp.fctm };
  const records = [
    rec('fcd', 'Design compressive strength, fcd = alphaCC.fck/gammaC', 'f_cd', cp.fcd, 'N/mm2', { ref: 'EC2 Cl. 3.1.6(1)', style: 'output' }),
    rec('fyd', 'Design yield strength, fyd = fyk/gammaS', 'f_yd', sp.fyd, 'N/mm2', { ref: 'EC2 Cl. 3.2.7(2)', style: 'output' }),
    rec('K', 'Relative flexural stress, K = MEd.1e6/(b.d^2.fck)', 'K', K, '-', { ref: 'CCIP-060 Table 7', numfmt: '0.0000' }),
    rec('Kprime', "Limiting K' (singly reinforced, no redistribution)", "K'", Kprime, '-', { style: 'input_o', numfmt: '0.000' }),
    rec('z', 'Lever arm, z = d.MIN(0.5+SQRT(0.25-K/1.134), 0.95)', 'z', z, 'mm', { ref: 'CCIP-060 Table 7', numfmt: '0.0' }),
    rec('x', 'Neutral axis depth, x = (d-z)/0.4', 'x', x, 'mm', { numfmt: '0.0' }),
    rec('Asreq', 'Tension reinforcement required, As,req = MEd.1e6/(fyd.z)', 'A_s,req', Asreq, 'mm2', { ref: 'EC2 Cl. 6.1', numfmt: '0' }),
  ];
  const checks = [
    check(K <= Kprime, K <= Kprime
      ? `PASS - Bending: K (${K.toFixed(3)}) <= K' (${Kprime.toFixed(3)}); singly reinforced, util = ${(K / Kprime).toFixed(2)}`
      : "FAIL - K > K': compression reinforcement required (outside scope of preliminary calc)"),
  ];
  return { values, records, checks };
}

// ---------------------------------------------------------------------------
// Reinforcement provided vs required, e.g. As,prov >= max(As,req, As,min).
// Inputs: Asreq, Asmin, Asprov (consistent units - mm2 or mm2/m).
// ---------------------------------------------------------------------------
export function reinforcementCheck(inp) {
  const { Asreq, Asmin, Asprov, units = 'mm2' } = inp;
  const Asgovern = Math.max(Asreq, Asmin);
  const util = Asprov > 0 ? Asgovern / Asprov : Infinity;
  const pass = Asprov >= Asgovern;

  const values = { Asgovern, util, pass };
  const records = [
    rec('Asprov', 'Reinforcement provided, As,prov', 'A_s,prov', Asprov, units, { style: 'output', numfmt: '0' }),
  ];
  const checks = [
    check(pass, pass
      ? `PASS - As,prov (${Asprov.toFixed(0)} ${units}) >= max(As,req, As,min) (${Asgovern.toFixed(0)} ${units}); utilisation = ${(util * 100).toFixed(0)}%`
      : `FAIL - As,prov (${Asprov.toFixed(0)} ${units}) < max(As,req, As,min) (${Asgovern.toFixed(0)} ${units}); increase bar size/number or reduce spacing`),
  ];
  return { values, records, checks };
}

// ---------------------------------------------------------------------------
// Clear horizontal spacing between bars in a single layer, EC2 Cl. 8.2.
// Inputs: b (mm), cnom (mm), philink (mm), phimain (mm), nmain (bars in layer).
// Minimum clear spacing = max(phimain, dg + 5, 20 mm); aggregate size dg not
// modelled, so 20 mm governs unless phimain is larger.
// ---------------------------------------------------------------------------
export function barSpacingCheck(inp) {
  const { b, cnom, philink, phimain, nmain } = inp;
  const smin = Math.max(phimain, 20);
  const avail = b - 2 * cnom - 2 * philink - nmain * phimain;
  const clear = nmain > 1 ? avail / (nmain - 1) : avail;
  const pass = clear >= smin;

  const values = { clear, smin, pass };
  const records = [
    rec('sclear', 'Clear spacing between bars (single layer), s_clear', 's_clear', clear, 'mm', { ref: 'EC2 Cl. 8.2', style: 'output', numfmt: '0' }),
  ];
  const checks = [
    check(pass, pass
      ? `PASS - clear bar spacing (${clear.toFixed(0)} mm) >= minimum (${smin.toFixed(0)} mm)`
      : `FAIL - clear bar spacing (${clear.toFixed(0)} mm) < minimum (${smin.toFixed(0)} mm); reduce bar size/number, use two layers, or increase b`),
  ];
  return { values, records, checks };
}

// ---------------------------------------------------------------------------
// Column longitudinal reinforcement limits, EC2 Cl. 9.5.2.
// Inputs: NEd (kN), fyd (N/mm2), Ac (mm2), As (mm2 provided).
// ---------------------------------------------------------------------------
export function columnReinfCheck(inp) {
  const { NEd, fyd, Ac, As } = inp;
  const Asmin = Math.max((0.10 * (NEd * 1000)) / fyd, 0.002 * Ac);
  const Asmax = 0.04 * Ac;
  const pass = As >= Asmin && As <= Asmax;

  const values = { Asmin, Asmax, pass };
  const records = [
    rec('AsminCol', 'Min longitudinal reinf, As,min = max(0.10.NEd/fyd, 0.002.Ac)', 'A_s,min', Asmin, 'mm2', { ref: 'EC2 Cl. 9.5.2', numfmt: '0' }),
    rec('AsmaxCol', 'Max longitudinal reinf, As,max = 0.04.Ac (outside laps)', 'A_s,max', Asmax, 'mm2', { ref: 'EC2 Cl. 9.5.2', numfmt: '0' }),
  ];
  const checks = [
    check(pass, pass
      ? `PASS - As,prov (${As.toFixed(0)} mm2) within As,min..As,max (${Asmin.toFixed(0)}..${Asmax.toFixed(0)} mm2)`
      : `FAIL - As,prov (${As.toFixed(0)} mm2) outside As,min..As,max (${Asmin.toFixed(0)}..${Asmax.toFixed(0)} mm2)`),
  ];
  return { values, records, checks };
}

// ---------------------------------------------------------------------------
// Min tension reinforcement, EC2 Cl. 9.2.1.1.
// ---------------------------------------------------------------------------
export function minFlexReinf(inp) {
  const { b, d, fck, fyk = 500 } = inp;
  const fctm = concreteProps(fck).fctm;
  const Asmin1 = 0.26 * (fctm / fyk) * b * d;
  const Asmin2 = 0.0013 * b * d;
  const Asmin = Math.max(Asmin1, Asmin2);
  return {
    values: { Asmin1, Asmin2, Asmin },
    records: [
      rec('Asmin1', 'As,min,1 = 0.26.(fctm/fyk).b.d', 'A_s,min,1', Asmin1, 'mm2', { ref: 'EC2 Cl. 9.2.1.1', numfmt: '0' }),
      rec('Asmin2', 'As,min,2 = 0.0013.b.d', 'A_s,min,2', Asmin2, 'mm2', { ref: 'EC2 Cl. 9.2.1.1', numfmt: '0' }),
      rec('Asmin', 'As,min = MAX(As,min,1, As,min,2)', 'A_s,min', Asmin, 'mm2', { numfmt: '0' }),
    ],
    checks: [],
  };
}

// ---------------------------------------------------------------------------
// Shear design (vertical links, cot(theta)=2.5), EC2 Cl. 6.2.2 / 6.2.3 / 9.2.2.
// Inputs: b, d, fck, fyk, VEd (kN), Asreq (mm2 - longitudinal), philink, slink, nlegs.
// ---------------------------------------------------------------------------
export function beamShear(inp) {
  const { b, d, fck, fyk = 500, VEd, Asreq, philink, slink, nlegs, gammaC = GAMMA_C, gammaS = GAMMA_S, alphaCC = 0.85 } = inp;
  const cp = concreteProps(fck, { gammaC, alphaCC });
  const fywd = fyk / gammaS;

  const CRdc = 0.18 / gammaC;
  const k = Math.min(1 + Math.sqrt(200 / d), 2);
  const rhol = Math.min(Asreq / (b * d), 0.02);
  const vmin = 0.035 * k ** 1.5 * Math.sqrt(fck);
  const VRdc = (Math.max(CRdc * k * (100 * rhol * fck) ** (1 / 3), vmin) * b * d) / 1000;

  const Asw = nlegs * barArea(philink);
  const zv = 0.9 * d;
  const cot = 2.5;
  const VRds = ((Asw / slink) * zv * fywd * cot) / 1000;
  const v1 = 0.6 * (1 - fck / 250);
  const tan = 1 / cot;
  const VRdmax = (b * zv * v1 * cp.fcd) / (cot + tan) / 1000;
  const rhowmin = (0.08 * Math.sqrt(fck)) / fyk;
  const rhow = Asw / (slink * b);
  const slmax = 0.75 * d;

  const linksRequired = VEd > VRdc;
  const values = { CRdc, k, rhol, vmin, VRdc, Asw, fywd, zv, VRds, v1, VRdmax, rhowmin, rhow, slmax, linksRequired };
  const records = [
    rec('VRdc', 'Shear resistance w/o links, VRd,c', 'V_Rd,c', VRdc, 'kN', { ref: 'EC2 Cl. 6.2.2', numfmt: '0.0' }),
    rec('Asw', 'Link area, Asw = nlegs.pi.philink^2/4', 'A_sw', Asw, 'mm2', { numfmt: '0.0' }),
    rec('VRds', 'Shear resistance of links, VRd,s = (Asw/s).z.fywd.cot(theta)', 'V_Rd,s', VRds, 'kN', { ref: 'EC2 Cl. 6.2.3', numfmt: '0.0' }),
    rec('VRdmax', 'Max shear (strut crushing), VRd,max', 'V_Rd,max', VRdmax, 'kN', { ref: 'EC2 Cl. 6.2.3', numfmt: '0.0' }),
    rec('rhowmin', 'Min shear reinf ratio, rho_w,min = 0.08.sqrt(fck)/fyk', 'rho_w,min', rhowmin, '-', { ref: 'EC2 Cl. 9.2.2', numfmt: '0.0000' }),
    rec('rhow', 'Provided shear reinf ratio, rho_w = Asw/(s.b)', 'rho_w', rhow, '-', { numfmt: '0.0000' }),
    rec('slmax', 'Max longitudinal link spacing, sl,max = 0.75.d', 's_l,max', slmax, 'mm', { ref: 'EC2 Cl. 9.2.2(6)', numfmt: '0' }),
  ];
  const checks = [
    check(true, linksRequired
      ? 'Shear reinforcement IS required (VEd > VRd,c) - links designed below'
      : 'Shear reinforcement NOT required (VEd <= VRd,c); provide minimum links'),
    check(VEd <= VRds, VEd <= VRds
      ? `PASS - Links: VEd (${VEd.toFixed(1)}) <= VRd,s (${VRds.toFixed(1)} kN); util = ${(VEd / VRds).toFixed(2)}`
      : 'FAIL - VEd > VRd,s: increase link area or reduce spacing'),
    check(VEd <= VRdmax, VEd <= VRdmax
      ? `PASS - Strut: VEd (${VEd.toFixed(1)}) <= VRd,max (${VRdmax.toFixed(1)} kN)`
      : 'FAIL - VEd > VRd,max: section too small for applied shear'),
    check(rhow >= rhowmin, rhow >= rhowmin
      ? 'PASS - Minimum shear reinforcement satisfied (rho_w >= rho_w,min)'
      : 'FAIL - rho_w < rho_w,min: reduce link spacing or increase diameter'),
    check(slink <= slmax, slink <= slmax
      ? `PASS - Link spacing (${slink.toFixed(0)} mm) <= sl,max = 0.75d (${slmax.toFixed(0)} mm)`
      : `FAIL - Link spacing (${slink.toFixed(0)} mm) > sl,max = 0.75d (${slmax.toFixed(0)} mm); reduce spacing`),
  ];
  return { values, records, checks };
}

// ---------------------------------------------------------------------------
// Column slenderness check, EC2 Cl. 5.8.3.
// Inputs: b, h, Lcol (mm), fck, fyk, As (mm2 total), NEd (kN).
// Optional: kEff (effective length factor, default 0.75), Es, rm, Afac.
// ---------------------------------------------------------------------------
export function columnSlenderness(inp) {
  const { b, h, Lcol, fck, fyk = 500, As, NEd, kEff = 0.75, gammaC = GAMMA_C, gammaS = GAMMA_S, alphaCC = 1.0, rm = 1.0, Afac = 0.7 } = inp;
  const cp = concreteProps(fck, { gammaC, alphaCC });
  const fyd = fyk / gammaS;
  const Ac = b * h;

  const l0 = kEff * Lcol;
  const i = h / Math.sqrt(12);
  const lambda = l0 / i;
  const n = (NEd * 1000) / (Ac * cp.fcd);
  const omega = (As * fyd) / (Ac * cp.fcd);
  const Bfac = Math.sqrt(1 + 2 * omega);
  const Cfac = 1.7 - rm;
  const lambdalim = (20 * Afac * Bfac * Cfac) / Math.sqrt(n);
  const slender = lambda > lambdalim;

  const values = { Ac, fcd: cp.fcd, fyd, l0, i, lambda, n, omega, Bfac, Cfac, lambdalim, slender };
  const records = [
    rec('l0', 'Effective length, l0 = kEff.Lcol', 'l_0', l0, 'mm', { ref: 'EC2 Cl. 5.8.3.2', style: 'input_o', numfmt: '0' }),
    rec('lambda', 'Slenderness ratio, lambda = l0/i (i = h/sqrt(12))', 'lambda', lambda, '-', { ref: 'EC2 Exp 5.14', numfmt: '0.0' }),
    rec('n', 'Relative axial force, n = NEd/(Ac.fcd)', 'n', n, '-', { numfmt: '0.000' }),
    rec('omega', 'Mechanical reinf ratio, omega = As.fyd/(Ac.fcd)', 'omega', omega, '-', { numfmt: '0.000' }),
    rec('lambdalim', 'Limiting slenderness, lambda_lim = 20.A.B.C/sqrt(n)', 'lambda_lim', lambdalim, '-', { ref: 'EC2 Exp 5.13N', numfmt: '0.0' }),
  ];
  const checks = [
    check(true, slender
      ? `Slender: lambda (${lambda.toFixed(1)}) > lambda_lim (${lambdalim.toFixed(1)}) - 2nd order moment M2 required`
      : `Not slender: lambda (${lambda.toFixed(1)}) <= lambda_lim (${lambdalim.toFixed(1)}) - 2nd order effects may be neglected`),
  ];
  return { values, records, checks };
}

// ---------------------------------------------------------------------------
// Column design moment (min eccentricity + 2nd order curvature), EC2 Cl. 6.1(4)/5.8.8.
// Inputs: h, d (mm), NEd (kN), and the slenderness output (lambda, l0, n, omega, fyd, slender).
// Optional: fck, Es, phief, c, nbal.
// ---------------------------------------------------------------------------
export function columnMoment(inp, slen) {
  const { h, d, NEd, fck, Es = 200000, phief = 2.0, c = 10, nbal = 0.4 } = inp;
  const { lambda, l0, n, omega, fyd, slender } = slen;

  const e0 = Math.max(20, h / 30);
  const M0Ed = (NEd * e0) / 1000;

  let Kr = 1, beta = 0, Kphi = 1, curv = 0, e2 = 0, M2 = 0;
  if (slender) {
    const nu = 1 + omega;
    Kr = Math.min(1, (nu - n) / (nu - nbal));
    beta = 0.35 + fck / 200 - lambda / 150;
    Kphi = Math.max(1, 1 + beta * phief);
    curv = (Kr * Kphi * (fyd / Es)) / (0.45 * d);
    e2 = (curv * l0 * l0) / c;
    M2 = (NEd * e2) / 1000;
  }
  const MEd = M0Ed + M2;

  const values = { e0, M0Ed, Kr, beta, Kphi, curv, e2, M2, MEd };
  const records = [
    rec('e0', 'Min eccentricity, e0 = max(20, h/30)', 'e_0', e0, 'mm', { ref: 'EC2 Cl. 6.1(4)', numfmt: '0.0' }),
    rec('M0Ed', 'First order moment, M0Ed = NEd.e0', 'M0Ed', M0Ed, 'kNm', { numfmt: '0.00' }),
    rec('M2', 'Second order moment, M2 = NEd.e2 (0 if not slender)', 'M2', M2, 'kNm', { ref: 'EC2 Cl. 5.8.8', numfmt: '0.00' }),
    rec('MEd', 'Total design moment, MEd = M0Ed + M2', 'M_Ed', MEd, 'kNm', { numfmt: '0.00' }),
  ];
  return { values, records, checks: [] };
}

// ---------------------------------------------------------------------------
// Slab / wall strip (per metre width) - flexure + secondary reinf + max spacing.
// Inputs: t (thickness mm), d (mm), fck, fyk, MEd (kNm/m). Optional cover-derived d.
// ---------------------------------------------------------------------------
export function slabStrip(inp) {
  const b = 1000;
  const flex = beamFlexure({ ...inp, b });
  const minr = minFlexReinf({ ...inp, b });
  const t = inp.t ?? inp.h;
  const sMax = Math.min(3 * t, 400); // EC2 Cl. 9.3.1.1(3), principal reinforcement
  const Assec = 0.2 * Math.max(flex.values.Asreq, minr.values.Asmin); // secondary, Cl. 9.3.1.1(2)

  const records = [
    ...flex.records,
    ...minr.records,
    rec('sMax', 'Max bar spacing (principal), s_max = MIN(3.t, 400)', 's_max', sMax, 'mm', { ref: 'EC2 Cl. 9.3.1.1', numfmt: '0' }),
    rec('Assec', 'Secondary transverse reinf, As,sec = 0.20.As', 'A_s,sec', Assec, 'mm2/m', { ref: 'EC2 Cl. 9.3.1.1', numfmt: '0' }),
  ];
  return {
    values: { ...flex.values, ...minr.values, sMax, Assec },
    records,
    checks: flex.checks,
  };
}

// ---------------------------------------------------------------------------
// Anchorage & lap lengths, EC2 Cl. 8.4 - 8.7.  (Implemented in stage 4; see anchorage.js use.)
// fbd = 2.25.eta1.eta2.fctd;  lb,rqd = (phi/4)(sigma_sd/fbd)
// lbd  = alpha1.alpha2.alpha3.alpha4.alpha5.lb,rqd  >= lb,min
// l0   = alpha1.alpha2.alpha3.alpha5.alpha6.lb,rqd  >= l0,min
// ---------------------------------------------------------------------------
export function anchorage(inp) {
  const {
    phi, fck, fyk = 500, gammaC = GAMMA_C, gammaS = GAMMA_S,
    bond = 'good',           // 'good' or 'poor' bond conditions
    sigmaSd = null,          // design stress in bar at start of anchorage; default fyd
    alpha1 = 1.0,            // bar shape (1.0 straight; 0.7 bends w/ adequate cover - tension)
    alpha2 = 1.0,            // concrete cover effect
    alpha3 = 1.0,            // transverse reinforcement (not welded)
    alpha4 = 1.0,            // welded transverse bars
    alpha5 = 1.0,            // transverse pressure
    alpha6 = 1.5,            // lap: % of bars lapped (1.0-1.5); 1.5 for >50% lapped
  } = inp;

  const fctd = concreteProps(fck, { gammaC }).fctd;
  const fyd = fyk / gammaS;
  const sig = sigmaSd ?? fyd;

  const eta1 = bond === 'good' ? 1.0 : 0.7;
  const eta2 = phi <= 32 ? 1.0 : (132 - phi) / 100; // (132-phi)/100 for phi>32
  const fbd = 2.25 * eta1 * eta2 * fctd;

  const lbrqd = (phi / 4) * (sig / fbd);

  // Anchorage: product of alpha1..alpha5, with alpha2.alpha3.alpha5 >= 0.7 (Cl. 8.4.4).
  let prodAnch = alpha1 * alpha2 * alpha3 * alpha4 * alpha5;
  const a235 = Math.max(alpha2 * alpha3 * alpha5, 0.7);
  prodAnch = alpha1 * a235 * alpha4;
  const lbmin = Math.max(0.3 * lbrqd, 10 * phi, 100); // tension, Cl. 8.4.4(1)
  const lbd = Math.max(prodAnch * lbrqd, lbmin);

  // Lap: alpha1.alpha2.alpha3.alpha5.alpha6, with l0,min limit (Cl. 8.7.3).
  const l0min = Math.max(0.3 * alpha6 * lbrqd, 15 * phi, 200);
  const l0 = Math.max(alpha1 * a235 * alpha6 * lbrqd, l0min);

  const values = { fbd, fctd, eta1, eta2, lbrqd, lbd, lbmin, l0, l0min, sigmaSd: sig };
  const records = [
    rec('fbd', 'Ultimate bond stress, fbd = 2.25.eta1.eta2.fctd', 'f_bd', fbd, 'N/mm2', { ref: 'EC2 Cl. 8.4.2', numfmt: '0.00' }),
    rec('lbrqd', 'Basic anchorage, lb,rqd = (phi/4)(sigma_sd/fbd)', 'l_b,rqd', lbrqd, 'mm', { ref: 'EC2 Cl. 8.4.3', numfmt: '0' }),
    rec('lbd', 'Design anchorage length, lbd >= lb,min', 'l_bd', lbd, 'mm', { ref: 'EC2 Cl. 8.4.4', numfmt: '0' }),
    rec('l0', 'Design lap length, l0 >= l0,min', 'l_0', l0, 'mm', { ref: 'EC2 Cl. 8.7.3', numfmt: '0' }),
  ];
  return { values, records, checks: [] };
}

// ---------------------------------------------------------------------------
// Moment capacity of a singly reinforced rectangular section from the tension
// steel actually provided (rectangular stress block, lambda = 0.8, steel at
// yield). Inputs: b, d (mm), fck, fyk, Asprov (mm2). Optional MEd (kNm) to
// generate the MEd <= MRd check.
// ---------------------------------------------------------------------------
export function beamMomentCapacity(inp) {
  const { b, d, fck, fyk = 500, Asprov, MEd = null, gammaC = GAMMA_C, gammaS = GAMMA_S, alphaCC = 0.85 } = inp;
  const cp = concreteProps(fck, { gammaC, alphaCC });
  const sp = steelProps({ fyk, gammaS });

  const Fs = Asprov * sp.fyd;              // steel force at yield, N
  const x = Fs / (0.8 * b * cp.fcd);       // neutral axis from equilibrium
  const z = Math.min(d - 0.4 * x, 0.95 * d);
  const MRd = (Fs * z) / 1e6;

  const values = { Fs, x, z, MRd };
  const records = [
    rec('xprov', 'Neutral axis with As,prov, x = As,prov.fyd/(0.8.b.fcd)', 'x', x, 'mm', { numfmt: '0.0' }),
    rec('zprov', 'Lever arm with As,prov, z = MIN(d-0.4x, 0.95d)', 'z', z, 'mm', { numfmt: '0.0' }),
    rec('MRd', 'Moment capacity, MRd = As,prov.fyd.z', 'M_Rd', MRd, 'kNm', { ref: 'EC2 Cl. 6.1', style: 'output', numfmt: '0.0' }),
  ];
  const checks = [];
  if (MEd != null) {
    checks.push(check(MEd <= MRd, MEd <= MRd
      ? `PASS - Moment capacity: MEd (${MEd.toFixed(1)} kNm) <= MRd (${MRd.toFixed(1)} kNm); util = ${(MEd / MRd).toFixed(2)}`
      : `FAIL - MEd (${MEd.toFixed(1)} kNm) > MRd (${MRd.toFixed(1)} kNm); increase section or reinforcement`));
  }
  return { values, records, checks };
}

// ---------------------------------------------------------------------------
// Deflection control by span-to-depth ratio, EC2 Cl. 7.4.2 (Exp 7.16a/b), with
// the service-stress modification factor 310/sigma_s taken as As,prov/As,req
// <= 1.5 (UK NA to Cl. 7.4.2(2)).
// Inputs: leff (m), b, d (mm), fck, Asreq, Asprov (mm2). Optional:
//   K       structural system factor (Table 7.4N; 1.0 simply supported)
//   F1      flanged-section factor (1.0 rectangular)
//   brittle beam supports brittle partitions -> F2 = 7/leff for leff > 7 m
//   rho2    compression reinforcement ratio rho' (0 if singly reinforced)
// ---------------------------------------------------------------------------
export function spanDepthCheck(inp) {
  const { leff, b, d, fck, Asreq, Asprov, K = 1.0, F1 = 1.0, brittle = false, rho2 = 0 } = inp;
  const rho = Math.max(Asreq, 1) / (b * d);
  const rho0 = Math.sqrt(fck) / 1000;
  const rt = Math.sqrt(fck);
  const lightlyReinforced = rho <= rho0;
  const basic = lightlyReinforced
    ? K * (11 + (1.5 * rt * rho0) / rho + 3.2 * rt * Math.pow(rho0 / rho - 1, 1.5)) // Exp 7.16a
    : K * (11 + (1.5 * rt * rho0) / (rho - rho2) + (rt / 12) * Math.sqrt(rho2 / rho0)); // Exp 7.16b
  const F2 = brittle && leff > 7 ? 7 / leff : 1.0;
  const F3 = Math.min(Asprov / Math.max(Asreq, 1), 1.5);
  const ldAllow = basic * F1 * F2 * F3;
  const ldActual = (leff * 1000) / d;
  const pass = ldActual <= ldAllow;

  const values = { rho, rho0, lightlyReinforced, basic, F1, F2, F3, ldAllow, ldActual, pass };
  const records = [
    rec('rho', 'Required tension reinforcement ratio, rho = As,req/(b.d)', 'rho', rho, '-', { ref: 'EC2 Cl. 7.4.2', numfmt: '0.0000' }),
    rec('rho0', 'Reference reinforcement ratio, rho_0 = sqrt(fck).1e-3', 'rho_0', rho0, '-', { numfmt: '0.0000' }),
    rec('ldBasic', `Basic span/depth ratio, Exp 7.16${lightlyReinforced ? 'a' : 'b'} (K = ${K})`, 'l/d_basic', basic, '-', { ref: 'EC2 Exp 7.16', numfmt: '0.0' }),
    rec('F3', 'Modification factor, F3 = MIN(As,prov/As,req, 1.5)', 'F3', F3, '-', { ref: 'UK NA Cl. 7.4.2(2)', numfmt: '0.00' }),
    rec('ldAllow', 'Allowable span/depth, (l/d)allow = basic.F1.F2.F3', '(l/d)_allow', ldAllow, '-', { numfmt: '0.0' }),
    rec('ldActual', 'Actual span/depth, (l/d)actual = leff/d', '(l/d)_actual', ldActual, '-', { numfmt: '0.0' }),
  ];
  const checks = [
    check(pass, pass
      ? `PASS - Deflection: actual span/depth (${ldActual.toFixed(1)}) <= allowable (${ldAllow.toFixed(1)}); util = ${(ldActual / ldAllow).toFixed(2)}`
      : `FAIL - Deflection: actual span/depth (${ldActual.toFixed(1)}) > allowable (${ldAllow.toFixed(1)}); increase d or As,prov, or calculate deflection directly`),
  ];
  return { values, records, checks };
}

// ---------------------------------------------------------------------------
// Crack control without direct calculation, EC2 Cl. 7.3.3 / Table 7.3N
// (wk = 0.3 mm, max bar spacing route). Service steel stress estimated as
// sigma_s = fyd.(As,req/As,prov).(Mqp/MEd), i.e. yield stress scaled by the
// reinforcement margin and the quasi-permanent/ULS moment ratio.
// Inputs: Asreq, Asprov (mm2), Mqp, MEd (kNm), sbar (actual bar c/c spacing,
// mm; null when a single bar). Optional fyk, gammaS.
// ---------------------------------------------------------------------------
export function crackControlSpacing(inp) {
  const { fyk = 500, gammaS = GAMMA_S, Asreq, Asprov, Mqp, MEd, sbar = null } = inp;
  const fyd = fyk / gammaS;
  const sigmas = MEd > 0 ? fyd * (Asreq / Math.max(Asprov, 1)) * (Mqp / MEd) : 0;

  // Table 7.3N, wk = 0.3 mm: [sigma_s (N/mm2), max bar spacing (mm)].
  const T = [[160, 300], [200, 250], [240, 200], [280, 150], [320, 100], [360, 50]];
  let smax = T[T.length - 1][1];
  if (sigmas <= T[0][0]) smax = T[0][1];
  else if (sigmas < T[T.length - 1][0]) {
    for (let i = 1; i < T.length; i++) {
      if (sigmas <= T[i][0]) {
        const [s0, m0] = T[i - 1];
        const [s1, m1] = T[i];
        smax = m0 + ((sigmas - s0) / (s1 - s0)) * (m1 - m0);
        break;
      }
    }
  }
  const pass = sbar == null ? true : sbar <= smax;

  const values = { sigmas, smax, pass };
  const records = [
    rec('sigmas', 'Service steel stress, sigma_s = fyd.(As,req/As,prov).(Mqp/MEd)', 'sigma_s', sigmas, 'N/mm2', { ref: 'EC2 Cl. 7.3.3', numfmt: '0.0' }),
    rec('smaxCrack', 'Max bar spacing for wk = 0.3 mm (Table 7.3N)', 's_max', smax, 'mm', { ref: 'EC2 Table 7.3N', numfmt: '0' }),
  ];
  const checks = [
    check(pass, sbar == null
      ? `Crack control: single bar in layer - spacing limit (${smax.toFixed(0)} mm at sigma_s = ${sigmas.toFixed(0)} N/mm2) not applicable`
      : pass
        ? `PASS - Crack control: bar spacing (${sbar.toFixed(0)} mm) <= max spacing (${smax.toFixed(0)} mm) for sigma_s = ${sigmas.toFixed(0)} N/mm2`
        : `FAIL - Crack control: bar spacing (${sbar.toFixed(0)} mm) > max spacing (${smax.toFixed(0)} mm) for sigma_s = ${sigmas.toFixed(0)} N/mm2; add bars or reduce stress`),
  ];
  return { values, records, checks };
}
