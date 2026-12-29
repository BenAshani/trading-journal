// tax.js — מס שנתי בשקלים, לפי השער היציג של כל קנייה ומכירה
class TaxPage extends UI.View {
  constructor(p) { super(p); this.state = { src: 'all', all: false, y: p.year || +today().slice(0, 4), fx: 'wait' }; }
  componentDidMount() { this.rates(); }
  async rates() { const l = Calc.sales(), ok = await Market.rates([...l.map((x) => x.d), ...l.flatMap((x) => x.lots.map((q) => q.date))]); Calc.reset(); this.setState({ fx: ok ? 'ok' : 'no' }); }
  csv(L, y) {
    const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"', rows = [['תאריך מכירה', 'נייר', 'כיוון', 'כמות', 'מחיר', 'תמורה $', 'עלות $', 'רווח $', 'שער יום המכירה', 'רווח ₪', 'מקור', 'הערה'], ...L.map((x) => { const v = x.q * x.px, got = x.s ? v + x.p : v; return [x.d, x.t, x.s ? 'שורט' : 'לונג', x.q, x.px.toFixed(4), got.toFixed(2), (got - x.p).toFixed(2), x.p.toFixed(2), x.k?.rate ?? '', x.k ? x.k.ils.toFixed(2) : '', x.src === 'sw' ? 'סווינג' : 'השקעות', x.known ? '' : 'תאריך הסגירה לא נשמר']; })];
    download('bloomfield-tax-' + y + '.csv', '\ufeff' + rows.map((r) => r.map(q).join(',')).join('\r\n'), 'text/csv');
  }
  renderVals() {
    const s = this.state, years = [...new Set([...Calc.sales().map((x) => +x.d.slice(0, 4)), +today().slice(0, 4)])].sort(), y = s.y, L = Calc.sales().filter((x) => x.d.startsWith(String(y)) && (s.src === 'all' || x.src === s.src)).map((x) => ({ ...x, k: Calc.tax(x) }));
    const ready = L.every((x) => x.k), sum = (l) => l.reduce((a, x) => a + x.p, 0), sumI = (l) => l.reduce((a, x) => a + (x.k?.ils || 0), 0), up = sumI(L.filter((x) => x.k?.ils > 0)), dn = -sumI(L.filter((x) => x.k?.ils < 0)), net = up - dn, carryAll = Store.get(K.carry, {}) || {}, unk = L.filter((x) => !x.known).length;
    const carry = +carryAll[y] || 0, base = Math.max(0, net - carry), tax = base * 0.25, mx = Math.max(up, dn, 1), pc = (n) => (n / mx * 100).toFixed(2) + '%';
    const line = (name, v, from, w, c, sign) => { const wide = w / mx > 0.3; return { name, v: sign + ils(v), from: pc(from), w: pc(w), c, ink: wide ? '#FFFFFF' : INK, tx: wide ? pc(from) : from / mx > 0.7 ? 'calc(' + pc(from) + ' - 170px)' : pc(from + w) }; };
    const rows = L.slice().reverse();
    return { ready, big: ready ? ils(tax) : '', bigLabel: !ready ? (s.fx === 'no' ? 'אין כרגע שערי דולר מבנק ישראל' : 'טוען את שערי הדולר') : tax ? (Market.fx.src === 'demo' ? 'לפי שער לדוגמה של 3.20. המס ל-' : 'המס המשוער ל-') + y : 'אין מס על המכירות של ' + y, csv: () => this.csv(L, y), years: years.length > 1 ? years.map((n) => ({ name: String(n), on: n === y, bg: n === y ? INK : '#9C0E21', w: n === y ? 700 : 500, go: () => { this.setState({ y: n, all: false }); this.rates(); } })) : [], unk: unk ? (unk === 1 ? 'למכירה אחת' : 'ל-' + unk + ' מכירות') + ' לא נשמר תאריך סגירה, ולכן השער שלהן הוא של יום הכניסה.' : '',
      srcs: [['all', 'הכול'], ['sw', 'סווינג'], ['inv', 'השקעות']].map(([k, name]) => ({ name, on: s.src === k, bg: s.src === k ? INK : '#9C0E21', w: s.src === k ? 700 : 500, go: () => this.setState({ src: k, all: false }) })),
      lines: [line('הרווחים', up, 0, up, '#0F7D47', '+'), line('ההפסדים', dn, Math.max(0, up - dn), dn, '#D42A40', '−'), line(net >= 0 ? 'מה שנשאר' : 'הפסד לשנה הבאה', net, net >= 0 ? 0 : up, Math.abs(net), INK, net >= 0 ? '' : '−')],
      n: L.length + ' מכירות', rows: (s.all ? rows : rows.slice(0, 10)).map((x) => ({ d: day(x.d), t: x.t, q: cnt(x.q), p: f2(x.px), x: x.k ? x.k.rate.toFixed(3) : '...', g: sg(x.p), i: x.k ? si(x.k.ils) : '...', c: x.p >= 0 ? GREEN : RED, ci: (x.k?.ils ?? x.p) >= 0 ? GREEN : RED })), more: !s.all && L.length > 10 ? 'כל ' + L.length + ' המכירות' : '', all: () => this.setState({ all: true }),
      sumU: sg(sum(L)), sumI: ready ? si(net) : '...', carry: carry ? String(carry) : '', setCarry: (e) => Store.set(K.carry, { ...carryAll, [y]: Math.abs(num(e.target.value)) }),
      sums: [['ינואר עד יוני', si(sumI(L.filter((x) => +x.d.slice(5, 7) < 7)))], ['יולי עד דצמבר', si(sumI(L.filter((x) => +x.d.slice(5, 7) > 6)))], ['חייב במס', ils(base)], ['מס, 25%', ils(tax)], ...(net - carry < 0 ? [['עובר לשנה הבאה', ils(carry - net)]] : [])].map(([n, v]) => ({ n, v })) };
  }
}
