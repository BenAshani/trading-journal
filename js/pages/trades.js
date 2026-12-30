// trades.js — מסחר: תשואת חשבון הסווינג, כל העסקאות, ומה שפתוח עכשיו
const pctS = (n) => n.toFixed(2) + '%';
class TradesPage extends UI.View {
  data() {
    const T = Calc.closed(), days = Calc.days(), at = (d) => Math.max(0, gapDays(days[0], d)), SER = Calc.swingGains();
    const EV = T.flatMap((t) => [[at(t.end), t.t, t.p]]);
    return { T, SER, EV, ACC: Calc.swingBase(), DAY0: ms(days[0]), DAYS: days.length, RISK: Calc.risk() };
  }
  constructor(p) { super(p); this.plot = (el) => { this.pl = el; }; this.state = { g: null, range: 0, i: null, tab: 'all', all: false, only: p.only || '' }; }
  graph() {
    const { SER, EV, ACC, DAY0, DAYS } = this.D, s = this.state, from = s.range ? DAYS - 1 - s.range : 0, base = SER[from], span = DAYS - 1 - from, y = [], dd = [];
    for (let k = 0; k < 160; k++) { const d = from + span * k / (160 - 1), f = Math.floor(d), g = Math.min(DAYS - 1, f + 1); dd.push(Math.round(d)); y.push((SER[f] + (SER[g] - SER[f]) * (d - f) - base) / (ACC + base) * 100); }
    const hi = Math.max(0, ...y), lo = Math.min(0, ...y), sp = hi - lo, Y = (v) => sp ? 40 + (hi - v) / sp * 244 : 150, z = Y(0), x = (k) => pctS(k / (160 - 1) * 100), at = (d) => Math.max(0, Math.min(160 - 1, Math.round((d - from) / span * (160 - 1))));
    const pc = (n) => (Math.abs(n) < 0.05 ? '' : n > 0 ? '+' : '−') + Math.abs(n).toFixed(1) + '%', date = (d) => new Date(DAY0 + d * 864e5), sh = (d) => date(d).getUTCDate() + '.' + (date(d).getUTCMonth() + 1);
    const i = s.g ?? 160 - 1, live = s.g !== null, ev = EV.filter((e) => e[0] >= from), near = live ? ev.filter((e) => Math.abs(at(e[0]) - i) <= 1) : [], pts = y.map((v, k) => (k / (160 - 1) * 1440).toFixed(1) + ' ' + Y(v).toFixed(1)).join('L');
    const st = [1, 2, 5, 10, 20].find((q) => sp / q <= 5) || 25, grid = sp ? [] : [{ y: '150px', t: '0%', h: '2px', c: INK }]; if (sp) for (let q = Math.ceil(lo / st) * st; q <= hi + 0.01; q += st) grid.push({ y: Y(q).toFixed(1) + 'px', t: q ? (q > 0 ? '+' : '−') + Math.abs(q) + '%' : '0%', h: q ? '1px' : '2px', c: q ? '#E6DCDE' : INK });
    const gMonths = []; for (let d = from; d < DAYS; d++) if (s.range === 7 || (s.range === 30 ? (DAYS - 1 - d) % 7 === 0 : date(d).getUTCDate() === 1)) { const k = (d - from) / span * (160 - 1); if (k > 5 && k < 160 - 6) gMonths.push({ x: x(k), name: s.range === 7 || s.range === 30 ? sh(d) : date(d).toLocaleDateString('he-IL', { month: 'long', timeZone: 'UTC' }) }); }
    const far = Math.max(9, Math.ceil(30 / (this.pl?.clientWidth || 600) * 160)), big = ev.slice().sort((p, q) => Math.abs(q[2]) - Math.abs(p[2])).reduce((o, e) => { if (o.length < 7 && o.every((q) => Math.abs(at(q[0]) - at(e[0])) >= far)) o.push(e); return o; }, []);
    const b = y.indexOf(Math.max(...y)), win = ev.filter((e) => e[2] > 0), los = ev.filter((e) => e[2] <= 0), avg = (l) => l.length ? sg(l.reduce((q, e) => q + e[2], 0) / l.length) : 'אין', iso = (v) => '⁦' + v + '⁩';
    const set = (k) => this.setState({ g: Math.max(0, Math.min(160 - 1, k)) });
    return { plot: this.plot, grid, gMonths, zeroAt: (z / 300).toFixed(4), lineD: 'M' + pts, area: 'M0 ' + z.toFixed(1) + 'L' + pts + 'L1440 ' + z.toFixed(1) + 'Z',
      dots: big.map((e) => ({ x: x(at(e[0])), y: Y(y[at(e[0])]).toFixed(1) + 'px', c: e[2] > 0 ? '#0A7F46' : RED })), gc: { x: x(i), y: Y(y[i]).toFixed(1) + 'px', o: live ? 0.9 : 0, s: i < 160 * 0.2 ? '0' : i > 160 * 0.8 ? '-100%' : '-50%' },
      peak: !live && y[b] > 0.5 && b < 160 - 8 ? { x: x(b), y: (Y(y[b]) - 12).toFixed(1) + 'px', t: pc(y[b]) } : null,
      tip: live ? sh(dd[i]) + (near.length ? ': ' + near.slice(0, 3).map((e) => iso(e[1] + ' ' + sg(e[2]))).join(', ') + (near.length > 3 ? ' ועוד ' + (near.length - 3) : '') : '') : '',
      gVal: i, gText: sh(dd[i]) + ', ' + pc(y[i]), gslide: (e) => set(+e.target.value), gleave: () => this.setState({ g: null }), gmove: (e) => { const q = this.pl.getBoundingClientRect(); set(Math.round((e.clientX - q.left) / q.width * (160 - 1))); },
      ret: pc(y[i]), retUsd: sg(y[i] / 100 * (ACC + base)), retLabel: live ? 'עד ' + date(dd[i]).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', timeZone: 'UTC' }) : { 0: 'מאז ' + MONTHS[new Date(DAY0).getUTCMonth()], 7: 'בשבוע האחרון', 30: 'בחודש האחרון', 90: 'בשלושת החודשים האחרונים' }[s.range],
      stats: ev.length ? [['הצליחו', win.length + ' מתוך ' + ev.length], ['רווח ממוצע', iso(avg(win))], ['הפסד ממוצע', iso(avg(los))]].map(([n, v]) => ({ n, v })) : [], gNote: ev.length ? 'הנקודות הן העסקאות הגדולות. מעבר על הגרף מראה את כולן.' : 'לא נסגרו עסקאות בתקופה הזאת.',
      ranges: [[7, 'שבוע'], [30, 'חודש'], [90, '3 חודשים'], [0, 'מההתחלה']].map(([q, name]) => ({ name, on: s.range === q, w: s.range === q ? 700 : 500, line: s.range === q ? RED : 'transparent', go: () => this.setState({ range: q, g: null }) })) };
  }
  renderVals() {
    this.D = this.data(); const { T, RISK } = this.D, st = this.state; if (!T.length) return this.empty(); const best = T.findIndex((t) => t.p === Math.max(...T.map((q) => q.p))), s = { ...st, i: Math.min(T.length - 1, st.i ?? (st.only ? T.findLastIndex((t) => t.t === st.only) : best)) }; if (s.i < 0) s.i = best;
    const HI = Math.max(RISK, ...T.map((q) => q.p)) * 1.08, LO = Math.min(-RISK * 1.3, ...T.map((q) => q.p)) * 1.12, Y = (v) => (HI - v) / (HI - LO) * 100, over = (q) => q.p < -RISK * 1.025, big = Math.max(...T.map((q) => q.p)) * 0.33;
    const t = T[s.i], go = (i) => this.setState({ i: Math.max(0, Math.min(T.length - 1, i)) });
    const ends = [...new Set(t.x.map((x) => day(x[0])))], act = t.s ? 'מכרת בשורט' : 'קנית', out = t.s ? 'קנית בחזרה' : 'מכרת';
    const F = { all: () => true, win: (q) => q.p > 0, loss: (q) => q.p <= 0, why: (q) => !q.w }, list = T.map((q, i) => ({ ...q, i })).filter((q) => (!s.only || q.t === s.only) && F[s.tab](q)).reverse();
    return { ...this.graph(), zero: pctS(Y(0)), riskY: pctS(Y(-RISK)), cur: s.i, slide: (e) => go(+e.target.value),
      move: (e) => { if (e.pointerType === 'touch' && e.type === 'pointermove') return; const b = e.currentTarget.getBoundingClientRect(); const i = Math.floor((e.clientX - b.left) / b.width * T.length); if (i !== this.state.i) go(i); },
      prev: () => go(s.i - 1), next: () => go(s.i + 1),
      bars: T.map((q, i) => { const near = i && T[i - 1].p >= big && T[i - 1].p > q.p; const up = q.p > 0, ov = over(q); return { bg: i === s.i ? '#F1E3E5' : 'transparent', c: up ? '#0F9D58' : '#E0364A', top: pctS(up ? Y(q.p) : Y(0)), h: pctS(up ? Y(0) - Y(q.p) : Y(ov ? -RISK : q.p) - Y(0)), top2: pctS(Y(-RISK)), h2: ov ? pctS(Y(q.p) - Y(-RISK)) : '0%', label: q.p > 0 && q.p >= big && !near ? sg(q.p) : '' }; }),
      months: [...new Set(T.map((q) => q.d.slice(0, 7)))].map((k) => ({ name: MONTHS[+k.slice(5) - 1], i: T.findIndex((q) => q.d.startsWith(k)) })).filter((m) => m.i > 0).map((m) => ({ name: m.name, x: pctS(m.i / T.length * 100), tr: m.i > T.length * 0.9 ? 'translateX(-55%)' : 'none' })),
      last: T.length - 1, riskT: '−' + usd(RISK), only: s.only, clear: () => { Shell.to('/trades'); }, open: Calc.opened().map((o) => { const l = Calc.live(o); return { t: o.t, href: '#/trade/' + o.id, line: cnt(o.left) + ' מניות, נכנסת ב-' + iso(f2(o.e)), p: l.px ? sg(l.pnl) || '$0' : '', c: l.pnl >= 0 ? GREEN : RED }; }), noOpen: !Calc.opened().length,
      plans: Store.list(K.plans).filter((p) => !p.convertedTo).map((p) => ({ t: p.ticker || 'בלי שם', href: '#/plan/' + p.id, line: 'תכנון' + (p.entryDate ? ' ל-' + day(p.entryDate) : '') })), noPlan: !Store.list(K.plans).some((p) => !p.convertedTo),
      ...this.wait(),
      sel: { href: '#/trade/' + t.id, t: t.t, p: sg(t.p), c: t.p > 0 ? GREEN : RED, aria: t.t + ', ' + day(t.d) + ', ' + sg(t.p), why: t.w || 'לא כתבת למה נכנסת.',
        line: act + ' ' + cnt(t.q) + ' ב-\u2066' + f2(t.e) + '\u2069 ב-' + day(t.d) + '. ' + (t.h < 0 ? 'יום הסגירה לא נשמר.' : t.h === 0 ? out + ' באותו יום.' : out + ' ב-' + ends.join(' וב-') + '.') + (over(t) ? ' ההפסד עבר את הסיכון ב-\u2066' + usd(-t.p - RISK) + '\u2069.' : '') },
      tabs: [['all', 'הכול'], ['win', 'הצליחו'], ['loss', 'הפסידו'], ['why', 'בלי סיבה']].map(([k, name]) => ({ name, n: T.filter((q) => (!s.only || q.t === s.only) && F[k](q)).length, on: s.tab === k, w: s.tab === k ? 700 : 500, line: s.tab === k ? RED : 'transparent', go: () => this.setState({ tab: k, all: false }) })),
      rows: (s.all ? list : list.slice(0, 8)).map((q) => ({ t: q.t, d: day(q.d), p: sg(q.p), c: q.p > 0 ? GREEN : RED, w: q.w || 'בלי סיבה', wc: q.w ? INK : GREY, on: q.i === s.i, bg: q.i === s.i ? '#F6EFF0' : 'transparent', go: () => go(q.i) })),
      more: !s.all && list.length > 8 ? 'כל ' + list.length + ' העסקאות' : '', all: () => this.setState({ all: true }) };
  }
  wait() { const w = Sync.stories(); return { waitT: w.length ? w.map((x) => x.t).slice(0, 4).join(', ') : '', waitN: w.length === 1 ? 'מחכה לאישור' : w.length ? w.length + ' מניות מחכות לאישור' : 'לעבור על מה שקרה ב-IBKR' }; }
  empty() { const f = () => {}; return { ...this.graph(), ...this.wait(), bars: [], rows: [], tabs: [], months: [], noTrades: true, noOpen: !Calc.opened().length, noPlan: true, sel: { t: '', line: 'עוד אין עסקאות שנסגרו.', why: '', p: '' }, zero: '50%', riskY: '80%', riskT: '', cur: 0, last: 0, slide: f, move: f, prev: f, next: f }; }
}
