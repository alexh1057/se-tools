// Shared calculator view used by the concrete sizing pages. Builds an input
// form, live-recomputes results on every change, and renders a results table,
// pass/fail checks, a "what's left to do" checklist, and a JSON export button.

import { el, card, numberField, selectField, resultsTable, checksList, checklist } from '../vendor/ui/shell.js';
import { calcResult, toJSON } from '../vendor/lib/result.js';

function field(spec, state, onInput) {
  return spec.type === 'select' ? selectField(spec, state, onInput) : numberField(spec, state, onInput);
}

function download(name, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// config: { type, title, sections:[{title, fields:[...]}], compute(state)->{records,checks}, todo:[...] }
export function calcView(view, config) {
  const state = {};
  for (const sec of config.sections) for (const f of sec.fields) state[f.key] = f.value;

  const resultsWrap = el('div');
  function recompute() {
    let out;
    try { out = config.compute(state); } catch (e) { out = { records: [], checks: [{ pass: false, message: 'Input error: ' + e.message }] }; }
    const children = [resultsTable(out.records)];
    if (out.checks && out.checks.length) children.push(checksList(out.checks));
    resultsWrap.replaceChildren(card('Results', children));
    state.__out = out;
  }

  for (const sec of config.sections) {
    view.appendChild(card(sec.title, sec.fields.map((f) => field(f, state, recompute))));
  }

  view.appendChild(resultsWrap);

  const exportBtn = el('button', {
    class: 'btn secondary',
    onclick: () => {
      const out = state.__out || config.compute(state);
      const inputs = {};
      for (const sec of config.sections) for (const f of sec.fields) inputs[f.key] = state[f.key];
      const result = calcResult({ type: config.type, title: config.title, inputs, records: out.records, checks: out.checks });
      download(`${config.type}_${new Date().toISOString().slice(0, 10)}.json`, toJSON(result));
    },
  }, 'Export inputs + results (JSON)');
  view.appendChild(card(null, exportBtn));

  if (config.todo && config.todo.length) {
    view.appendChild(checklist("Still to do (this is a preliminary calc)", config.todo));
  }

  recompute();
}
