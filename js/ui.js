// ui.js — מנוע תצוגה קטן. תבנית HTML עם {{ערכים}}, ומחלקה שמחזירה את הערכים ב-values().
// תחביר: {{a.b}} · <sc-for list as> · <sc-if value> · sc-each="{{רשימה}}" as="r" על תגית · ref · onClick וכו'.
const UI = (() => {
  const HOLE = /\{\{\s*([\w$.]+)\s*\}\}/g;
  const read = (sc, path) => { let v = sc; for (const k of path.split('.')) { if (v == null) return undefined; v = v[k]; } return v; };
  const parse = (text) => {
    const parts = []; let last = 0;
    text.replace(HOLE, (m, p, i) => { if (i > last) parts.push(text.slice(last, i)); parts.push({ p }); last = i + m.length; return m; });
    if (last < text.length) parts.push(text.slice(last));
    return parts;
  };
  const value = (parts, sc) => parts.length === 1 && parts[0].p ? read(sc, parts[0].p)
    : parts.map((x) => { const v = x.p ? read(sc, x.p) : x; return v == null || v === false ? '' : v; }).join('');
  const has = (s) => s.includes('{{');

  // ── קומפילציה: כל צומת בתבנית הופך לפונקציה שיוצרת DOM ומחזירה עדכון ──
  function compile(node) {
    if (node.nodeType === 3) {
      const t = node.nodeValue;
      if (!has(t)) return () => { const el = document.createTextNode(t); return { nodes: () => [el], up() {}, off() {} }; };
      const parts = parse(t);
      return () => { const el = document.createTextNode(''); let old; return { nodes: () => [el], up(sc) { const v = value(parts, sc), s = v == null || v === false ? '' : String(v); if (s !== old) el.nodeValue = old = s; }, off() {} }; };
    }
    if (node.nodeType !== 1) return null;
    const tag = node.tagName.toLowerCase();
    if (tag === 'sc-if') { const p = parse(node.getAttribute('value'))[0].p, kids = children(node); return block((sc) => (read(sc, p) ? [sc] : []), kids); }
    if (tag === 'sc-for') { const p = parse(node.getAttribute('list'))[0].p, as = node.getAttribute('as'), kids = children(node); return block((sc) => (read(sc, p) || []).map((x) => Object.assign(Object.create(sc), { [as]: x })), kids); }
    if (node.hasAttribute('sc-each')) { const p = parse(node.getAttribute('sc-each'))[0].p, as = node.getAttribute('as'); node.removeAttribute('sc-each'); node.removeAttribute('as'); const one = compile(node); return block((sc) => (read(sc, p) || []).map((x) => Object.assign(Object.create(sc), { [as]: x })), [one]); }

    const shell = node.cloneNode(false), dyn = [], evs = []; let ref = null, html = null;
    for (const a of [...node.attributes]) {
      if (!has(a.value)) continue;
      shell.removeAttribute(a.name); const parts = parse(a.value), n = a.name.toLowerCase();
      if (n === 'ref') ref = parts[0].p; else if (n === 'sc-html') html = parts[0].p;
      else if (/^on[a-z]/.test(n)) evs.push([n.slice(2), parts[0].p]); else dyn.push([a.name, parts]);
    }
    const kids = children(node.tagName === 'TEMPLATE' ? node.content : node), field = /^(input|textarea|select)$/.test(tag);
    return () => {
      const el = document.importNode(shell, false), old = {}; let scope, first = true;
      const subs = kids.map((k) => k()); subs.forEach((s) => el.append(...s.nodes()));
      evs.forEach(([name, p]) => {
        const type = name !== 'change' ? name : (tag === 'select' || /^(checkbox|date|file|radio)$/.test(el.type) ? 'change' : 'input');
        el.addEventListener(type, (e) => { const f = read(scope, p); if (f) f(e); });
      });
      const set = (n, v) => {
        if (n === 'value' && field) { const s = v == null ? '' : String(v); if (el.value !== s) el.value = s; return; }
        if (old[n] === v && !first) return; old[n] = v;
        if (n === 'checked') { el.checked = !!v; return; }
        const aria = n.startsWith('aria-');
        if (v == null || (v === false && !aria)) el.removeAttribute(n); else el.setAttribute(n, v === true && !aria ? '' : v);
      };
      return { nodes: () => [el],
        up(sc) { scope = sc; subs.forEach((s) => s.up(sc)); dyn.forEach(([n, parts]) => set(n, value(parts, sc)));
          if (html) { const h = read(sc, html) || ''; if (old.$h !== h) el.innerHTML = old.$h = h; }
          if (first && ref) read(sc, ref)?.(el); first = false; },
        off() { subs.forEach((s) => s.off()); if (ref && scope) read(scope, ref)?.(null); } };
    };
  }
  const children = (node) => [...node.childNodes].map(compile).filter(Boolean);
  // רשימה או תנאי: עוגן שלפניו נכנסים הפריטים. פריט קיים מתעדכן במקום, ולא נבנה מחדש
  function block(scopes, kids) {
    return () => {
      const end = document.createComment(''); let live = [];
      const drop = (it) => it.forEach((s) => { s.off(); s.nodes().forEach((n) => n.remove()); });
      return { nodes: () => [...live.flatMap((it) => it.flatMap((s) => s.nodes())), end],
        up(sc) {
          const want = scopes(sc);
          while (live.length > want.length) drop(live.pop());
          want.forEach((s, i) => { if (!live[i]) { live[i] = kids.map((k) => k()); live[i].forEach((k) => k.nodes().forEach((n) => end.parentNode.insertBefore(n, end))); } live[i].forEach((k) => k.up(s)); });
        },
        off() { live.forEach((it) => it.forEach((s) => s.off())); } };
    };
  }

  const cache = {};
  async function template(name) {
    if (!cache[name]) { const src = window.VIEWS?.[name] ?? await (await fetch(`views/${name}.html?v=${window.BUILD}`)).text(); const t = document.createElement('template'); t.innerHTML = src; cache[name] = children(t.content); }
    return cache[name];
  }

  class View {
    constructor(props = {}) { this.props = props; this.state = {}; }
    setState(o, done) { this.state = { ...this.state, ...(typeof o === 'function' ? o(this.state) : o) }; if (done) (this._done ||= []).push(done); if (!this._q && this._live) { this._q = true; queueMicrotask(() => { this._q = false; this.render(); }); } }
    render() { if (!this._live) return; const v = this.renderVals(); this._parts.forEach((p) => p.up(v)); this.componentDidUpdate?.(); const d = this._done; this._done = null; d?.forEach((f) => f()); }
  }
  async function mount(host, name, view) {
    const kids = await template(name);
    view._parts = kids.map((k) => k()); const nodes = view._parts.flatMap((p) => p.nodes());
    host.replaceChildren(...nodes); view._live = true;
    const v = view.renderVals(); view._parts.forEach((p) => p.up(v)); view.componentDidMount?.();
    view.destroy = () => { if (!view._live) return; view._live = false; view.componentWillUnmount?.(); view._parts.forEach((p) => p.off()); };
    return view;
  }
  return { View, mount, template };
})();
