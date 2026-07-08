// App shell: builds the header, bottom navigation, and main mount point, wires
// up the router, and registers the service worker. Shared by every app so they
// look and navigate consistently.
//
// Also exports small DOM helpers used by page modules to build forms and result
// tables without any framework.

import { Router } from './router.js';

export function createApp({ title, pages, swPath = './sw.js' }) {
  document.title = title;
  const root = document.getElementById('app');
  root.innerHTML = `
    <header class="app-header"><h1>${title}</h1></header>
    <main id="view" class="view"></main>
    <nav class="tabbar" id="tabbar"></nav>
  `;
  const view = root.querySelector('#view');
  const tabbar = root.querySelector('#tabbar');

  tabbar.innerHTML = pages
    .map((p) => `<a class="tab" href="#/${p.id}" data-id="${p.id}"><span class="tab-icon">${p.icon || ''}</span><span>${p.label}</span></a>`)
    .join('');

  const router = new Router(pages, (page) => {
    view.innerHTML = '';
    view.scrollTop = 0;
    tabbar.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.id === page.id));
    page.render(view);
  });
  router.start();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register(swPath).catch(() => {}));
  }
  return router;
}

// ---- DOM helpers -----------------------------------------------------------

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (v != null) node.setAttribute(k, v);
  }
  for (const c of [].concat(children)) {
    if (c == null) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

export function card(titleText, children) {
  return el('section', { class: 'card' }, [titleText ? el('h2', {}, titleText) : null, ...[].concat(children)]);
}

// A labelled number input row. spec: { key, label, value, units, step }.
export function numberField(spec, state, onInput) {
  const input = el('input', {
    type: 'number',
    inputmode: 'decimal',
    step: spec.step || 'any',
    value: state[spec.key] ?? spec.value ?? '',
    oninput: (e) => {
      const v = e.target.value;
      state[spec.key] = v === '' ? '' : Number(v);
      onInput && onInput();
    },
  });
  return el('label', { class: 'field' }, [
    el('span', { class: 'field-label' }, spec.label),
    el('span', { class: 'field-input' }, [input, spec.units ? el('span', { class: 'field-units' }, spec.units) : null]),
  ]);
}

// A labelled free-text input row. spec: { key, label, value, placeholder }.
export function textField(spec, state, onInput) {
  const input = el('input', {
    type: 'text',
    value: state[spec.key] ?? spec.value ?? '',
    placeholder: spec.placeholder || null,
    oninput: (e) => {
      state[spec.key] = e.target.value;
      onInput && onInput();
    },
  });
  return el('label', { class: 'field' }, [
    el('span', { class: 'field-label' }, spec.label),
    el('span', { class: 'field-input' }, input),
  ]);
}

export function selectField(spec, state, onInput) {
  const select = el('select', {
    onchange: (e) => {
      state[spec.key] = spec.numeric ? Number(e.target.value) : e.target.value;
      onInput && onInput();
    },
  }, spec.options.map((o) => {
    const val = typeof o === 'object' ? o.value : o;
    const lab = typeof o === 'object' ? o.label : o;
    return el('option', { value: val, selected: String(state[spec.key] ?? spec.value) === String(val) ? 'selected' : null }, String(lab));
  }));
  return el('label', { class: 'field' }, [el('span', { class: 'field-label' }, spec.label), el('span', { class: 'field-input' }, select)]);
}

// Render a CalcResult record list as a results table.
export function resultsTable(records) {
  const rows = records.map((r) => el('tr', { class: `style-${r.style || 'output'}` }, [
    el('td', { class: 'r-sym' }, r.symbol || ''),
    el('td', { class: 'r-desc' }, r.description || ''),
    el('td', { class: 'r-val' }, fmt(r.value, r.numfmt)),
    el('td', { class: 'r-units' }, r.units || ''),
  ]));
  return el('table', { class: 'results' }, [
    el('thead', {}, el('tr', {}, [el('th', {}, ''), el('th', {}, 'Quantity'), el('th', {}, 'Value'), el('th', {}, 'Units')])),
    el('tbody', {}, rows),
  ]);
}

export function checksList(checks) {
  return el('ul', { class: 'checks' }, checks.map((c) =>
    el('li', { class: c.pass ? 'pass' : 'fail' }, c.message)));
}

export function checklist(title, items) {
  return card(title, el('ul', { class: 'todo' }, items.map((i) => el('li', {}, i))));
}

// Format a number per a simple Excel-style numfmt (decimals / scientific).
export function fmt(v, numfmt = '0.00') {
  if (typeof v !== 'number' || !isFinite(v)) return String(v ?? '');
  if (numfmt.includes('E')) return v.toExponential(2);
  const dp = (numfmt.split('.')[1] || '').length;
  return v.toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp });
}

