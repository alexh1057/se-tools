#!/usr/bin/env node
// Node test harness for the calc core. Validates EC2 functions against
// hand-calculated expected values using the same default inputs as the Python
// examples in examples/rc_beam and examples/rc_column. Run: node pwa/test/run.mjs

import { beamFlexure, beamShear, minFlexReinf, columnSlenderness, columnMoment, anchorage, reinforcementCheck, barSpacingCheck, columnReinfCheck } from '../core/lib/ec2.js';
import { convert } from '../core/lib/units.js';
import { barArea, areaPerMetre, areaProvided, minLinkDiameter } from '../core/lib/rebar.js';
import { simplySupportedBeam } from '../core/lib/analysis.js';

let pass = 0, fail = 0;
function approx(name, got, want, tol = 0.5) {
  const ok = Math.abs(got - want) <= tol;
  if (ok) { pass++; }
  else { fail++; console.error(`  FAIL ${name}: got ${got}, want ${want} (tol ${tol})`); }
}
function eq(name, got, want) {
  const ok = got === want;
  if (ok) { pass++; } else { fail++; console.error(`  FAIL ${name}: got ${got}, want ${want}`); }
}

// ---- Units ----
approx('convert kN->N', convert(1, 'kN', 'N'), 1000, 0);
approx('convert m->mm', convert(1, 'm', 'mm'), 1000, 0);
approx('convert kNm->Nmm', convert(1, 'kNm', 'Nmm'), 1e6, 0);
approx('convert MPa->psi', convert(1, 'MPa', 'psi'), 145.04, 0.1);

// ---- Rebar ----
approx('barArea(20)', barArea(20), 314.159, 0.01);
approx('areaPerMetre(12,200)', areaPerMetre(12, 200), 565.49, 0.1);
approx('minLinkDiameter(20)', minLinkDiameter(20), 6, 0);
approx('minLinkDiameter(40)', minLinkDiameter(40), 10, 0);

// ---- Beam flexure (examples/rc_beam defaults: b=300,d=450,fck=32,MEd=150) ----
const bf = beamFlexure({ b: 300, d: 450, fck: 32, fyk: 500, MEd: 150 });
approx('beam K', bf.values.K, 0.0772, 0.001);
approx('beam z', bf.values.z, 416.96, 0.5);
approx('beam x', bf.values.x, 82.6, 0.5);
approx('beam Asreq', bf.values.Asreq, 827.4, 2);
eq('beam bending pass', bf.checks[0].pass, true);

// ---- Beam shear (philink=10,slink=200,nlegs=2,VEd=120) ----
const bs = beamShear({ b: 300, d: 450, fck: 32, fyk: 500, VEd: 120, Asreq: bf.values.Asreq, philink: 10, slink: 200, nlegs: 2 });
approx('shear VRdc', bs.values.VRdc, 72.9, 1);
approx('shear VRds', bs.values.VRds, 345.8, 2);
approx('shear VRdmax', bs.values.VRdmax, 397.6, 3);
approx('shear rhowmin', bs.values.rhowmin, 0.000905, 0.0001);

// ---- Min flexural reinforcement ----
const mr = minFlexReinf({ b: 300, d: 450, fck: 32, fyk: 500 });
const fctm32 = 0.3 * 32 ** (2 / 3);
approx('Asmin', mr.values.Asmin, Math.max(0.26 * (fctm32 / 500) * 300 * 450, 0.0013 * 300 * 450), 2);

// ---- Column slenderness (examples/rc_column defaults) ----
const cs = columnSlenderness({ b: 300, h: 300, Lcol: 3000, fck: 30, fyk: 500, As: 1256.6, NEd: 500, alphaCC: 1.0 });
approx('col lambda', cs.values.lambda, 25.98, 0.1);
approx('col n', cs.values.n, 0.2778, 0.005);
approx('col omega', cs.values.omega, 0.3035, 0.005);
approx('col lambdalim', cs.values.lambdalim, 23.58, 0.3);
eq('col slender', cs.values.slender, true);

// ---- Column moment ----
const cm = columnMoment({ h: 300, d: 252, NEd: 500, fck: 30 }, cs.values);
approx('col e0', cm.values.e0, 20, 0);
approx('col M0Ed', cm.values.M0Ed, 10, 0.1);
approx('col M2', cm.values.M2, 8.03, 0.5);
approx('col MEd', cm.values.MEd, 18.03, 0.6);

