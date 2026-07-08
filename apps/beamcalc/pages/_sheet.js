// Tedds-style calculation sheet renderer: a flowing document of narrative
// calculation lines (description, substituted working, bold result) with
// clause references in a right-hand margin, section headings with a code
// reference, PASS/FAIL conclusion banners, and a boxed project-info header -
// the layout used by proprietary calc pads such as Tekla Tedds.

import { el } from '../vendor/ui/shell.js';

// Number formatting for narrative lines (thousands separators, fixed dp).
export function fmt(v, dp = 1) {
  if (typeof v !== 'number' || !isFinite(v)) return String(v ?? '');
  return v.toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp });
}

// ---- Item constructors ------------------------------------------------------
// ln:   a calculation line. desc = plain-language description (own line,
//       muted); working = the expression with substituted values; result = the
//       bold final value incl. units; ref = clause reference for the margin.
export const ln = (desc, working, result = null, ref = null) => ({ k: 'line', desc, working, result, ref });
// chk:  a PASS/FAIL conclusion banner.
export const chk = (pass, text, ref = null) => ({ k: 'check', pass, text, ref });
// note: a small-print note line.
export const note = (text) => ({ k: 'note', text });
// dom:  embed an arbitrary DOM node (e.g. a diagram or summary table).
export const dom = (node) => ({ k: 'dom', node });

function renderItem(it) {
  if (it.k === 'line') {
    return el('div', { class: 'tl' }, [
      el('div', { class: 'tl-body' }, [
        it.desc ? el('span', { class: 'tl-desc' }, it.desc) : null,
        el('span', { class: 'tl-expr' }, [
          it.working ?? '',
          it.working && it.result ? ' = ' : '',
          it.result ? el('b', {}, it.result) : null,
        ]),
      ]),
      el('div', { class: 'tl-ref' }, it.ref || ''),
    ]);
  }
  if (it.k === 'check') {
    return el('div', { class: 'tl' }, [
      el('div', { class: `tl-check ${it.pass ? 'pass' : 'fail'}` }, it.text),
      el('div', { class: 'tl-ref' }, it.ref || ''),
    ]);
  }
  if (it.k === 'note') return el('p', { class: 'tl-note' }, it.text);
  if (it.k === 'dom') return it.node;
  return null;
}

function headCell(label, value, span = 1) {
  return el('div', { class: 'ts-cell', style: span > 1 ? `grid-column: span ${span}` : null }, [
    el('span', { class: 'lab' }, label),
    el('span', { class: 'val' }, value || '—'),
  ]);
}

// header: { project, jobRef, member, calcsBy, checkedBy, date }
// sections: [{ title, ref?, items: [...] }]
// status: { pass, text } overall banner shown under the header.
export function renderSheet({ title, header, status, sections }) {
  const sheet = el('article', { class: 'tsheet' });

  sheet.appendChild(el('div', { class: 'ts-head' }, [
    headCell('Project', header.project, 2),
    headCell('Job no.', header.jobRef),
    headCell('Member', header.member),
    headCell('Calcs by', header.calcsBy),
    headCell('Date', header.date),
  ]));

  sheet.appendChild(el('h2', { class: 'ts-title' }, title));

  if (status) {
    sheet.appendChild(el('div', { class: `ts-status ${status.pass ? 'pass' : 'fail'}` }, status.text));
  }

  for (const sec of sections) {
    const s = el('section', { class: 'ts-sec' }, [
      el('div', { class: 'ts-sec-head' }, [
        el('h3', {}, sec.title),
        sec.ref ? el('span', { class: 'tl-ref' }, sec.ref) : null,
      ]),
      ...sec.items.map(renderItem),
    ]);
    sheet.appendChild(s);
  }
  return sheet;
}