// ---- Diagrams --------------------------------------------------------------
// Render a value-along-the-beam diagram (e.g. shear or moment) as an inline SVG
// string, drawn relative to a horizontal beam axis. opts:
//   { samples: {x:[], <key>:[]}, key, label, unit, span, color, flip }
// `flip:true` plots positive values downward (UK BMD/tension-side convention).
// Returns a DOM node (wrap an SVG string so it can be appended like other els).
export function diagram({ samples, key, label, unit = '', span, color = 'var(--accent)', flip = false }) {
  const W = 320, H = 130, padX = 14, padTop = 18, padBot = 22;
  const xs = samples.x, ys = samples[key];
  const x0 = padX, x1 = W - padX;
  const sx = (x) => x0 + (x / span) * (x1 - x0);

  const maxAbs = Math.max(1e-9, ...ys.map((v) => Math.abs(v)));
  const plotTop = padTop, plotBot = H - padBot;
  const axisY = (plotTop + plotBot) / 2;
  const half = (plotBot - plotTop) / 2 - 2;
  // Positive up by default; flip => positive down.
  const sy = (v) => axisY - (flip ? -1 : 1) * (v / maxAbs) * half;

  // Filled area between curve and the beam axis.
  let d = `M ${sx(xs[0]).toFixed(1)} ${axisY.toFixed(1)}`;
  for (let i = 0; i < xs.length; i++) d += ` L ${sx(xs[i]).toFixed(1)} ${sy(ys[i]).toFixed(1)}`;
  d += ` L ${sx(xs[xs.length - 1]).toFixed(1)} ${axisY.toFixed(1)} Z`;

  // Peak annotation.
  let pIdx = 0;
  for (let i = 1; i < ys.length; i++) if (Math.abs(ys[i]) > Math.abs(ys[pIdx])) pIdx = i;
  const px = sx(xs[pIdx]), py = sy(ys[pIdx]);
  const peakTxt = `${ys[pIdx].toLocaleString(undefined, { maximumFractionDigits: 2 })} ${unit}`.trim();
  const labelAbove = ys[pIdx] >= 0 ? !flip : flip;
  // Keep the peak label inside the box and clear of the title row.
  const anchor = px < 40 ? 'start' : px > W - 40 ? 'end' : 'middle';
  let ty = py + (labelAbove ? -5 : 13);
  if (ty < 16) ty = py + 13; // would hit the title -> drop below the marker

  const svg = `<svg class="plot" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">
  <text x="${x0}" y="12" fill="var(--muted)" font-size="11">${label}</text>
  <path d="${d}" fill="${color}" fill-opacity="0.22" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"/>
  <line x1="${x0}" y1="${axisY}" x2="${x1}" y2="${axisY}" stroke="var(--muted)" stroke-width="1.5"/>
  <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2.5" fill="${color}"/>
  <text x="${px.toFixed(1)}" y="${ty.toFixed(1)}" fill="var(--text)" font-size="11" font-weight="600" text-anchor="${anchor}">${peakTxt}</text>
  <text x="${x0}" y="${H - 6}" fill="var(--muted)" font-size="10">0</text>
  <text x="${x1}" y="${H - 6}" fill="var(--muted)" font-size="10" text-anchor="end">${span} m</text>
</svg>`;
  return el('div', { class: 'plot-wrap', html: svg });
}