// ---- Reinforcement provided vs required (beam example, phimain=20 nmain=3) ----
const Asprov = areaProvided(20, 3);
approx('beam Asprov', Asprov, 942.5, 0.5);
const rc = reinforcementCheck({ Asreq: bf.values.Asreq, Asmin: mr.values.Asmin, Asprov });
eq('beam reinf check pass', rc.checks[0].pass, true);
approx('beam reinf util', rc.values.util, bf.values.Asreq / Asprov, 0.001);

// ---- Bar spacing check (b=300, cnom=30, philink=10, phimain=20, nmain=3) ----
const sc = barSpacingCheck({ b: 300, cnom: 30, philink: 10, phimain: 20, nmain: 3 });
approx('beam bar clear spacing', sc.values.clear, 80, 0.1);
eq('beam bar spacing pass', sc.checks[0].pass, true);

// ---- Column reinforcement limits (NEd=500, fyd=434.78, Ac=90000, As=1256.6) ----
const crc = columnReinfCheck({ NEd: 500, fyd: cs.values.fyd, Ac: cs.values.Ac, As: 1256.6 });
approx('col AsminCol', crc.values.Asmin, 180, 1);
approx('col AsmaxCol', crc.values.Asmax, 3600, 1);
eq('col reinf check pass', crc.checks[0].pass, true);

// ---- Anchorage (phi=20, fck=30, good bond) ----
const an = anchorage({ phi: 20, fck: 30, fyk: 500, bond: 'good' });
approx('anch fbd', an.values.fbd, 3.04, 0.05);
approx('anch lbrqd', an.values.lbrqd, 714.8, 3);
approx('anch lbd', an.values.lbd, 714.8, 3);
approx('anch l0', an.values.l0, 1072.2, 5);

// ---- Analysis: simply supported beam ----
// EI consistent units for closed-form checks: E=210 GPa=210000 N/mm2, I=1e8 mm4.
const E = 210, I = 1e8, EI = E * 1000 * I; // N.mm2

// UDL: L=6 m, w=10 kN/m. Vmax=wL/2=30, Mmax=wL^2/8=45, delta=5wL^4/(384EI).
const udl = simplySupportedBeam({ L: 6, loadType: 'udl', w: 10, E, I });
approx('udl Vmax', udl.values.Vmax, 30, 0.01);
approx('udl Mmax', udl.values.Mmax, 45, 0.05);
approx('udl xMmax', udl.values.xMmax, 3, 0.05);
{
  const w = 10, L = 6000; // 10 kN/m = 10 N/mm; mm
  const dExact = (5 * w * L ** 4) / (384 * EI);
  approx('udl deflection (numeric vs 5wL^4/384EI)', Math.abs(udl.values.deflMax), dExact, 0.05);
}

// Central point: L=6, P=50. Vmax=P/2=25, Mmax=PL/4=75, delta=PL^3/(48EI).
const cen = simplySupportedBeam({ L: 6, loadType: 'central', P: 50, E, I });
approx('central Vmax', cen.values.Vmax, 25, 0.01);
approx('central Mmax', cen.values.Mmax, 75, 0.05);
{
  const P = 50 * 1000, L = 6000;
  const dExact = (P * L ** 3) / (48 * EI);
  approx('central deflection (numeric vs PL^3/48EI)', Math.abs(cen.values.deflMax), dExact, 0.1);
}

// Offset point: L=6, P=50, a=2 (b=4). R1=Pb/L=33.33, R2=Pa/L=16.67, Mmax=Pab/L=66.67.
const off = simplySupportedBeam({ L: 6, loadType: 'offset', P: 50, a: 2, E, I });
approx('offset R1', off.values.R1, (50 * 4) / 6, 0.01);
approx('offset R2', off.values.R2, (50 * 2) / 6, 0.01);
approx('offset Mmax', off.values.Mmax, (50 * 2 * 4) / 6, 0.1);
approx('offset xMmax', off.values.xMmax, 2, 0.05);
{
  // Deflection under the load = P a^2 b^2 / (3 EI L); compare numeric defl at x=a.
  const P = 50 * 1000, a = 2000, b = 4000, L = 6000;
  const dAtLoad = (P * a ** 2 * b ** 2) / (3 * EI * L);
  const ia = off.samples.x.findIndex((x) => Math.abs(x - 2) < 1e-6);
  eq('offset has sample at x=a', ia >= 0, true);
  approx('offset deflection under load (numeric vs Pa^2b^2/3EIL)', Math.abs(off.samples.defl[ia]), dAtLoad, 0.05);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
