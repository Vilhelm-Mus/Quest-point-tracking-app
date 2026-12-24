// A very small template engine. Templates use {{name}} holes, <sc-if value> and <sc-for list as>.
// Text always goes in as text, never as HTML, so nothing a person types can run as code.

const SVG = 'http://www.w3.org/2000/svg';
const WHOLE = /^\{\{\s*([\w.]+)\s*\}\}$/;
const HOLES = /\{\{\s*([\w.]+)\s*\}\}/g;

const look = (scope, path) => { let v = scope; for (const p of path.split('.')) { if (v === null || v === undefined) return undefined; v = v[p]; } return v; };
const fill = (text, scope) => {
  const one = WHOLE.exec(text);
  if (one) return look(scope, one[1]);
  return text.includes('{{') ? text.replace(HOLES, (_, p) => { const v = look(scope, p); return v === undefined || v === null ? '' : v; }) : text;
};

export function compile(html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  return read(t.content);
}
function read(parent) {
  const out = [];
  for (const n of parent.childNodes) {
    if (n.nodeType === 3) { if (n.data.trim() || !n.data.includes('\n')) out.push({ text: n.data }); continue; }
    if (n.nodeType !== 1) continue;
    const tag = n.localName, at = {}, on = {};
    for (const a of n.attributes) {
      if (a.name.startsWith('hint-')) continue;
      if (/^on/i.test(a.name)) on[a.name.slice(2).toLowerCase()] = a.value; else at[a.name] = a.value;
    }
    out.push({ tag, at, on, svg: n.namespaceURI === SVG, kids: read(n) });
  }
  return out;
}
function expand(tpl, scope, out) {
  for (const n of tpl) {
    if (n.text !== undefined) { const v = fill(n.text, scope); out.push({ text: v === undefined || v === null ? '' : String(v) }); continue; }
    if (n.tag === 'sc-if') { if (fill(n.at.value, scope)) expand(n.kids, scope, out); continue; }
    if (n.tag === 'sc-for') {
      for (const item of fill(n.at.list, scope) || []) { const s = Object.create(scope); s[n.at.as] = item; expand(n.kids, s, out); }
      continue;
    }
    const v = { tag: n.tag, svg: n.svg, at: {}, on: {}, kids: [] };
    for (const k in n.at) v.at[k] = fill(n.at[k], scope);
    for (const k in n.on) v.on[k] = fill(n.on[k], scope);
    expand(n.kids, scope, v.kids);
    out.push(v);
  }
  return out;
}

export function render(root, tpl, scope) { patch(root, expand(tpl, scope, [])); }

function patch(parent, list) {
  list.forEach((v, i) => {
    const old = parent.childNodes[i];
    if (v.text !== undefined) {
      if (old && old.nodeType === 3) { if (old.data !== v.text) old.data = v.text; }
      else put(parent, document.createTextNode(v.text), old);
      return;
    }
    let el = old;
    if (!old || old.nodeType !== 1 || old.localName !== v.tag || old._type !== v.at.type) {
      el = v.svg ? document.createElementNS(SVG, v.tag) : document.createElement(v.tag);
      el._at = {}; el._on = {}; el._type = v.at.type;
      put(parent, el, old);
    }
    update(el, v);
  });
  while (parent.childNodes.length > list.length) parent.lastChild.remove();
}
const put = (parent, node, old) => (old ? parent.replaceChild(node, old) : parent.appendChild(node));

function update(el, v) {
  for (const k in v.at) {
    if (k === 'value' || k === 'options') continue;
    const x = v.at[k];
    if (el._at[k] === x) continue;
    el._at[k] = x;
    if (x === undefined || x === null || (x === false && !k.startsWith('aria-'))) el.removeAttribute(k);
    else el.setAttribute(k, x);
  }
  for (const k in el._at) if (!(k in v.at)) { el.removeAttribute(k); delete el._at[k]; }
  for (const k in v.on) {
    // typing reports every change; a list or a file reports when it is picked
    const type = k === 'change' ? (v.tag === 'select' || v.at.type === 'file' ? 'change' : 'input') : k;
    if (!(type in el._on)) el.addEventListener(type, (e) => el._on[type] && el._on[type](e));
    el._on[type] = v.on[k];
  }
  for (const k in el._on) if (!(k in v.on) && !(k === 'input' && 'change' in v.on)) el._on[k] = null;
  if (v.at.options) patch(el, v.at.options.map((o) => ({ tag: 'option', at: { value: o.v }, on: {}, kids: [{ text: o.t }] })));
  else patch(el, v.kids);
  if (v.tag === 'option') { if (el.value !== v.at.value) el.value = v.at.value; }
  else if ('value' in v.at) { const x = v.at.value === undefined || v.at.value === null ? '' : String(v.at.value); if (el.value !== x) el.value = x; }
}
