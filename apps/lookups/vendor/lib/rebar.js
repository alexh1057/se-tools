// Reinforcement bar data and spacing helpers (UK standard sizes, EC2).
// Ported from resources/rebar.py.

// Standard UK reinforcing bar diameters (mm) and cross-sectional area of a
// single bar (mm2), pi*phi^2/4.
export const BAR_AREAS = {
  6: 28.3,
  8: 50.3,
  10: 78.5,
  12: 113.1,
  16: 201.1,
  20: 314.2,
  25: 490.9,
  32: 804.2,
  40: 1256.6,
};

export const BAR_SIZES = Object.keys(BAR_AREAS).map(Number);

// Cross-sectional area of a single bar of diameter phi (mm).
export function barArea(phi) {
  return (Math.PI * phi ** 2) / 4;
}

// Total area (mm2) of nBars bars of diameter phi (mm).
export function areaProvided(phi, nBars) {
  return nBars * barArea(phi);
}

// Area per metre width (mm2/m) for bars of diameter phi (mm) at centre-to-centre
// spacing (mm) - used for slab/wall reinforcement.
export function areaPerMetre(phi, spacing) {
  return (1000 / spacing) * barArea(phi);
}

// Centre-to-centre spacing (mm) of bars of diameter phi (mm) required to provide
// at least areaPerM (mm2/m).
export function spacingForArea(phi, areaPerM) {
  return (1000 * barArea(phi)) / areaPerM;
}

// Minimum link/tie diameter (mm) per EC2 Cl. 9.5.3(1): max(6, phi_main/4).
export function minLinkDiameter(phiMain) {
  return Math.max(6, phiMain / 4);
}
