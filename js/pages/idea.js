// idea.js — רעיון לטווח ארוך, במשפט שמשלימים
class IdeaPage extends UI.View {
  constructor(p) { super(p); const o = Store.list(K.ideas).find((x) => x.ticker === p.ticker) || {}; this.co = Calc.company(p.ticker); this.facts = this.know(); this.state = { why: o.why || '', bad: o.bad || '', buy: o.buy || '', tgt: o.tgt || '', out: o.out || '', amt: o.amt || '2000' }; }
  // משפטים קצרים מתוך הניתוח: מהטזה ומההכנסות לסיבה, מהסיכונים לשבירת הרעיון
  know() { const f = this.co?.c.fields || {}, pick = (h, n) => { const t = document.createElement('template'); t.innerHTML = h || ''; return [...t.content.querySelectorAll('li')].map((l) => plain(l.innerHTML).replace(/[.\s]+$/, '')).filter((x) => x.length > 12 && x.length < 90).slice(0, n); }; return [...[...pick(f.thesis, 3), ...pick(f.businessModel, 3)].slice(0, 3).map((x) => ['w', x]), ...pick(f.bearCase, 3).map((x) => ['b', x])]; }
  renderVals() {
    const s = this.state, n = (v) => parseFloat(String(v).replace(/[^0-9.]/g, '')) || 0, set = (k) => (e) => this.setState({ [k]: e.target.value }), w = (v) => Math.max(3.4, String(v).length * 0.62 + 1.1) + 'ch';
    const miss = ['why', 'buy', 'tgt', 'bad', 'out'].filter((k) => !String(s[k]).trim()).length, b = n(s.buy), t = n(s.tgt), o = n(s.out), a = n(s.amt), q = b ? Math.floor(a / b) : 0;
    const bits = []; if (b && a) bits.push(q ? (q === 1 ? 'מניה אחת' : q + ' מניות') + ' ב-\u2066' + usd(q * b) + '\u2069.' : 'הסכום קטן ממחיר של מניה אחת.'); if (q && t > b) bits.push('ביעד: \u2066+' + usd(q * (t - b)) + '\u2069.'); if (q && o && o < b) bits.push('ביציאה: \u2066−' + usd(q * (b - o)) + '\u2069.'); if (t && b && t <= b) bits.push('היעד צריך להיות מעל מחיר הקנייה.'); if (o && b && o >= b) bits.push('מחיר היציאה צריך להיות מתחת למחיר הקנייה.');
    return { ...s, setWhy: set('why'), setBad: set('bad'), setBuy: set('buy'), setTgt: set('tgt'), setOut: set('out'), setAmt: set('amt'), wBuy: w(s.buy), wTgt: w(s.tgt), wOut: w(s.out), calc: bits.join(' '),
      left: miss ? (miss === 1 ? 'נשאר חלק אחד להשלים' : 'נשארו ' + miss + ' חלקים להשלים') : 'הרעיון שלם', saveT: miss ? 'לשמור ולהמשיך אחר כך' : 'לשמור את הרעיון', saveBg: '#0672CB',
      t: this.props.ticker, hasFacts: !!this.facts.length, from: this.co?.c.updatedAt ? 'מהניתוח מ-' + dayY(ymd(this.co.c.updatedAt)) + '. לחיצה מוסיפה למשפט.' : '', save: () => Act.saveIdea({ ticker: this.props.ticker, why: s.why, bad: s.bad, buy: s.buy, tgt: s.tgt, out: s.out, amt: s.amt }), stop: (e) => e.preventDefault(),
      facts: this.facts.map(([k, x]) => { const f = k === 'w' ? 'why' : 'bad', on = s[f].includes(x); return { t: x, on, s: on ? '−' : '+', c: on ? '#B4C8DE' : '#FFFFFF', go: () => this.setState({ [f]: on ? s[f].split(', ו').join('|').split('|').filter((y) => y !== x).join(', ו') : (s[f].trim() ? s[f].trim() + ', ו' : '') + x }) }; }) };
  }
}
