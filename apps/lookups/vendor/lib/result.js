// CalcResult schema: an ordered list of named-quantity records, mirroring the
// `R` dict + `param()` row model used by the Excel pipeline (lib/calclib.py).
// This is what makes a calc serialisable for the future Excel handoff.

// style: 'input_y' (user input), 'input_o' (from a standard), 'output' (formula result).
export function rec(name, description, symbol, value, units, { ref = null, style = 'output', numfmt = '0.00' } = {}) {
  return { name, description, symbol, value, units, ref, style, numfmt };
}

// A pass/fail check record (rendered as a conclusion row).
export function check(pass, message) {
  return { pass: !!pass, message };
}

// Bundle a calc into an exportable structure. `meta` carries calc type/title;
// `inputs` is the raw input object; `records` is the ordered CalcResult list.
export function calcResult({ type, title, inputs, records, checks = [] }) {
  return {
    schema: 'calcresult/1',
    type,
    title,
    generatedAt: new Date().toISOString(),
    inputs,
    records,
    checks,
  };
}

// Serialise to a downloadable JSON string.
export function toJSON(result) {
  return JSON.stringify(result, null, 2);
}
