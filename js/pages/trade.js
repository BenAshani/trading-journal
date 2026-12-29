// trade.js — עסקה אחת. השטח הוא הרווח: רוחב כמות, גובה רווח למניה
class TradePage extends UI.View {
  constructor(p) { super(p); this.state = { draft: '', sell: null, px: null }; }
  renderVals() {
    const s = this.state, t = Calc.trades().find((x) => x.id === this.props.id); if (!t) return { gone: true, t: { t: '' } };
    const open = t.open, T = Calc.closed(), i = T.findIndex((x) => x.id === t.id), sign = t.s ? -1 : 1, go = (n) => { Shell.to('/trade/' + T[(n + T.length) % T.length].id); };
    const pxT = s.px ?? String((Market.price(t.t) || t.e).toFixed(2)), px = Math.max(0, parseFloat(pxT) || 0), sold = Math.min(t.left, s.sell ?? Math.ceil(t.left / 2));
    const ex = open ? [...t.x.map((x) => [...x, 2]), sold && ['', sold, px, 1], t.left - sold > 0 && ['', t.left - sold, px, 0]].filter(Boolean) : t.x.map((x) => [...x, 1]);
    const mv = ex.map((x) => (x[2] - t.e) * sign), rk = t.sl ? Math.abs(t.e - t.sl) : 0;
    let hi = Math.max(0, ...mv), lo = Math.min(0, -rk, ...mv); const sp = hi - lo || 1; hi += sp * (hi ? 0.04 : 0.3); lo -= sp * (Math.min(...mv) < 0 ? 0.04 : 0.1);
    const Y = (v) => (hi - v) / (hi - lo) * 100, pc = (n) => n.toFixed(2) + '%', tot = ex.reduce((a, x) => a + x[1], 0); let run = 0;
    const blocks = ex.map((x, k) => { const m = mv[k], w = x[1] / tot * 100, h = Math.abs(Y(m) - Y(0)), up = m >= 0, b = { x: pc(run), w: pc(w), y: pc(up ? Y(m) : Y(0)), h: pc(h) }; run += w; const thin = h < 26, v = sg(m * x[1]);
      return { ...b, c: x[3] ? (up ? '#0F7D47' : RED) : up ? '#CDEBDB' : '#F7D5DA', ink: thin || !x[3] ? INK : '#FFFFFF', ty: thin ? (up ? '-8px' : 'calc(100% + 8px)') : !up && rk && rk < -m ? pc((rk / -m < 0.55 ? 1 + rk / -m : rk / -m) * 50) : '50%', ts: thin ? (up ? '-100%' : '0') : '-50%', v: w < 11 ? '' : v, n: w < 14 ? '' : open && x[3] !== 2 ? (x[3] ? cnt(x[1]) + ' מניות למכירה' : cnt(x[1]) + ' נשארות') : cnt(x[1]) + ' מניות, ' + day(x[0]) }; });
    const raw = [[t.e, t.s ? 'מכירה' : 'קנייה', 0], ...(rk ? [[t.sl, 'סטופ', -rk]] : []), ...(open ? [[px, 'עכשיו', (px - t.e) * sign]] : t.x.map((x, k) => [x[2], t.s ? 'קנייה חזרה' : 'מכירה', mv[k]]))].sort((a, b) => b[2] - a[2]); let last = -99;
    const prices = raw.filter((q, k) => raw.findIndex((r) => r[0].toFixed(2) === q[0].toFixed(2)) === k).map((q) => { const y = Math.max(Y(q[2]), last + 12.5); last = y; return { v: f2(q[0]), n: q[1], y }; }); for (let k = prices.length - 1, top = 99; k >= 0; k--) { prices[k].y = Math.min(prices[k].y, top); top = prices[k].y - 12.5; prices[k].y = pc(prices[k].y); }
    const R = rk ? rk * t.q : 0, w = t.w, res = open ? t.p + (px - t.e) * sign * t.left : t.p;
    return { open, closed: !open, prev: () => go(i - 1), next: () => go(i + 1), pos: (i + 1) + ' מתוך ' + T.length, zero: pc(Y(0)), risk: rk ? { c: Math.min(...mv) < 0 ? '#FFFFFF' : INK, h: pc(Y(-rk) - Y(0)) } : null, blocks, prices,
      t: { t: t.t, w, c: t.c, kind: open ? 'עסקה פתוחה' : t.s ? 'עסקת שורט שנסגרה' : 'עסקה שנסגרה', when: open ? 'נפתחה ב-' + dayY(t.d) : dayY(t.d) + (t.h > 0 ? ' עד ' + day(t.x[t.x.length - 1][0]) : ''), res: sg(res), resLabel: open ? 'הרווח כרגע' : t.p > 0 ? 'הרווח, אחרי עמלות' : 'ההפסד, אחרי עמלות' },
      verdict: R ? (res > 0 ? 'סיכנת ' + usd(R) + (open ? ' והרווח כרגע פי ' : ' והרווחת פי ') + (res / R).toFixed(1) + '.'  : open ? (Math.round(res) === 0 ? 'סיכנת ' + usd(R) + '. המחיר עוד לא זז.' : 'סיכנת ' + usd(R) + ', וכרגע אתה מפסיד ' + usd(res) + '.') : 'לפי הסטופ היית אמור להפסיד ' + usd(R) + ', והפסדת ' + usd(res) + '.') : 'לא נשמר סטופ לעסקה הזאת.',
      noWhy: !w, draft: s.draft, write: (e) => this.setState({ draft: e.target.value }), save: () => { if (!s.draft.trim()) return; Act.patchTrade(t.id, { reason: s.draft.trim() }); this.setState({ draft: '' }); },
      facts: [['כמה', cnt(t.q) + ' מניות'], ['עלות', usd(t.q * t.e)], ['סטופ', t.stop ? f2(t.stop) : 'לא נשמר'], ['סיווג', t.g || 'לא נבחר'], ['זמן בעסקה', t.h < 0 ? 'יום הסגירה לא נשמר' : t.h === 0 ? 'אותו יום' : t.h === 1 ? 'יום אחד' : t.h === 2 ? 'יומיים' : t.h + ' ימים']].map(([n, v]) => ({ n, v })),
      edit: () => Act.trade(t.id), del: () => Act.deleteTrade(t.id), left: t.left, sellNow: () => Act.sellTrade(t.id, sold, px), stopHit: () => Act.stopHit(t.id), more: () => Act.buyMoreTrade(t.id), move: () => Act.moveStop(t.id), sellN: sold, sellQ: cnt(sold), sellV: sg((px - t.e) * sold), px: pxT, setPx: (e) => this.setState({ px: e.target.value }), setSell: (e) => this.setState({ sell: +e.target.value }),
      parts: [['רבע', 0.25], ['חצי', 0.5], ['הכול', 1]].map(([name, f]) => { const n = f === 1 ? t.left : Math.ceil(t.left * f), on = sold === n; return { name, on, bg: on ? '#FFFFFF' : 'transparent', c: on ? INK : '#FFFFFF', go: () => this.setState({ sell: n }) }; }) };
  }
}
