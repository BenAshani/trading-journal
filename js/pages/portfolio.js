// portfolio.js — התיק: שווי, ביצועים, ומה שמחכה לטיפול
const PN = 160;
class PortfolioPage extends UI.View {
  constructor(p) { super(p); this.who = p.who || 'me'; this.dad = this.who === 'dad'; this.state = { key: this.dad ? 'inv' : 'all', gone: false, stock: null, range: 0, i: null, set: false, all: false, pct: false, skip: [] }; this.now = null; this.raf = 0;
    this.plot = (el) => { this.pl = el; }; this.svg = (el) => { this.sv = el; }; }
  componentDidMount() { this.draw(true); }
  componentDidUpdate() { this.draw(); }
  componentWillUnmount() { cancelAnimationFrame(this.raf); }
  // דוגם את הסדרה ל-160 נקודות. בטווח חלקי הרווח נמדד מתחילת הטווח
  data() {
    const days = Calc.days(this.who), n = days.length, key = this.state.stock, inv = Calc.gains(this.who, days), sw = this.dad ? inv.map(() => 0) : Calc.swingGains();
    const S = { inv, sw, all: inv.map((v, i) => v + sw[i]) }, base = { inv: Calc.bought(this.who) || 1, sw: Calc.swingBase() }; base.all = base.inv + base.sw;
    if (key) { S[key] = Calc.gains(this.who, days, key); base[key] = Calc.bought(this.who, key) || 1; }
    const val = { inv: Calc.invValue(this.who), sw: this.dad ? 0 : Calc.swingValue() }; val.all = val.inv + val.sw;
    const at = (d) => Math.max(0, gapDays(days[0], d)), from = this.dad ? this.dadSales() : Calc.sales(), ev = { inv: from.filter((x) => x.src === 'inv').map((x) => [at(x.d), x.t, x.p]), sw: from.filter((x) => x.src === 'sw').map((x) => [at(x.d), x.t, x.p]) }; ev.all = [...ev.inv, ...ev.sw];
    return { SERIES: S, BASE: base, VAL: val, EVENTS: ev, DAYS: n, DAY0: ms(days[0]) };
  }
  dadSales() { return Calc.holdings('dad').flatMap((h) => (h.sales || []).map((q) => ({ d: q.date, t: h.ticker, p: +q.pnl || 0, src: 'inv' }))); }
  // הסווינג לפי מניה: [מניה, עסקאות, הצליחו, רווח]
  swing() { const by = {}; Calc.closed().forEach((t) => { const o = (by[t.t] ||= [t.t, 0, 0, 0]); o[1]++; if (t.p > 0) o[2]++; o[3] += t.p; }); return Object.values(by).sort((a, b) => b[3] - a[3]); }
  // מה נשאר פתוח: החזקות בלי ניתוח, ניתוחים שנעצרו, ניתוחים ישנים
  tasks() {
    const o = [], go = (h) => () => { Shell.to(h); }, bare = this.dad ? [] : Calc.holdings('me').filter((h) => Calc.left(h) > 0 && !/^(QQQ|SPY|VOO|VUG|VTI)$/.test(h.ticker) && !(Calc.company(h.ticker)?.segs.some(Boolean))).map((h) => h.ticker);
    if (this.dad) return o;
    const wait = Sync.stories(); if (wait.length) o.push([wait.map((x) => x.t).slice(0, 3).join(', '), 'קרה ב-IBKR ומחכה לאישור שלך.', 'לעבור ולאשר', go('/ibkr')]);
    Calc.opened().filter((t) => !t.w).forEach((t) => o.push([t.t, 'עסקה פתוחה בלי סיבה.', 'לכתוב למה', go('/trade/' + t.id)]));
    if (bare.length) o.push([bare.length > 1 ? bare.slice(0, -1).join(', ') + ' ו-' + bare.at(-1) : bare[0], 'בתיק, ועדיין בלי ניתוח.', 'לנתח את ' + bare[0], go('/research/' + bare[0])]);
    Calc.companies().filter((x) => !bare.includes(x.t)).forEach((x) => { const n = x.segs.filter(Boolean).length, d = x.c.updatedAt ? ymd(x.c.updatedAt) : '', old = d ? gapDays(d, today()) : 0;
      if (n && n < 4 && !x.segs[4] && old < 60) o.push([x.t, 'נעצר ב-' + dayY(d) + ', לפני הטזה.', 'להמשיך', go('/research/' + x.t)]); else if (n && old > 90 && Calc.held(x.t)) o.push([x.t, 'הניתוח מ-' + dayY(d) + ', לפני יותר משלושה חודשים.', 'לעדכן', go('/research/' + x.t)]); else if (!n && old > 14) o.push([x.t, 'נפתח ב-' + dayY(d) + ' ונשאר ריק.', 'להתחיל', go('/research/' + x.t)]); });
    return o;
  }
  view(s = this.state) {
    const { SERIES, DAYS } = this.D = this.data();
    const key = s.stock || s.key, a = SERIES[key], from = s.range ? DAYS - 1 - s.range : s.stock ? Math.max(0, a.findIndex((n) => n !== 0) - 2) : 0, zero = s.range ? a[from] : 0, y = [], day = [];
    for (let i = 0; i < PN; i++) { const d = from + (DAYS - 1 - from) * i / (PN - 1), f = Math.floor(d), g = Math.min(DAYS - 1, f + 1); day.push(Math.round(d)); y.push(a[f] + (a[g] - a[f]) * (d - f) - zero); }
    const hi = Math.max(0, ...y), lo = Math.min(0, ...y), sp = hi - lo || 1, Y = (v) => 40 + (hi - v) / sp * 244;
    return { key, from, y, day, py: y.map(Y), z: Y(0), Y };
  }
  draw(first) {
    const v = this.view(), id = v.key + this.state.range + ':' + v.y[PN - 1].toFixed(2); if (id === this.id || !this.sv) return; this.id = id;
    const to = [...v.py, v.z], from = this.now || to, t0 = performance.now(), calm = first || !this.now || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const put = (k) => { const c = to.map((b, i) => from[i] + (b - from[i]) * k); this.now = c;
      const pts = c.slice(0, PN).map((b, i) => (i / (PN - 1) * 1440).toFixed(1) + ' ' + b.toFixed(1)), q = (n) => this.sv.querySelector('[data-' + n + ']');
      q('line').setAttribute('d', 'M' + pts.join('L')); const fl = this.pl?.querySelector('[data-fill]'); if (fl) fl.style.clipPath = 'polygon(' + c.slice(0, PN).map((b, i) => (i / (PN - 1) * 100).toFixed(2) + '% ' + b.toFixed(1) + 'px').join() + ',100% ' + c[PN] + 'px,0 ' + c[PN] + 'px)', fl.style.background = 'linear-gradient(#0F9D58 ' + c[PN] + 'px, #E0364A ' + c[PN] + 'px)'; this.sv.querySelectorAll('[data-stop]').forEach((q2) => q2.setAttribute('offset', c[PN] / 300)); };
    cancelAnimationFrame(this.raf); if (calm) return put(1);
    const step = (t) => { const k = Math.min(1, Math.max(0, (t - t0) / 420)); put(1 - Math.pow(1 - k, 3)); if (k < 1) this.raf = requestAnimationFrame(step); }; this.raf = requestAnimationFrame(step);
  }
  renderVals() {
    const s = this.state, v = this.view(), i = s.i ?? PN - 1, live = s.i !== null, { SERIES, BASE, VAL, EVENTS, DAYS, DAY0 } = this.D, who = this.who;
    const usd = (n) => '$' + Math.abs(Math.round(n)).toLocaleString('en-US'), sg = (n) => (Math.round(n) === 0 ? '' : n > 0 ? '+' : '−') + usd(n), f2 = (n) => '$' + n.toFixed(2);
    const pc = (n) => (n >= 0 ? '+' : '−') + Math.abs(n).toFixed(1) + '%', date = (d) => new Date(DAY0 + d * 864e5), short = (d) => date(d).getUTCDate() + '.' + (date(d).getUTCMonth() + 1);
    const val = (n, k = v.key) => s.pct ? pc(n / BASE[k] * 100) : sg(n);
    const worth = !s.pct && !s.stock, off = VAL[v.key] - v.y[PN - 1], at$ = (n) => worth ? usd(off + n) : val(n);
    const inWin = (EVENTS[v.key] || EVENTS.inv.filter((e) => e[1] === v.key)).filter((e) => e[0] >= v.from), at = (d) => Math.round((d - v.from) / (DAYS - 1 - v.from) * (PN - 1));
    const near = live ? inWin.filter((e) => Math.abs(at(e[0]) - i) <= 1) : [];
    const x = (k) => (k / (PN - 1) * 100).toFixed(2) + '%';
    const sorted = Calc.holdings(who).filter((h) => Calc.left(h) > 0).map((h) => ({ h, t: h.ticker, name: companyName(h.ticker), q: Calc.left(h), avg: h.avgCost, price: Calc.now(h), why: h.notes || 'עוד לא כתבת למה קנית.', p: (Calc.now(h) / h.avgCost - 1) * 100 })).sort((a, b) => b.p - a.p);
    const sw = s.key === 'sw', pick = (t) => () => this.setState({ stock: s.stock === t ? null : t, i: null });
    let list = sw ? this.swing().map(([t, n, w, pnl], k) => ({ t, name: '', place: k + 1, a: n, b: w + '/' + n, c: sg(pnl), up: pnl >= 0, ink: pnl >= 0 ? '#0A7F46' : '#C4122A', rowBg: '#FFFFFF', on: false, open: false, pick: () => { Shell.to('/trades/' + t); } }))
      : sorted.map((r, k) => { const on = s.stock === r.t, up = r.p >= 0; return { t: r.t, name: r.name, why: r.why, place: k + 1, qty: cnt(r.q), buy: () => Act.buyMore(who, r.h.id), sell: () => Act.sellHolding(who, r.h.id), edit: () => Act.holding(who, r.h.id), href: '#/research/' + r.t, avg: f2(r.avg), price: f2(r.price), a: usd(r.q * r.price), b: sg(r.q * (r.price - r.avg)), c: pc(r.p), up, on, open: on, ink: up ? '#0A7F46' : '#C4122A', rowBg: on ? '#F6EFF0' : '#FFFFFF', pick: pick(r.t) }; });
    const full = list.length; if (sw && !s.all) list = [...list.slice(0, 3), ...list.slice(-3)];
    const opt = (name, on, go) => ({ name, on, go, bg: on ? '#16090C' : 'transparent', w: on ? 700 : 500 });
    const red = '#C4122A', ink = '#16090C', open = sorted.find((r) => r.t === s.stock);
    const months = []; for (let d = v.from; d < DAYS; d++) if (s.range === 7 || (s.range === 30 ? (DAYS - 1 - d) % 7 === 0 : date(d).getUTCDate() === 1)) { const k = (d - v.from) / (DAYS - 1 - v.from) * (PN - 1); if (k > 5 && k < PN - 6) months.push({ x: x(k), name: s.range === 7 || s.range === 30 ? short(d) : date(d).toLocaleDateString('he-IL', { month: 'long', timeZone: 'UTC' }) }); }
    const noPx = s.key === 'sw' ? [] : sorted.filter((r) => !Market.price(r.t)).map((r) => r.t);
    return {
      plot: this.plot, svg: this.svg, months, 
      big: open ? usd(open.q * open.price) : usd(live ? off + v.y[i] : VAL[v.key]), bigLabel: open ? open.t + ', שווה היום' : ({ all: 'כל התיק', inv: this.dad ? 'התיק של אבא' : 'תיק ההשקעות', sw: 'חשבון הסווינג' })[v.key] + (live ? '' : ' היום'),
      units: [['סכום', false], ['אחוזים', true]].map(([name, p]) => ({ ...opt(name, s.pct === p, () => this.setState({ pct: p })), c: s.pct === p ? '#FFFFFF' : ink })),
      perf: val(v.y[i]), perfPct: s.pct ? sg(v.y[i]) || '$0' : pc(v.y[i] / BASE[v.key] * 100), perfLabel: live ? 'עד ' + date(v.day[i]).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', timeZone: 'UTC' }) : { 0: open ? 'מאז שקנית, כולל מה שמכרת' : '\u00a0', 7: 'בשבוע האחרון', 30: 'בחודש האחרון', 90: 'בשלושת החודשים האחרונים' }[s.range],
      note: noPx.length ? 'אין כרגע מחיר עדכני ל-' + noPx.join(', ') : open ? open.name : s.key === 'sw' ? (inWin.length ? 'הצליחו ' + inWin.filter((e) => e[2] > 0).length + ' מתוך ' + inWin.length + ' עסקאות, ' + Math.round(inWin.filter((e) => e[2] > 0).length / inWin.length * 100) + '%' : 'לא היו עסקאות סווינג בתקופה הזאת') : s.pct ? 'תשואה' : open ? 'רווח והפסד' : 'שווי התיק',
      grid: (() => { if (worth) { const lo = off + Math.min(0, ...v.y), hi = off + Math.max(0, ...v.y), sp = hi - lo, o = [{ y: v.Y(0).toFixed(1) + 'px', t: sp < 1 ? usd(off) : '', h: '2px', c: '#16090C' }]; if (sp < 1) return o; const st = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000].find((q) => sp / q <= 4.5) || 5000; for (let q = Math.ceil(lo / st) * st; q <= hi + 0.01; q += st) o.push({ y: v.Y(q - off).toFixed(1) + 'px', t: usd(q), h: '1px', c: '#E6DCDE' }); return o; } const K = s.pct ? 100 / BASE[v.key] : 1, lo = Math.min(0, ...v.y) * K, hi = Math.max(0, ...v.y) * K, sp = hi - lo || 1, st = [...(s.pct ? [0.1, 0.2, 0.5] : []), 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000].find((q) => sp / q <= 4.5) || 5000, o = []; for (let q = Math.ceil(lo / st) * st; q <= hi + 0.01; q += st) { const z = Math.abs(q) < st / 2; o.push({ y: v.Y(q / K).toFixed(1) + 'px', t: z ? (s.pct ? '0%' : '$0') : (q > 0 ? '+' : '−') + (s.pct ? Math.abs(q).toFixed(st < 1 ? 1 : 0) + '%' : usd(q)), h: z ? '2px' : '1px', c: z ? '#16090C' : '#E6DCDE' }); } return o; })(),
      seg1: (this.dad ? ['inv'] : ['all', 'inv', 'sw']).map((k) => { const a = SERIES[k], on = s.key === k && !s.stock; return { ...opt({ all: 'כל התיק', inv: 'השקעות', sw: 'סווינג' }[k], on, () => this.setState({ key: k, stock: null, i: null, all: false })), v: s.pct ? val(a[DAYS - 1] - (s.range ? a[DAYS - 1 - s.range] : 0), k) : usd(VAL[k]) }; }),
      seg2: [[7, 'שבוע'], [30, 'חודש'], [90, '3 חודשים'], [0, 'מההתחלה']].map(([r, n]) => ({ ...opt(n, s.range === r, () => this.setState({ range: r, i: null })), line: s.range === r ? red : 'transparent' })),
      tasks: this.tasks().filter((k) => !s.skip.includes(k[0])).slice(0, 3).map(([head, why, act, go]) => ({ head, why, act, go, later: () => this.setState({ skip: [...s.skip, head] }) })),
      dots: inWin.slice().sort((p1, p2) => Math.abs(p2[2]) - Math.abs(p1[2])).reduce((o, e) => { const far = Math.max(9, Math.ceil(30 / (this.pl?.clientWidth || 600) * PN)); if (near.includes(e) || (o.length < 7 && o.every((q) => Math.abs(at(q[0]) - at(e[0])) >= far))) o.push(e); return o; }, []).map((e) => { const k = Math.max(0, Math.min(PN - 1, at(e[0]))), hot = near.includes(e); return { x: x(k), y: v.py[k].toFixed(1) + 'px', c: e[2] >= 0 ? '#0A7F46' : red, d: hot ? '17px' : '11px', o: 1 }; }),
      peak: (() => { const b = v.y.indexOf(Math.max(...v.y)); return live || v.y[b] < 1 || b > PN - 4 ? null : { x: x(b), y: (v.py[b] - 12).toFixed(1) + 'px', t: at$(v.y[b]), s: b < PN * 0.12 ? '0%' : b > PN * 0.88 ? '-100%' : '-50%' }; })(),
      dotNote: inWin.length > 7 ? 'הנקודות הן המכירות הגדולות. העבר אצבע או עכבר על הגרף כדי לראות את כולן.' : inWin.length ? 'כל נקודה היא מכירה.' : '',
      cur: { x: x(i), y: v.py[i].toFixed(1) + 'px', o: live ? 0.9 : 0 }, curVal: i, curText: short(v.day[i]) + ', ' + at$(v.y[i]),
      tip: near.length ? near.slice(0, 2).map((e) => 'מכרת ' + e[1] + ': \u2066' + sg(e[2]) + '\u2069').join(' · ') : '', tipShift: i > PN * 0.8 ? '-100%' : i < PN * 0.2 ? '0%' : '-50%',
      move: (e) => { const b = this.pl.getBoundingClientRect(), k = Math.max(0, Math.min(PN - 1, Math.round((e.clientX - b.left) / b.width * (PN - 1)))); if (k !== this.state.i) this.setState({ i: k }); },
      leave: () => this.setState({ i: null }), slide: (e) => this.setState({ i: +e.target.value }),
      ups: list.filter((r) => r.up), downs: list.filter((r) => !r.up), more: sw && !s.all ? 'כל ' + full + ' המניות' : '', showAll: () => this.setState({ all: true }),
      cash: usd(Calc.cash(who)), cashEdit: this.dad ? () => Act.cash('dad') : null, add: () => Act.holding(who), noAdd: sw, isEmpty: !sw && !list.length, hasDowns: list.some((r) => !r.up), hasTasks: this.tasks().some((k) => !s.skip.includes(k[0])), noTasks: !this.tasks().some((k) => !s.skip.includes(k[0])),
      goneT: sw ? '' : (() => { const g = Calc.holdings(who).filter((h) => (h.sales || []).length); return g.length ? (s.gone ? 'להסתיר את מה שמכרת' : 'מה שכבר מכרת') : ''; })(), flipGone: () => this.setState({ gone: !s.gone }),
      gone: s.gone && !sw ? Calc.holdings(who).flatMap((h) => (h.sales || []).map((q, k) => ({ d: dayY(q.date), iso: q.date, t: h.ticker, q: cnt(q.qty) + ' מניות ב-' + iso(f2(q.price)), p: sg(q.pnl), c: q.pnl >= 0 ? GREEN : RED, go: () => Act.sale(who, h.id, k) }))).sort((a, b) => (a.iso < b.iso ? 1 : -1)) : [],
      colsLabel: sw ? 'עסקאות הסווינג לפי מניה' : 'המניות שלי', colA: sw ? 'עסקאות' : 'שווה היום', colB: sw ? 'הצליחו' : 'רווח', colC: sw ? 'רווח' : 'מאז הקנייה',
    };
  }
}
