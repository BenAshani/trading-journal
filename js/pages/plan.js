// plan.js — עסקה חדשה: לתכנן, או לרשום קנייה שכבר קרתה
const CHECKS = [['fundamentals', 'חדשות או דוח שתומכים בכיוון', 1, 1], ['reversal', 'נר היפוך ברור', 1, 1], ['riskReward', 'סיכוי של פי 5 מהסיכון, לפחות', 1, 1], ['fib', 'רמת פיבונאצ׳י', 0, 1], ['support', 'רמת תמיכה', 0, 1], ['volume', 'נפח מסחר גבוה', 0, 1], ['marketSync', 'השוק הכללי בכיוון', 0, 1], ['multiCandle', 'כמה נרות באותו אזור', 0, 0]];
class PlanPage extends UI.View {
  constructor(p) {
    super(p); const pl = p.id ? Store.list(K.plans).find((x) => x.id === p.id) : null, from = p.ticker ? String((Market.price(p.ticker) || 100).toFixed(2)) : '100', d = pl?.dir === 'Short' ? -1 : 1, e = pl?.entry || from;
    const s = { id: pl?.id || null, done: false, tk: pl?.ticker || p.ticker || '', e, s: pl ? (num(e) - d * num(pl.stop) / 100).toFixed(2) : (num(e) * 0.98).toFixed(2), q: pl?.qty || '', dir: d, grade: pl?.grade || '1', date: pl?.entryDate || today(), why: pl?.gradeNote || '', ck: { ...(pl?.checklist || {}) },
      t: pl ? (pl.targets || []).filter((t) => t.target).map((t) => ({ p: String(t.target), f: this.share(t.sellQty, pl.qty), n: String(t.newStop || '') })) : [{ p: (num(e) * 1.1).toFixed(2), f: '0.5', n: num(e).toFixed(2) }] };
    this.auto = !pl; this.state = { ...s, sc: this.scale(s) }; this.plot = (el) => { this.el = el; };
  }
  share(q, all) { const r = num(q) / (num(all) || 1); return ['0.25', '0.33', '0.5', '1'].reduce((a, b) => (Math.abs(b - r) < Math.abs(a - r) ? b : a)); }
  save() {
    const s = this.state, q = this.qty(s), L = s.dir > 0 ? 'Long' : 'Short'; if (!s.tk.trim()) return toast('חסרה מניה'); if (!q) return toast('הסטופ לא בצד הנכון של הכניסה');
    let left = q; const targets = s.t.filter((t) => num(t.p)).map((t) => { const n = Math.min(left, +t.f === 1 ? left : Math.round(q * +t.f)); left -= n; return { id: uid(), target: t.p, sellQty: String(n), newStop: t.n }; });
    if (!s.done) return Act.savePlan({ id: s.id, ticker: s.tk.trim(), dir: L, grade: s.grade, gradeNote: s.why, qty: String(q), stop: String(Math.round(this.dist(s) * 100)), entry: s.e, entryDate: s.date, targets, checklist: s.ck });
    Act.newTrade({ ticker: s.tk.trim(), date: s.date, dir: L, entry: num(s.e), qty: q, sl: num(s.s) || null, grade: s.grade, reason: s.why, scenario: CHECKS.filter((c) => s.ck[c[0]]).map((c) => c[1]).join(' · '), planId: s.id,
      targets: targets.map((t, i) => ({ id: Date.now() + i, price: num(t.target), pct: Math.round(num(t.sellQty) / q * 100), label: 'יעד ' + (i + 1), badge: 't' + (i % 3 + 1), done: false })) });
  }
  num(v) { return Math.max(0, num(v)); }
  // קנה המידה נשאר קבוע בזמן גרירה, ומתעדכן כשעוזבים
  scale(s) { const e = this.num(s.e), d = s.dir, dist = Math.max(e * 0.002, (e - this.num(s.s)) * d), up = Math.max(dist * 2, ...s.t.map((t) => (this.num(t.p) - e) * d)); return { hi: up * 1.1, lo: -Math.max(dist * 2.4, up * 0.16), q: this.qty(s) * 1.22 || 1 }; }
  dist(s) { return (this.num(s.e) - this.num(s.s)) * s.dir; }
  qty(s) { if (s.done) return Math.floor(this.num(s.q)); const d = this.dist(s); return d > 0.0001 ? Math.floor(Calc.risk() / d + 1e-6) : 0; }
  put(o, keep) { this.setState((s) => { const n = { ...s, ...o }; return keep ? n : { ...n, sc: this.scale(n) }; }); }
  renderVals() {
    const s = this.state, e = this.num(s.e), d = s.dir, q = this.qty(s), k = s.sc, bad = this.dist(s) <= 0, Y = (m) => (k.hi - m) / (k.hi - k.lo) * 100, pc = (n) => n.toFixed(2) + '%';
    const mv = (p) => (this.num(p) - e) * d, risk = Math.max(0, this.dist(s)) * q, W = Math.min(100, q / k.q * 100);
    const wide = this.el && this.el.clientWidth < 500 ? 22 : 13; let left = q, run = 0; const parts = s.t.map((t) => { const n = Math.min(left, +t.f === 1 ? left : Math.round(q * +t.f)); left -= n; return { ...t, n }; });
    const blocks = []; const add = (n, m, c, ink, v, txt) => { const w = n / q * W || 0, tall = Math.abs(Y(m) - Y(0)) > 17; blocks.push({ x: pc(run), w: pc(w), y: pc(Math.max(0, Math.min(Y(m), Y(0)))), h: pc(Math.abs(Y(m) - Y(0))), c, ink, v: w > wide && tall ? v : '', n: w > wide && tall ? txt : '' }); run += w; };
    parts.forEach((t) => { if (t.n) add(t.n, mv(t.p), mv(t.p) >= 0 ? '#0F7D47' : RED, '#FFFFFF', sg(mv(t.p) * t.n), t.n.toLocaleString('en-US') + ' מניות'); });
    const lastS = parts.length ? this.num(parts[parts.length - 1].ns || parts[parts.length - 1].n && s.t[s.t.length - 1].n) : 0;
    if (left > 0 && !bad) add(left, Math.max((k.hi) * 0.04, (lastS - e) * d), '#CDEBDB', INK, left.toLocaleString('en-US'), 'נשארות פתוחות');
    if (!bad) blocks.push({ x: '0%', w: pc(W), y: pc(Y(0)), h: pc(Math.min(100, Y(-this.dist(s))) - Y(0)), c: '#E0364A', ink: '#FFFFFF', v: '', n: '' });
    const gain = parts.reduce((a, t) => a + mv(t.p) * t.n, 0), best = s.t.length ? Math.max(...s.t.map((t) => mv(t.p))) : 0, rr = this.dist(s) > 0 ? best / this.dist(s) : 0;
    const ylist = [[this.num(s.s), 'סטופ', -this.dist(s)], [e, d > 0 ? 'כניסה' : 'מכירה', 0], ...s.t.map((t, i) => [this.num(t.p), 'יעד ' + (i + 1), mv(t.p)])].sort((a, b) => b[2] - a[2]); let last = -99; const prices = ylist.map((p) => { const y = Math.min(100, Math.max(Y(p[2]), last + 11.5)); last = y; return { v: f2(p[0]), n: p[1], y: pc(y) }; });
    const set = (i, o) => { this.auto = false; return this.put({ t: s.t.map((t, j) => j === i ? { ...t, ...o } : t) }); }, step = e > 50 ? 0.05 : 0.01;
    const H = (label, cur, sign, write, c, r) => { const lim = (m) => sign > 0 ? Math.max(step, Math.min(k.hi * 0.98, m)) : Math.min(-step, Math.max(k.lo * 0.96, m)), to = (m) => write((Math.round((e + lim(m) * d) / step) * step).toFixed(2)); return { label: label + ', ' + f2(this.num(cur)) + '. חצים מזיזים', c, r, y: pc(Math.max(0, Math.min(100, Y(mv(cur))))),
      down: (ev) => { ev.currentTarget.setPointerCapture(ev.pointerId); this.auto = false; this.drag = label; }, up: () => { this.drag = null; this.put({}); },
      move: (ev) => { if (this.drag !== label || !this.el) return; const b = this.el.getBoundingClientRect(); to(k.hi - (ev.clientY - b.top) / b.height * (k.hi - k.lo)); },
      key: (ev) => { const u = { ArrowUp: 1, ArrowDown: -1 }[ev.key]; if (u) { ev.preventDefault(); to(mv(cur) + u * step); } } }; };
    const handles = [...s.t.map((t, i) => H('יעד ' + (i + 1), t.p, 1, (v) => this.put({ t: s.t.map((x, j) => j === i ? { ...x, p: v } : x) }, true), GREEN, (12 + i * 44) + 'px')), H('סטופ', s.s, -1, (v) => this.put({ s: v }, true), RED, '12px')];
    const opt = (name, on, go) => ({ name, on, go, bg: on ? INK : 'transparent', c: on ? '#FFFFFF' : INK }), need = CHECKS.filter((c) => c[2] && !(c[0] === 'riskReward' ? rr >= 5 : s.ck[c[0]]));
    const ed = (key) => (ev) => this.put({ [key]: ev.target.value });
    return { save: () => this.save(), del: s.id ? () => Act.deletePlan(s.id) : null, plot: this.plot, blocks, prices, handles, zero: pc(Y(0)), qty: q.toLocaleString('en-US'), cost: usd(q * e), riskNow: usd(risk), bigLabel: (s.done ? (d > 0 ? 'מניות שקנית' : 'מניות שמכרת') : 'מניות') + ' של ' + (s.tk || '...'), done: s.done,
      modes: [['לתכנן', false], ['כבר קניתי', true]].map(([name, v]) => ({ name, on: s.done === v, bg: s.done === v ? INK : 'transparent', w: s.done === v ? 700 : 500, go: () => this.put({ done: v, q: String(this.qty(s)) }) })),
      say: bad ? (d > 0 ? 'הסטופ צריך להיות מתחת לכניסה.' : 'בשורט הסטופ צריך להיות מעל הכניסה.') : s.t.length ? 'מסכן ' + usd(risk) + ' כדי להרוויח ' + usd(gain) + (left > 0 ? ', ועוד ' + left.toLocaleString('en-US') + ' מניות נשארות.' : '.') : 'מסכן ' + usd(risk) + '. עוד אין יעד.',
      tk: s.tk, setTk: (ev) => this.put({ tk: ev.target.value.toUpperCase() }), eTxt: s.e, sTxt: s.s, qTxt: s.q, setE: (ev) => { const v = ev.target.value, e2 = this.num(v), r = (k) => (e2 * k).toFixed(2); this.put(this.auto && e2 ? { e: v, s: r(1 - 0.02 * d), t: s.t.map((x, i) => ({ ...x, p: r(1 + 0.1 * d * (i + 1)), n: i ? x.n : r(1) })) } : { e: v }); }, setS: (ev) => { this.auto = false; ed('s')(ev); }, setQ: ed('q'), date: s.date, setDate: ed('date'), dateLabel: s.done ? 'תאריך' : 'מתי נכנסים', why: s.why, setWhy: (ev) => this.setState({ why: ev.target.value }),
      picks: [{ name: 'כיוון', opts: [opt('לונג', d > 0, () => d < 0 && this.flip()), opt('שורט', d < 0, () => d > 0 && this.flip())] }, { name: 'סיווג', opts: ['1', '2'].map((g) => opt(g, s.grade === g, () => this.setState({ grade: g }))) }],
      tgs: s.t.map((t, i) => ({ p: t.p, f: t.f, ns: t.n, setP: (ev) => set(i, { p: ev.target.value }), setF: (ev) => set(i, { f: ev.target.value }), setN: (ev) => set(i, { n: ev.target.value }), del: () => this.put({ t: s.t.filter((x, j) => j !== i) }) })),
      canAdd: s.t.length < 4, addT: () => { const far = Math.max(this.dist(s) * 4, ...s.t.map((t) => mv(t.p))); this.put({ t: [...s.t, { p: (e + far * 1.2 * d).toFixed(2), f: '0.25', n: e.toFixed(2) }] }); },
      checks: CHECKS.map(([id, name, must]) => { const on = id === 'riskReward' ? rr >= 5 : s.ck[id]; return { name: id === 'riskReward' && rr > 0 ? name + ' (עכשיו פי ' + (rr < 10 ? rr.toFixed(1) : Math.round(rr)) + ')' : name, on, w: must ? 700 : 400, bg: on ? GREEN : 'transparent', b: on ? GREEN : INK, o: on ? 1 : 0, flip: () => id !== 'riskReward' && this.setState({ ck: { ...s.ck, [id]: !on } }) }; }),
      okText: need.length ? (need.length === 1 ? 'חסר תנאי חובה אחד.' : 'חסרים ' + need.length + ' תנאי חובה.') : 'שלושת תנאי החובה מתקיימים.', okC: need.length ? RED : GREEN, saveText: s.done ? 'לרשום ביומן' : 'לשמור את התכנון' };
  }
  flip() { const s = this.state, e = this.num(s.e), m = (v) => (2 * e - this.num(v)).toFixed(2); this.put({ dir: -s.dir, s: m(s.s), t: s.t.map((t) => ({ ...t, p: m(t.p), n: m(t.n) })) }); }
}
