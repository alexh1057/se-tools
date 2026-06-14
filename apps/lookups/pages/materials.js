import { el, card } from '../vendor/ui/shell.js';
import { CONCRETE_CLASSES, concreteProps, GAMMA_C, GAMMA_S, STEEL } from '../vendor/lib/materials.js';

export const materialsPage = {
  id: 'materials',
  label: 'Materials',
  icon: '▦',
  render(view) {
    // Concrete properties per class (alphaCC = 1.0 for the table; design uses 0.85 for flexure).
    const head = el('tr', {}, ['fck', 'fck,cube*', 'fctm', 'fctk,0.05', 'Ecm (GPa)', 'fcd**'].map((h) => el('th', {}, h)));
    const cube = { 12: 15, 16: 20, 20: 25, 25: 30, 28: 35, 30: 37, 32: 40, 35: 45, 40: 50, 45: 55, 50: 60, 55: 67, 60: 75 };
    const body = CONCRETE_CLASSES.map((fck) => {
      const p = concreteProps(fck, { alphaCC: 1.0 });
      return el('tr', {}, [
        el('td', {}, `C${fck}/${cube[fck]}`),
        el('td', {}, String(cube[fck])),
        el('td', {}, p.fctm.toFixed(2)),
        el('td', {}, p.fctk005.toFixed(2)),
        el('td', {}, (p.Ecm / 1000).toFixed(0)),
        el('td', {}, p.fcd.toFixed(1)),
      ]);
    });
    view.appendChild(card('Concrete properties (EC2 Table 3.1)', el('div', { style: 'overflow-x:auto' }, el('table', { class: 'data' }, [el('thead', {}, head), el('tbody', {}, body)]))));
    view.appendChild(el('p', { class: 'hint' }, '*Strength class label C(cyl)/(cube). **fcd = αcc·fck/γc with αcc = 1.0, γc = 1.5; use αcc = 0.85 for flexure (CCIP-060). All stresses in N/mm².'));

    // Reinforcement & partial factors.
    const steelRows = [
      ['Characteristic yield, fyk', `${STEEL.fyk} N/mm²`],
      ['Design yield, fyd = fyk/γs', `${(STEEL.fyk / GAMMA_S).toFixed(0)} N/mm²`],
      ['Modulus of elasticity, Es', `${STEEL.Es.toLocaleString()} N/mm²`],
      ['γc (concrete)', GAMMA_C.toFixed(2)],
      ['γs (steel)', GAMMA_S.toFixed(2)],
    ];
    view.appendChild(card('Reinforcement & partial factors (UK NA)', el('table', { class: 'data' }, el('tbody', {}, steelRows.map((r) => el('tr', {}, [el('td', {}, r[0]), el('td', {}, r[1])]))))));
  },
};
