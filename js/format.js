// format.js — צבעים, מספרים ותאריכים. מקום אחד לכל האתר.
const RED = '#C4122A', INK = '#16090C', GREEN = '#0A7F46', GREY = '#6B5A5D', GAIN = '#0F7D47', GAIN_UP = '#0F9D58', LOSS = '#E0364A', TINT = '#F6EFF0';
const LRI = '\u2066', PDI = '\u2069', iso = (v) => LRI + v + PDI;
const num = (v) => { const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : 0; };
const usd = (n) => '$' + Math.abs(Math.round(n)).toLocaleString('en-US');
const sg = (n) => (Math.round(n) === 0 ? '' : n > 0 ? '+' : '−') + usd(n);
const f2 = (n) => '$' + (+n).toFixed(2);
const ils = (n) => '₪' + Math.abs(Math.round(n)).toLocaleString('en-US'), si = (n) => (Math.round(n) === 0 ? '' : n > 0 ? '+' : '−') + ils(n);
const pct1 = (n) => (Math.abs(n) < 0.05 ? '' : n > 0 ? '+' : '−') + Math.abs(n).toFixed(1) + '%';
const cnt = (n) => (+(+n).toFixed(2)).toLocaleString('en-US');
const day = (d) => (d ? +d.slice(8, 10) + '.' + +d.slice(5, 7) : '');
const dayY = (d) => (d ? day(d) + (d.slice(0, 4) === today().slice(0, 4) ? '' : '.' + d.slice(0, 4)) : '');
const ymd = (t) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const today = () => ymd(Date.now());
const ms = (d) => Date.parse(d + 'T00:00:00Z'), addDays = (d, n) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10), gapDays = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
// טקסט עשיר מהיומן: רק תגיות עיצוב בסיסיות, בלי מאפיינים
const clean = (html) => { const t = document.createElement('template'); t.innerHTML = html || ''; const ok = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'BR', 'P', 'DIV', 'UL', 'OL', 'LI', 'H3', 'H4', 'SPAN', 'A']);
  const walk = (n) => [...n.childNodes].forEach((c) => { if (c.nodeType === 1) { if (/^(SCRIPT|STYLE|IFRAME|OBJECT|TEMPLATE|SVG|MATH)$/i.test(c.tagName)) return c.remove(); walk(c); if (!ok.has(c.tagName)) return c.replaceWith(...c.childNodes); const href = c.tagName === 'A' ? c.getAttribute('href') : null; [...c.attributes].forEach((a) => c.removeAttribute(a.name)); if (href && /^https?:/i.test(href)) { c.href = href; c.target = '_blank'; c.rel = 'noopener'; } } else if (c.nodeType !== 3) c.remove(); }); walk(t.content); return t.innerHTML; };
const plain = (html) => { const t = document.createElement('template'); t.innerHTML = (html || '').replace(/<(br|\/p|\/li|\/div|\/h\d)[^>]*>/gi, ' $&'); return t.content.textContent.replace(/\s+/g, ' ').trim(); };
