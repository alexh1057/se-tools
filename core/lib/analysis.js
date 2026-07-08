// Elastic analysis of a simply supported, prismatic beam.
// Closed-form shear/moment/reactions per load type, with the deflection obtained
// by numerically double-integrating M/(EI) under the support boundary conditions
// (delta = 0 at both ends). The numerical method works for any load type and is
// validated in the tests against the textbook closed forms.

import { rec, check } from './result.js';

const N = 101; // base sample points along the span

// Cumulative trapezoidal integral of y w.r.t. x (variable spacing allowed).
// Returns an array the same length as y, starting at 0.
function cumtrapz(y, x) {
  const out = [0];
  for (let i = 1; i < y.length; i++) out.push(out[i - 1] + ((y[i] + y[i - 1]) / 2) * (x[i] - x[i - 1]));
  return out;
}

// Build the x-station array (m): N uniform points plus any critical abscissae
// (point-load position, midspan) so peaks land exactly on a sample.
function stations(L, critical = []) {
  const set = new Set();
  for (let i = 0; i < N; i++) set.add((L * i) / (N - 1));
  for (const c of critical) if (c > 0 && c < L) set.add(c);
  return Array.from(set).sort((p, q) => p - q);
}

// Sample shear V(x) [kN] and moment M(x) [kNm] for the given load.
// inp: { L (m), loadType, w (kN/m), P (kN), a (m) }.
function sampleVM(inp) {
  const { L, loadType } = inp;
  let R1, R2, xs, vAt, mAt;

  if (loadType === 'udl') {
    const w = inp.w;
    R1 = R2 = (w * L) / 2;
    xs = stations(L);
    vAt = (x) => R1 - w * x;
    mAt = (x) => R1 * x - (w * x * x) / 2;
  } else if (loadType === 'central') {
    const P = inp.P, a = L / 2;
    R1 = R2 = P / 2;
    xs = stations(L, [a]);
    vAt = (x) => (x < a ? R1 : -R2);
    mAt = (x) => (x <= a ? R1 * x : R2 * (L - x));
  } else if (loadType === 'offset') {
    const P = inp.P, a = inp.a, b = L - a;
    R1 = (P * b) / L;
    R2 = (P * a) / L;
    xs = stations(L, [a]);
    vAt = (x) => (x < a ? R1 : -R2);
    mAt = (x) => (x <= a ? R1 * x : R2 * (L - x));
  } else {
    throw new Error(`Unknown load type: ${loadType}`);
  }
  return { xs, V: xs.map(vAt), M: xs.map(mAt), R1, R2 };
}

// Deflection curve [mm] by double integration of M/(EI) with delta(0)=delta(L)=0.
// E in N/mm2, I in mm4. M [kNm] -> N.mm via x1e6; x converted m -> mm.
function deflection(xs, M, E, I) {
  const EI = E * I; // N.mm2
  const xmm = xs.map((x) => x * 1000);
  const m = M.map((mm) => (mm * 1e6) / EI); // curvature M/EI [1/mm]
  const thetaTilde = cumtrapz(m, xmm); // slope with theta(0)=0
  const dTilde = cumtrapz(thetaTilde, xmm); // deflection with delta(0)=0
  const Lmm = xmm[xmm.length - 1];
  // Enforce delta(L)=0: add linear term C1.x where C1 = -dTilde(L)/L.
  const C1 = -dTilde[dTilde.length - 1] / Lmm;
  return dTilde.map((d, i) => d + C1 * xmm[i]);
}

// Index and value of the entry with the largest magnitude.
function peak(arr) {
  let idx = 0;
  for (let i = 1; i < arr.length; i++) if (Math.abs(arr[i]) > Math.abs(arr[idx])) idx = i;
  return { idx, value: arr[idx] };
}

