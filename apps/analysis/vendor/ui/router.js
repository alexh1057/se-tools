// Minimal hash-based router. Pages are { id, label, render(container) }.
// Routes are #/<id>; unknown/empty hash falls back to the first page.

export class Router {
  constructor(pages, onChange) {
    this.pages = pages;
    this.onChange = onChange;
    window.addEventListener('hashchange', () => this._resolve());
  }

  start() {
    this._resolve();
  }

  go(id) {
    window.location.hash = `#/${id}`;
  }

  current() {
    const id = window.location.hash.replace(/^#\/?/, '');
    return this.pages.find((p) => p.id === id) || this.pages[0];
  }

  _resolve() {
    const page = this.current();
    this.onChange(page);
  }
}
