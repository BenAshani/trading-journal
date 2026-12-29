// calc.js — כל החישובים, במקום אחד. קוראים מ-Store ולא משנים כלום.
const Calc = {
  m: {}, reset() { this.m = {}; }, memo(k, f) { return k in this.m ? this.m[k] : (this.m[k] = f()); },
  left: (h) => h.remainingQty ?? h.qty,
  isOpen: (t) => t.status !== 'closed' && t.status !== 'סגורה',
  risk: () => Store.num(K.risk, 200) || 200,
  words: (s) => String(s || '').replace(/\s+/g, ' ').trim(),

  // ── סווינג: כל עסקה בצורה אחידה, מהישנה לחדשה ──
  trades() { return this.memo('trades', () => Store.list(K.trades).map((r) => this.trade(r)).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))); },
  trade(r) {
    const s = r.dir === 'Short' ? 1 : 0, sign = s ? -1 : 1, open = this.isOpen(r), re = (r.realizations || []).filter((x) => x.qty > 0);
    let known = true, x = re.map((q) => ({ d: q.date, q: q.qty, px: +q.price, pnl: +q.pnl || 0 }));
    const p = open ? x.reduce((a, q) => a + q.pnl, 0) : r.pnl ?? x.reduce((a, q) => a + q.pnl, 0);
    if (!open && !x.length) { known = false; x = [{ d: r.exitDate || r.date, q: r.qty, px: r.exit ?? +(r.entry + sign * (p + (r.fee || 0)) / r.qty).toFixed(3), pnl: p }]; if (r.exitDate) known = true; }
    // העמלה שלא נרשמה במכירות עצמן נזקפת למכירה האחרונה, כדי שהסכום יהיה הרווח הסופי
    if (!open && x.length) x.at(-1).pnl += p - x.reduce((a, q) => a + q.pnl, 0);
    // סטופ שהוזז לרווח אינו הסטופ של הכניסה
    const sl = r.sl && (r.sl >= r.entry) === !!s ? +r.sl : null, end = x.length ? x.map((q) => q.d).sort().at(-1) : null;
    const same = {}; x.forEach((q) => { const k = q.d + '|' + q.px.toFixed(2); (same[k] ||= [q.d, 0, q.px])[1] += q.q; });
    return { id: String(r.id), r, t: r.ticker, s, d: r.date, e: +r.entry, q: +r.qty, left: open ? this.left(r) : 0, sl, stop: r.sl ? +r.sl : null, p: +p || 0, g: String(r.grade || ''), x: Object.values(same), parts: x, open, known, end, h: known && end ? Math.max(0, gapDays(r.date, end)) : -1, w: this.words(r.reason), c: [this.words(r.scenario), String(r.notes || '').replace(/בנק הערות:\s*/, '').split('\n').map((x) => x.trim()).filter(Boolean).join('. ').replace(/([.:])\. /g, '$1 ')].filter(Boolean).join(' ') };
  },
  closed() { return this.memo('closed', () => this.trades().filter((t) => !t.open)); },
  opened() { return this.memo('opened', () => this.trades().filter((t) => t.open)); },
  live(t) { const px = Market.price(t.t); return px ? { px, pnl: (px - t.e) * (t.s ? -1 : 1) * t.left } : { px: null, pnl: 0 }; },
  swingCash() {
    const c = Store.get(K.ibCash), cfg = Store.get(K.ibCfg, {}) || {}, by = c?.byAccount; if (!by) return null;
    const accs = Object.keys(by), pick = cfg.cashAccounts?.trades, map = cfg.accountDest || {}, mine = accs.filter((a) => map[a] === 'trades'), other = accs.filter((a) => map[a] === 'port' || cfg.cashAccounts?.port === a);
    if (pick && pick in by) return by[pick]; if (mine.length) return mine.reduce((a, k) => a + by[k], 0);
    if (accs.length === 1) return by[accs[0]]; if (accs.length === 2 && other.length === 1) return by[accs.find((a) => a !== other[0])]; return null;
  },
  swingValue() { return (this.swingCash() ?? Store.num(K.swingBase)) + this.opened().reduce((a, t) => a + (t.s ? -1 : 1) * t.left * (Market.price(t.t) || t.e), 0); },
  swingBase() { return Store.num(K.swingBase) || Math.max(1, this.swingValue()); },

  // ── השקעות ──
  portKey: (who) => (who === 'dad' ? K.portDad : K.port),
  cash: (who) => Store.num(who === 'dad' ? K.cashDad : K.cash),
  holdings(who = 'me') { return this.memo('h' + who, () => Store.list(this.portKey(who))); },
  lots(h) {
    const l = (h.buys || []).filter((b) => b.qty > 0).map((b) => [b.date, +b.price, +b.qty]), n = h.qty - l.reduce((a, b) => a + b[2], 0);
    if (n > 0.01) l.push([h.date, Math.max(0, (h.avgCost * h.qty - l.reduce((a, b) => a + b[1] * b[2], 0)) / n), n]);
    return l.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  },
  flows(who) { return this.memo('f' + who, () => this.holdings(who).flatMap((h) => [...this.lots(h).map(([d, px, q]) => ({ d, t: h.ticker, q, px })), ...(h.sales || []).map((s) => ({ d: s.date, t: h.ticker, q: -s.qty, px: +s.price }))]).filter((f) => f.d).sort((a, b) => (a.d < b.d ? -1 : 1))); },
  now(h) { return Market.price(h.ticker) || Market.hist[h.ticker]?.at(-1)?.[1] || h.avgCost; },
  invValue(who) { return this.holdings(who).reduce((a, h) => a + this.left(h) * this.now(h), 0) + this.cash(who); },
  // מחיר ביום עבר: סגירה אמיתית, ואם אין אז קו ישר בין המחירים שידועים מהקניות והמכירות
  past(who, t, d) {
    const c = Market.close(t, d); if (c) return c;
    const a = this.memo('a' + who + t, () => { const h = this.holdings(who).find((x) => x.ticker === t), l = this.flows(who).filter((f) => f.t === t).map((f) => [f.d, f.px]); if (h) l.push([today(), this.now(h)]); return l; });
    if (!a.length) return 0; if (d <= a[0][0]) return a[0][1]; for (let i = 1; i < a.length; i++) if (d <= a[i][0]) { const g = gapDays(a[i - 1][0], a[i][0]) || 1; return a[i - 1][1] + (a[i][1] - a[i - 1][1]) * gapDays(a[i - 1][0], d) / g; } return a.at(-1)[1];
  },
  // רווח מצטבר לכל יום. only = מניה אחת
  gains(who, days, only) {
    return this.memo('g' + who + (only || '') + days.length, () => {
      const fl = this.flows(who).filter((f) => !only || f.t === only), held = {}; let i = 0, net = 0;
      return days.map((d, k) => { while (i < fl.length && fl[i].d <= d) { const f = fl[i++]; held[f.t] = (held[f.t] || 0) + f.q; net -= f.q * f.px; }
        let v = net; for (const t in held) if (Math.abs(held[t]) > 1e-6) { const h = k === days.length - 1 && this.holdings(who).find((x) => x.ticker === t); v += held[t] * (h ? this.now(h) : this.past(who, t, d)); } return v; });
    });
  },
  bought(who, only) { return this.flows(who).filter((f) => f.q > 0 && (!only || f.t === only)).reduce((a, f) => a + f.q * f.px, 0); },

  // ── כל המכירות: [תאריך, מניה, כמות, מחיר, רווח, מקור, תאריך פתיחה, קניות, ידוע] ──
  sales() {
    return this.memo('sales', () => {
      const out = [];
      this.trades().forEach((t) => t.parts.forEach((q) => out.push({ d: q.d, t: t.t, q: q.q, px: q.px, p: q.pnl, src: 'sw', s: t.s, lots: (t.r.buys?.length ? t.r.buys : [{ date: t.d, price: t.e, qty: t.q }]), known: t.known })));
      this.holdings('me').forEach((h) => (h.sales || []).forEach((q) => out.push({ d: q.date, t: h.ticker, q: q.qty, px: +q.price, p: +q.pnl || 0, src: 'inv', s: 0, lots: this.lots(h).map(([date, price, qty]) => ({ date, price, qty })), known: true })));
      return out.filter((x) => x.d).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
    });
  },
  days(who = 'me') { return this.memo('d' + who, () => { const first = [...this.flows(who).map((f) => f.d), ...(who === 'me' ? this.trades().map((t) => t.d) : [])].sort()[0] || addDays(today(), -30), n = Math.max(7, gapDays(first, today())), from = addDays(today(), -n); return Array.from({ length: n + 1 }, (_, i) => addDays(from, i)); }); },
  swingGains() { return this.memo('sg', () => { const days = this.days(), by = {}; this.trades().forEach((t) => t.parts.forEach((q) => { by[q.d] = (by[q.d] || 0) + q.pnl; })); let v = 0; const a = days.map((d) => (v += by[d] || 0)); a[a.length - 1] += this.opened().reduce((s, t) => s + this.live(t).pnl, 0); return a; }); },

  // ── מול S&P 500: אותו כסף, באותם ימים ──
  versus(who = 'me') {
    const h = Market.hist.VOO; if (!h?.length || !this.flows(who).length) return null; let units = 0, net = 0;
    this.flows(who).forEach((f) => { const amt = f.q * f.px; units += amt / (Market.close('VOO', f.d) || h[0][1]); net -= amt; });
    return { sp: units * h.at(-1)[1] + net, me: this.gains(who, this.days(who)).at(-1) };
  },

  // ── מס: העלות בשער של יום הקנייה, התמורה בשער של יום המכירה ──
  tax(x) {
    const r = Market.rate(x.d), cost = x.s ? x.q * x.px : x.q * x.px - x.p, got = x.s ? cost + x.p : x.q * x.px, use = x.lots.filter((l) => l.date <= x.d), L = use.length ? use : x.lots; let u = 0, i = 0;
    for (const l of L) { const q = Market.rate(l.date); if (q === null) return null; u += l.price * l.qty; i += l.price * l.qty * q; }
    const b = u ? i / u : null; if (r === null || b === null) return null;
    return { rate: r, ils: x.s ? got * b - cost * r : got * r - cost * b };
  },

  // ── מחקר ──
  companies() { return this.memo('co', () => Store.list(K.research).map((c) => { const f = c.fields || {}, has = (k) => plain(f[k]).length > 1; return { c, t: (c.symbol || '').toUpperCase(), segs: [has('whoIs'), has('businessModel') || has('howEarns'), has('competitors'), has('partners'), has('thesis'), has('bearCase'), has('triggers')] }; })); },
  company(t) { return this.companies().find((x) => x.t === t); },
  held(t) { return this.holdings('me').some((h) => h.ticker === t && this.left(h) > 0); },
  allTickers() { return [...new Set([...this.holdings('me'), ...this.holdings('dad')].filter((h) => this.left(h) > 0).map((h) => h.ticker).concat(this.opened().map((t) => t.t)))]; },
};
