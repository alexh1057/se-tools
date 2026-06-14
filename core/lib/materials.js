// Concrete and reinforcing-steel material properties to BS EN 1992-1-1 (EC2)
// with UK National Annex partial factors.

// UK NA partial factors (persistent & transient), EC2 Table 2.1N.
export const GAMMA_C = 1.5;
export const GAMMA_S = 1.15;

// Standard EC2 concrete strength classes (characteristic cylinder strength, MPa).
export const CONCRETE_CLASSES = [12, 16, 20, 25, 28, 30, 32, 35, 40, 45, 50, 55, 60];

// Reinforcement defaults (UK).
export const STEEL = { fyk: 500, Es: 200000 }; // MPa, MPa

// Mean tensile strength f_ctm (MPa), EC2 Table 3.1.
export function fctm(fck) {
  if (fck <= 50) return 0.3 * fck ** (2 / 3);
  const fcm = fck + 8;
  return 2.12 * Math.log(1 + fcm / 10);
}

// 5% fractile tensile strength f_ctk,0.05 (MPa), EC2 Table 3.1.
export function fctk005(fck) {
  return 0.7 * fctm(fck);
}

// Secant modulus of elasticity E_cm (MPa), EC2 Table 3.1: 22*(fcm/10)^0.3 GPa.
export function Ecm(fck) {
  const fcm = fck + 8;
  return 22 * (fcm / 10) ** 0.3 * 1000;
}

// Full property set for a concrete class.
// alphaCC: long-term factor (0.85 typical for flexure per CCIP-060; 1.0 some cases).
// alphaCt: long-term factor for tension (1.0 per UK NA).
export function concreteProps(fck, { gammaC = GAMMA_C, alphaCC = 0.85, alphaCt = 1.0 } = {}) {
  const ctm = fctm(fck);
  const ctk = fctk005(fck);
  return {
    fck,
    fcm: fck + 8,
    fcd: (alphaCC * fck) / gammaC, // design compressive strength, Exp 3.15
    fctm: ctm,
    fctk005: ctk,
    fctd: (alphaCt * ctk) / gammaC, // design tensile strength, Exp 3.16
    Ecm: Ecm(fck),
  };
}

// Reinforcement design properties.
export function steelProps({ fyk = STEEL.fyk, Es = STEEL.Es, gammaS = GAMMA_S } = {}) {
  return { fyk, Es, fyd: fyk / gammaS };
}
