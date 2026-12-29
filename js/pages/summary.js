// summary.js — סיכום שנתי: מה עבד, חודש אחרי חודש, ומול המדד
const BY = {
  h: { name: 'כמה זמן החזקתי', g: [['אותו יום', (t) => t.h === 0], ['יום אחד', (t) => t.h === 1], ['יומיים ומעלה', (t) => t.h > 1]], foot: 'סטופ סוגר מהר, אז חלק מההבדל צפוי.', miss: 'בלי תאריך סגירה' },
  w: { name: 'כתבתי סיבה', g: [['עם סיבה', (t) => !!t.w], ['בלי סיבה', (t) => !t.w]] },
  m: { name: 'חודש', g: null },
  g: { name: 'סיווג', g: [['סיווג 1', (t) => t.g === '1'], ['סיווג 2', (t) => t.g === '2']], miss: 'בלי סיווג' },
};
class SummaryPage extends UI.View {
  constructor(p) { super(p); this.state = { by: 'h', y: +today().slice(0, 4), m: null, W: 1344, H: 267 }; this.stage = (el) => { this.el = el; }; }
  componentDidMount() { const f = () => this.el && (this.el.clientWidth !== this.state.W || this.el.clientHeight !== this.state.H) && this.setState({ W: this.el.clientWidth, H: this.el.clientHeight }); this.ro = new ResizeObserver(f); this.ro.observe(this.el); f(); }
  // שני עמודים באותו קנה מידה, משני צדי קו האפס
  versus() {
    const v = Calc.versus(); if (!v) return { vs: null, vsNo: Store.secret(K.fmp) || window.SNAPSHOT ? 'המחירים ההיסטוריים עוד לא נטענו.' : 'כדי להשוות צריך מפתח של Financial Modeling Prep.' };
    const hi = Math.max(0, v.sp, v.me), lo = Math.min(0, v.sp, v.me), k = 327 / (hi - lo || 1), z = hi * k, bar = (n) => { const h = Math.max(4, Math.abs(n) * k), up = n >= 0, big = h > 66; return { top: (up ? z - h : z + 3).toFixed(0) + 'px', h: h.toFixed(0) + 'px', v: sg(n) || '$0', ty: (big ? (up ? z - h + 14 : z + h - 50) : up ? z - h - 44 : z + h + 6).toFixed(0) + 'px', ink: big ? '#FFFFFF' : INK, ny: (up ? z + 11 : z - 35).toFixed(0) + 'px' }; };
    return { vsNo: '', vs: { z: z.toFixed(0) + 'px', sp: bar(v.sp), me: { ...bar(v.me), c: v.me >= 0 ? GAIN : LOSS }, aria: 'התיק שלך ' + sg(v.me) + ', S&P 500 ' + sg(v.sp) } };
  }
  componentWillUnmount() { this.ro?.disconnect(); }
  renderVals() {
    const s = { ...this.state }, years = [...new Set([...Calc.sales().map((x) => +x.d.slice(0, 4)), +today().slice(0, 4)])].sort(); let y = s.y; const Y = String(y), S = Calc.sales().filter((x) => x.d.startsWith(Y)), T = Calc.closed().filter((t) => t.end.startsWith(Y));
    const tm = [...new Set(T.map((t) => +t.d.slice(5, 7)))].sort((a, b) => a - b), B0 = BY[s.by], B = { ...B0, g: B0.g || tm.map((m) => [MONTHS[m - 1], (t) => +t.d.slice(5, 7) === m]) }, all = Calc.sales(), firstM = +all[0]?.d.startsWith(Y) ? +all[0].d.slice(5, 7) : 1;
    const from = Math.min(firstM, 12), span = Array.from({ length: 13 - from }, (_, i) => from + i), act = span.map((m) => [m, S.filter((x) => +x.d.slice(5, 7) === m).length]).sort((a, b) => b[1] - a[1])[0]; s.m ??= act?.[1] ? act[0] : +today().slice(5, 7); const lost = B.miss ? T.filter((t) => !B.g.some(([, f]) => f(t))).length : 0;
    const gs = B.g.map(([name, f]) => ({ name, l: T.map((t, i) => ({ ...t, i })).filter(f).sort((a, b) => b.p - a.p) })), k = gs.length, cw = s.W / k, gap = 4;
    let size = 60; const per = (z) => Math.max(1, Math.floor((cw * 0.86 + gap) / (z + gap))), fits = (z) => gs.every((g) => Math.ceil(g.l.length / Math.min(per(z), 8)) * (z + gap) <= s.H); while (size > 10 && !fits(size)) size--;
    const pos = {}; gs.forEach((g, gi) => { const n = Math.min(per(size), 8, Math.max(3, Math.ceil(Math.sqrt(g.l.length * 1.6)))), rows = Math.ceil(g.l.length / n), m = rows * (size + gap) <= s.H ? n : Math.min(per(size), 8), w = Math.min(m, g.l.length) * (size + gap) - gap; g.l.forEach((t, j) => { pos[t.i] = [(k - 1 - gi) * cw + (cw - w) / 2 + (j % m) * (size + gap), s.H - (Math.floor(j / m) + 1) * (size + gap)]; }); });
    const best = gs.map((g) => ({ n: g.name, w: g.l.filter((t) => t.p > 0).length, l: g.l.length, s: g.l.reduce((a, t) => a + t.p, 0) }));
    const inv = S.filter((x) => x.src === 'inv').reduce((a, x) => a + x.p, 0), swing = T.reduce((a, t) => a + t.p, 0), did = (n) => (n >= 0 ? 'הרווחת ' : 'הפסדת ') + usd(n);
    const text = (y === +today().slice(0, 4) ? 'השנה ' : 'ב-' + y + ' ') + did(inv) + ' ממכירת השקעות ו' + did(swing) + ' בסווינג.';
    const mm = String(s.m).padStart(2, '0'), byDay = {}; S.filter((x) => x.d.slice(5, 7) === mm).forEach((x) => { const d = +x.d.slice(8, 10); (byDay[d] = byDay[d] || []).push(x); });
    const first = new Date(Date.UTC(y, s.m - 1, 1)).getUTCDay(), len = new Date(Date.UTC(y, s.m, 0)).getUTCDate(), cells = [];
    for (let i = 0; i < first; i++) cells.push({ d: '', v: '', bg: 'transparent', ink: INK });
    for (let d = 1; d <= len; d++) { const v = (byDay[d] || []).reduce((a, x) => a + x.p, 0), has = !!byDay[d]; cells.push({ d, v: has ? sg(v) : '', bg: has ? (v >= 0 ? '#0F7D47' : RED) : '#F6EFF0', ink: has ? '#FFFFFF' : GREY }); }
    const total = (m) => S.filter((x) => +x.d.slice(5, 7) === m).reduce((a, x) => a + x.p, 0), days = Object.entries(byDay).map(([d, l]) => [d, l.reduce((a, x) => a + x.p, 0), l]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])), hot = days[0];
    return { stage: this.stage, size: size + 'px', foot: [lost ? (lost === 1 ? 'עסקה אחת ' : lost + ' עסקאות ') + B.miss + (lost === 1 ? ' לא מופיעה.' : ' לא מופיעות.') : '', B.foot].filter(Boolean).join(' '), years: years.length > 1 ? years.map((n) => ({ name: String(n), on: n === y, bg: n === y ? INK : '#9C0E21', w: n === y ? 700 : 500, go: () => this.setState({ y: n, m: null }) })) : [], cols: 'repeat(' + span.length + ', 1fr)', y, net: sg(S.reduce((a, x) => a + x.p, 0)) || '$0', ...this.versus(),
      head: text.split(/(\$[\d,]+)/).filter(Boolean).map((t) => /^\$/.test(t) ? { t, f: 'Anton, sans-serif', w: 400, s: '.84em' } : { t, f: 'inherit', w: 700, s: '1em' }),
      sq: T.map((t, i) => { const p = pos[i] || [s.W / 2, s.H + 60]; return { c: pos[i] ? (t.p > 0 ? '#0F9D58' : '#E0364A') : 'transparent', t: 'translate(' + p[0].toFixed(1) + 'px,' + p[1].toFixed(1) + 'px)' }; }),
      groups: best.map((g) => ({ name: g.n, win: g.w + ' מתוך ' + g.l, sum: sg(g.s), c: g.s >= 0 ? GREEN : RED })).reverse(),
      modes: Object.entries(BY).map(([key, b]) => { const on = key === s.by; return { name: b.name, on, w: on ? 700 : 500, line: on ? RED : 'transparent', go: () => this.setState({ by: key }) }; }),
      months: span.map((m) => { const name = MONTHS[m - 1], v = total(m), on = s.m === m, any = S.some((x) => +x.d.slice(5, 7) === m); return { name, on, v: any ? sg(v) : '0', bg: on ? INK : '#F6EFF0', ink: on ? '#FFFFFF' : INK, c: on ? '#FFFFFF' : !any ? GREY : v >= 0 ? GREEN : RED, go: () => this.setState({ m }) }; }),
      heads: ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'], cells,
      monthText: hot ? 'היום הגדול של ' + MONTHS[s.m - 1] + ': ' + hot[0] + '.' + s.m + ', \u2066' + sg(hot[1]) + '\u2069, ' + (hot[2].length === 1 ? 'ממכירה של ' : 'ממכירות של ') + [...new Set(hot[2].map((x) => x.t))].join(', ') + '.' : 'לא מכרת כלום ב' + MONTHS[s.m - 1] + '.' };
  }
}
