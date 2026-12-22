'use strict';
/**
 * O mínimo de DOM para o desenhista dos sites (js/site-renderer.js) rodar no servidor e virar HTML.
 * Só monta e escreve: não lê HTML, não executa nada. O teste compara o resultado com o do navegador, letra por letra.
 */
const VOID = new Set(['img', 'input', 'br', 'hr', 'meta', 'link']);
const TEXT = { href: 'href', target: 'target', rel: 'rel', src: 'src', alt: 'alt', type: 'type', name: 'name', rows: 'rows', maxLength: 'maxlength', autocomplete: 'autocomplete', tabIndex: 'tabindex' };
const FLAG = { hidden: 'hidden', disabled: 'disabled', required: 'required' };
const kebab = (k) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const escText = (t) => t.replace(/&/g, '&amp;').replace(/\u00a0/g, '&nbsp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (t) => escText(t).replace(/"/g, '&quot;');

class Text { constructor(value) { this.value = String(value); this.parentNode = null; } get outerHTML() { return escText(this.value); } }
class Element {
  constructor(tag) {
    this.tag = tag; this.attributes = new Map(); this.childNodes = []; this.parentNode = null;
    const attributes = this.attributes, styles = new Map();
    this.style = { setProperty(k, v) { styles.set(k, v); attributes.set('style', [...styles].map(([a, b]) => `${a}: ${b};`).join(' ')); } };
    this.dataset = new Proxy({}, { set(_, k, v) { attributes.set(`data-${kebab(k)}`, String(v)); return true; }, get(_, k) { return attributes.get(`data-${kebab(k)}`); } });
    const write = (list) => { attributes.set('class', list.join(' ')); };
    const read = () => (attributes.get('class') || '').split(/\s+/).filter(Boolean);
    this.classList = {
      contains: (c) => read().includes(c),
      add: (c) => { if (!read().includes(c)) write([...read(), c]); },
      remove: (c) => { if (attributes.has('class')) write(read().filter((x) => x !== c)); },
      toggle(c, on = !this.contains(c)) { if (on) this.add(c); else this.remove(c); return on; },
    };
  }
  get className() { return this.attributes.get('class') || ''; }
  set className(v) { this.attributes.set('class', String(v)); }
  set textContent(v) { this.childNodes = []; if (v !== '' && v !== null && v !== undefined) this.append(String(v)); }
  get childElementCount() { return this.childNodes.filter((n) => n instanceof Element).length; }
  setAttribute(k, v) { this.attributes.set(k, String(v)); }
  removeAttribute(k) { this.attributes.delete(k); }
  addEventListener() { /* o comportamento do site publicado está em js/site-pagina.js */ }
  insertBefore(node, before) {
    if (node.parentNode) node.parentNode.childNodes.splice(node.parentNode.childNodes.indexOf(node), 1);
    const at = before ? this.childNodes.indexOf(before) : -1;
    this.childNodes.splice(at < 0 ? this.childNodes.length : at, 0, node);
    node.parentNode = this;
    return node;
  }
  appendChild(node) { return this.insertBefore(node, null); }
  append(...nodes) { nodes.forEach((n) => this.appendChild(n instanceof Element || n instanceof Text ? n : new Text(n))); }
  replaceChildren(...nodes) { this.childNodes = []; this.append(...nodes); }
  get outerHTML() {
    const attributes = [...this.attributes].map(([k, v]) => ` ${k}="${escAttr(v)}"`).join('');
    return `<${this.tag}${attributes}>${VOID.has(this.tag) ? '' : `${this.childNodes.map((n) => n.outerHTML).join('')}</${this.tag}>`}`;
  }
}
Object.entries(TEXT).forEach(([prop, name]) => Object.defineProperty(Element.prototype, prop, {
  get() { return this.attributes.get(name) || ''; }, set(v) { this.attributes.set(name, String(v)); },
}));
Object.entries(FLAG).forEach(([prop, name]) => Object.defineProperty(Element.prototype, prop, {
  get() { return this.attributes.has(name); }, set(v) { if (v) this.attributes.set(name, ''); else this.attributes.delete(name); },
}));
module.exports = {
  createElement: (tag) => new Element(tag), createElementNS: (_, tag) => new Element(tag), createTextNode: (v) => new Text(v),
};
