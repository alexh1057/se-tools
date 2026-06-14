import { el, card, selectField, numberField } from '../vendor/ui/shell.js';
import { UNITS, UNIT_LABELS, convert } from '../vendor/lib/units.js';

export const unitsPage = {
  id: 'units',
  label: 'Units',
  icon: '⇄',
  render(view) {
    const state = { category: 'force', from: 'kN', to: 'N', value: 1 };

    const out = el('div', { class: 'card' });
    const fromSel = el('span');
    const toSel = el('span');

    function unitOptions() {
      return Object.keys(UNITS[state.category]);
    }
    function rebuildUnitSelects() {
      const opts = unitOptions();
      if (!opts.includes(state.from)) state.from = opts[0];
      if (!opts.includes(state.to)) state.to = opts[1] || opts[0];
      fromSel.replaceChildren(selectField({ key: 'from', label: 'From', options: opts, value: state.from }, state, update));
      toSel.replaceChildren(selectField({ key: 'to', label: 'To', options: opts, value: state.to }, state, update));
    }
    function update() {
      let result;
      try { result = convert(Number(state.value) || 0, state.from, state.to); } catch { result = NaN; }
      out.replaceChildren(
        el('div', { class: 'r-result' }, [
          el('div', { html: `<span style="font-size:13px;color:var(--muted)">${state.value} ${state.from} =</span>` }),
          el('div', { html: `<strong style="font-size:26px;color:var(--accent)">${Number.isFinite(result) ? result.toLocaleString(undefined, { maximumSignificantDigits: 6 }) : '—'}</strong> <span style="color:var(--muted)">${state.to}</span>` }),
        ])
      );
    }

    const catSel = selectField(
      { key: 'category', label: 'Quantity', options: Object.keys(UNITS).map((k) => ({ value: k, label: UNIT_LABELS[k] })), value: state.category },
      state,
      () => { rebuildUnitSelects(); update(); }
    );

    view.appendChild(card('Unit converter', [
      catSel,
      numberField({ key: 'value', label: 'Value', value: 1 }, state, update),
      fromSel,
      toSel,
    ]));
    view.appendChild(out);
    view.appendChild(el('p', { class: 'hint' }, 'Note: 1 kN/m = 1 N/mm. Stress and pressure are listed separately for clarity.'));

    rebuildUnitSelects();
    update();
  },
};