// ---------------------------------------------------------------------------
// Simply supported beam under a combined load set: a full-span UDL w (kN/m)
// plus any number of point loads [{ P (kN), a (m) }], by superposition.
// Used for factored load combinations (ULS / SLS) in the beam design app.
// Deflection is not computed here - the design apps check deflection via the
// EC2 span/depth method, which accounts for cracked-section behaviour.
export function ssBeamCombined(inp) {
  const { L, w = 0, points = [] } = inp;
  if (!(L > 0)) throw new Error('Span L must be greater than 0');
  for (const p of points) {
    if (!(p.a > 0 && p.a < L)) throw new Error(`Point load position a = ${p.a} m must lie within the span (0 < a < ${L} m)`);
  }
  const xs = stations(L, points.map((p) => p.a));
  const R1 = (w * L) / 2 + points.reduce((s, p) => s + (p.P * (L - p.a)) / L, 0);
  const R2 = (w * L) / 2 + points.reduce((s, p) => s + (p.P * p.a) / L, 0);
  const vAt = (x) => R1 - w * x - points.reduce((s, p) => s + (x > p.a ? p.P : 0), 0);
  const mAt = (x) => R1 * x - (w * x * x) / 2 - points.reduce((s, p) => s + (x > p.a ? p.P * (x - p.a) : 0), 0);
  const V = xs.map(vAt);
  const M = xs.map(mAt);
  const vPeak = peak(V);
  const mPeak = peak(M);

  const values = { R1, R2, Vmax: Math.abs(vPeak.value), Mmax: mPeak.value, xMmax: xs[mPeak.idx] };
  const records = [
    rec('R1', 'Left support reaction', 'R_A', R1, 'kN', { numfmt: '0.00' }),
    rec('R2', 'Right support reaction', 'R_B', R2, 'kN', { numfmt: '0.00' }),
    rec('Vmax', 'Maximum shear force (magnitude)', 'V_max', Math.abs(vPeak.value), 'kN', { numfmt: '0.00' }),
    rec('Mmax', 'Maximum bending moment', 'M_max', mPeak.value, 'kNm', { numfmt: '0.00' }),
    rec('xMmax', 'Location of M_max from left support', 'x_Mmax', xs[mPeak.idx], 'm', { numfmt: '0.000' }),
  ];
  return { values, records, checks: [], samples: { x: xs, V, M } };
}

// Main entry point. inp: { L, loadType, w, P, a, E (GPa), I (mm4) }.
export function simplySupportedBeam(inp) {
  const { L, loadType, E, I } = inp;
  const { xs, V, M, R1, R2 } = sampleVM(inp);
  const Empa = E * 1000; // GPa -> N/mm2
  const defl = deflection(xs, M, Empa, I);

  const vPeak = peak(V);
  const mPeak = peak(M);
  const dPeak = peak(defl);
  const samples = { x: xs, V, M, defl };

  const loadLabel = { udl: 'UDL (full span)', central: 'central point load', offset: 'offset point load' }[loadType];

  const values = {
    R1, R2, Vmax: vPeak.value, Mmax: mPeak.value, xMmax: xs[mPeak.idx],
    deflMax: dPeak.value, xDeflMax: xs[dPeak.idx],
  };
  const records = [
    rec('R1', 'Left support reaction', 'R_A', R1, 'kN', { numfmt: '0.00' }),
    rec('R2', 'Right support reaction', 'R_B', R2, 'kN', { numfmt: '0.00' }),
    rec('Vmax', 'Maximum shear force (magnitude)', 'V_max', Math.abs(vPeak.value), 'kN', { numfmt: '0.00' }),
    rec('Mmax', 'Maximum bending moment', 'M_max', mPeak.value, 'kNm', { numfmt: '0.00' }),
    rec('xMmax', 'Location of M_max from left support', 'x_Mmax', xs[mPeak.idx], 'm', { numfmt: '0.000' }),
    rec('deflMax', 'Maximum deflection (magnitude)', 'delta_max', Math.abs(dPeak.value), 'mm', { numfmt: '0.000' }),
    rec('xDeflMax', 'Location of max deflection from left support', 'x_delta', xs[dPeak.idx], 'm', { numfmt: '0.000' }),
  ];
  const checks = [
    check(true, `Simply supported span ${L} m, ${loadLabel}. Reactions R_A = ${R1.toFixed(2)} kN, R_B = ${R2.toFixed(2)} kN.`),
  ];
  return { values, records, checks, samples };
}
