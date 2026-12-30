// sync.js — עסקאות מ-IBKR. מושכים דוח, מקבצים לפי מניה, ומחכים לאישור. שום דבר לא נכנס ליומן לבד.
// המפתח של IBKR לא עובר מכאן: השרת קורא אותו מהנתונים של המשתמש המחובר.
Object.assign(K, { seen: 'tj_ibkr_seen_v1', no: 'tj_ibkr_rejected_v1' });
const LAST = 'tj_ibkr_lastsync', EXECS = 'nx_ibkr_execs';

const Sync = {
  state: 'idle', error: '', execs: [], skipped: 0, last: 0,
  init() { this.execs = window.SNAPSHOT?.$execs || Market.cache(EXECS) || []; try { this.last = +localStorage.getItem(LAST) || 0; } catch { /* אין זיכרון */ } if (window.SNAPSHOT) this.last = Date.now(); },
  set(state, error = '') { this.state = state; this.error = error; Store.emit(); },
  ready() { const c = Store.get(K.ibCfg, {}) || {}; return !!(c.token && c.queryId && Store.sb); },

  // ── משיכה ──
  auto() { if (this.ready() && Date.now() - this.last > 15 * 60e3) this.pull(); },
  async pull(attempt = 0) {
    if (window.SNAPSHOT) return toast('בעותק הניסיון אין חיבור ל-IBKR'); if (!this.ready()) return toast('חסר חיבור ל-IBKR בהגדרות'); if (this.state === 'busy' && !attempt) return;
    this.set('busy');
    try {
      const { data } = await Store.sb.auth.getSession(), cfg = Store.local(K.cloud); if (!data?.session) throw new Error('401');
      const r = await fetch(cfg.url.replace(/\/+$/, '') + '/functions/v1/ibkr-flex', { method: 'POST', headers: { apikey: cfg.key, Authorization: 'Bearer ' + data.session.access_token } }), text = await r.text();
      if (!r.ok && !text.includes('<ErrorCode>')) throw new Error('HTTP ' + r.status + ' ' + text.slice(0, 200));
      this.take(text); this.last = Date.now(); try { localStorage.setItem(LAST, String(this.last)); } catch { /* אין זיכרון */ }
      this.set('ok');
    } catch (e) {
      const m = String(e.message || e); if (/\b(1001|1019)\b|try again shortly|generation in progress/i.test(m) && attempt < 2) { setTimeout(() => this.pull(attempt + 1), attempt ? 90e3 : 30e3); return this.set('busy', 'IBKR עמוס. מנסה שוב עוד מעט'); }
      this.set('error', /1001|1019/.test(m) ? 'IBKR עמוס כרגע. כדאי לנסות שוב בעוד כמה דקות' : /1012|expired/i.test(m) ? 'המפתח של IBKR פג. צריך ליצור חדש ולהכניס אותו בהגדרות' : /1015|1020|invalid token/i.test(m) ? 'המפתח של IBKR לא תקין. אפשר להחליף אותו בהגדרות' : /1003|1004|1014|query/i.test(m) ? 'מספר השאילתה (Query ID) לא מתאים למה שיש ב-IBKR' : /401|403|JWT/.test(m) ? 'צריך להיכנס שוב ליומן' : /fetch|network/i.test(m) ? 'אין חיבור לאינטרנט' : 'המשיכה מ-IBKR נכשלה. אפשר לנסות שוב');
    }
  },
  // קורא דוח: עסקאות ויתרת מזומן
  take(text) {
    const p = this.parse(text); this.execs = p.execs; this.skipped = p.skipped; Market.cache(EXECS, p.execs);
    const cfg = Store.get(K.ibCfg, {}) || {}, acc = [...new Set([...(cfg.accounts || []), ...p.execs.map((e) => e.account), ...Object.keys(p.cash || {})])].filter(Boolean);
    if (acc.length !== (cfg.accounts || []).length) Store.set(K.ibCfg, { ...cfg, accounts: acc });
    if (p.cash) {
      Store.set(K.ibCash, { byAccount: p.cash, total: +Object.values(p.cash).reduce((a, v) => a + v, 0).toFixed(2), ts: Date.now() });
      const c = Store.get(K.ibCfg, {}) || {}, by = p.cash, all = Object.keys(by), pick = c.cashAccounts?.port, map = c.accountDest || {}, mine = pick in by ? [pick] : all.filter((a) => map[a] === 'port');
      if (mine.length) { const v = +mine.reduce((a, k) => a + by[k], 0).toFixed(2); if (Math.abs(v - Calc.cash('me')) > 0.005) Store.set(K.cash, v); }
    }
    return p;
  },
  parse(text) {
    const doc = new DOMParser().parseFromString(text, 'text/xml'), at = (n, ...k) => { for (const x of k) { const v = n.getAttribute(x); if (v !== null && v !== '') return v; } return ''; };
    if (doc.querySelector('parsererror')) throw new Error('הקובץ הזה הוא לא דוח של IBKR'); const err = doc.querySelector('ErrorCode'); if (err) throw new Error(err.textContent + ' ' + (doc.querySelector('ErrorMessage')?.textContent || ''));
    const date = (s) => { s = String(s).split(';')[0].trim(); return /^\d{8}$/.test(s) ? s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6) : /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : ''; }, by = new Map(); let skipped = 0;
    doc.querySelectorAll('Trade, TradeConfirm').forEach((n) => {
      const t = at(n, 'symbol').trim().toUpperCase(), q = parseFloat(at(n, 'quantity', 'qty')), price = parseFloat(at(n, 'tradePrice', 'price')), lod = at(n, 'levelOfDetail').toUpperCase(), kind = at(n, 'assetCategory').toUpperCase();
      // רק ביצועים אמיתיים: בלי שורות סיכום, ביטולים, ומה שלא מולא
      if (!t || !q || !(price > 0) || (lod && lod !== 'EXECUTION') || /(^|;)\s*Ca\s*(;|$)/i.test(at(n, 'notes', 'code', 'codes'))) return;
      const d = date(at(n, 'tradeDate', 'dateTime', 'reportDate')); if (!d) return; if (kind && kind !== 'STK') { skipped++; return; }
      const bs = at(n, 'buySell').toUpperCase(), id = at(n, 'tradeID', 'transactionID', 'execID', 'ibExecID') || [t, d, q, price].join('_');
      if (!by.has(id)) by.set(id, { id, account: at(n, 'accountId', 'acctAlias'), t, d, time: at(n, 'tradeTime') || at(n, 'dateTime').split(';')[1] || '', buy: !(bs.includes('SELL') || (!bs && q < 0)), q: Math.abs(q), px: price, fee: Math.abs(parseFloat(at(n, 'ibCommission', 'commission'))) || 0 });
    });
    const cash = {}, rows = [...doc.querySelectorAll('CashReportCurrency')], cur = (r) => at(r, 'currency').toUpperCase(), base = rows.filter((r) => cur(r) === 'BASE_SUMMARY');
    (base.length ? base : rows.filter((r) => cur(r) === 'USD')).forEach((r) => { const v = parseFloat(at(r, 'endingCash', 'endingSettledCash')); if (Number.isFinite(v)) cash[at(r, 'accountId', 'acctAlias')] = v; });
    if (!Object.keys(cash).length) { const last = {}; doc.querySelectorAll('EquitySummaryByReportDateInBase').forEach((r) => { const a = at(r, 'accountId'), d = at(r, 'reportDate'), v = parseFloat(at(r, 'cash')); if (Number.isFinite(v) && (!last[a] || d >= last[a])) { last[a] = d; cash[a] = v; } }); }
    return { execs: [...by.values()].sort((a, b) => ((a.d + a.time) < (b.d + b.time) ? -1 : 1)), skipped, cash: Object.keys(cash).length ? cash : null };
  },

  // ── מה מחכה לאישור: סיפור אחד לכל מניה בכל חשבון ──
  known() {
    const ids = new Set(Store.list(K.seen).map(String)), add = (r) => [r.execId, ...(r.execIds || [])].forEach((x) => x && ids.add(String(x)));
    Store.list(K.trades).forEach((t) => { if (String(t.id).startsWith('ibkr_')) ids.add(String(t.id).slice(5)); (t.realizations || []).forEach(add); (t.buys || []).forEach(add); }); Store.list(K.port).forEach((h) => { if (String(h.id).startsWith('ibkr_')) ids.add(String(h.id).slice(5)); (h.sales || []).forEach(add); (h.buys || []).forEach(add); }); return ids;
  },
  // כמה מילויים רצופים של אותה פעולה באותו יום הם קנייה אחת, במחיר הממוצע
  fills(list) { const o = []; list.forEach((e) => { const p = o.at(-1); if (p && p.buy === e.buy && p.d === e.d) { p.px = (p.px * p.q + e.px * e.q) / (p.q + e.q); p.q += e.q; p.fee += e.fee; p.ids.push(e.id); } else o.push({ ...e, ids: [e.id] }); }); o.forEach((e) => { e.px = +e.px.toFixed(4); e.q = +e.q.toFixed(6); e.fee = +e.fee.toFixed(2); }); return o; },
  stories() {
    const have = this.known(), by = {}; this.execs.filter((e) => !have.has(String(e.id))).forEach((e) => (by[e.account + '|' + e.t] ||= []).push(e));
    return Object.entries(by).map(([key, l]) => ({ key, t: l[0].t, account: l[0].account, ids: l.map((e) => String(e.id)), fills: this.fills(l), d: l.at(-1).d })).sort((a, b) => (a.d < b.d ? 1 : -1));
  },
  dest(s) { const m = (Store.get(K.ibCfg, {}) || {}).accountDest || {}; if (m[s.account]) return m[s.account]; const open = Store.list(K.trades).some((t) => t.ticker === s.t && Calc.isOpen(t)); return !open && Store.list(K.port).some((h) => h.ticker === s.t && Calc.left(h) > 0) ? 'port' : 'trades'; },
  // תכנונים שמתאימים לקנייה: אותה מניה ואותו כיוון, עוד לא בוצעו, ונכתבו עד יום הקנייה
  plans(t, dir, d) { return Store.list(K.plans).filter((p) => !p.convertedTo && (p.ticker || '').toUpperCase() === t && (!p.dir || p.dir === dir) && ([p.createdAt ? ymd(p.createdAt) : '', p.entryDate || ''].filter(Boolean).sort()[0] || '9') <= d); },

  // מריץ סיפור על עותק של היומן ומחזיר מה יקרה. אותה פונקציה גם מציגה וגם שומרת, כדי שמה שרואים הוא מה שנכנס
  run(story, dest, { plan = null, why = '', stop = 0 } = {}) {
    const trades = structuredClone(Store.list(K.trades)), port = structuredClone(Store.list(K.port)), plans = structuredClone(Store.list(K.plans)), fx = [], near = (a, b) => Math.abs((a || 0) - (b || 0)) <= 0.005, manual = (t) => !String(t.id).startsWith('ibkr_'); let opened = null, profit = null;
    const gain = (v) => { profit = (profit || 0) + v; }, regain = (t) => { const s = t.dir === 'Short' ? -1 : 1; t.realizations = (t.realizations || []).map((r) => ({ ...r, pnl: +((r.price - t.entry) * s * r.qty).toFixed(2) })); t.pnl = +((t.realizations.length ? t.realizations.reduce((a, r) => a + r.pnl, 0) : (t.exit - t.entry) * s * t.qty) - (t.fee || 0)).toFixed(2); };
    const lot = (e) => ({ date: e.d, price: e.px, qty: e.q, execIds: e.ids });
    const open = (e, dir) => {
      const s = dir === 'Short' ? -1 : 1, p = plan && plans.find((x) => x.id === plan), cents = p ? num(p.stop) : 0, sl = stop || (cents ? +(e.px - s * cents / 100).toFixed(2) : null);
      const targets = p ? (p.targets || []).filter((t) => num(t.target)).map((t, i) => ({ id: Date.now() + i, price: num(t.target), pct: Math.round(num(t.sellQty) / (num(p.qty) || 1) * 100), label: 'יעד ' + (i + 1), badge: 't' + (i % 3 + 1), done: false })) : [];
      const t = { id: 'ibkr_' + e.ids[0], ticker: e.t, date: e.d, dir, status: 'open', entry: e.px, exit: null, qty: e.q, fee: e.fee, pnl: null, riskUnit: Calc.risk(), grade: p?.grade || '', reason: why || p?.gradeNote || '', scenario: p ? CHECKS.filter((c) => p.checklist?.[c[0]]).map((c) => c[1]).join(' · ') : '', sl, targets, realizations: [], buys: [lot(e)], remainingQty: e.q, source: 'ibkr', ...(p ? { planId: p.id } : {}) };
      if (p) { p.convertedTo = t.id; p.convertedAt = Date.now(); } trades.unshift(t); opened = t; fx.push(dir === 'Short' ? 'נפתחת עסקת שורט חדשה.' : 'נפתחת עסקה חדשה.');
    };
    const grow = (e, t) => { const had = Calc.left(t); Act.addLot(t, e.px, e.q, e.d, 'entry'); t.buys.at(-1).execIds = e.ids; t.fee = +((t.fee || 0) + e.fee).toFixed(2); fx.push(t === opened ? 'הקנייה השנייה מצטרפת לאותה עסקה, במחיר ממוצע ' + iso(f2(t.entry)) + '.' : 'מצטרף לעסקה מ-' + dayY(t.date) + '. היו ' + cnt(had) + ', יהיו ' + cnt(t.remainingQty) + ' במחיר ממוצע ' + iso(f2(t.entry)) + '.'); };
    const close = (e, t) => {
      const s = t.dir === 'Short' ? -1 : 1, had = Calc.left(t), q = Math.min(e.q, had), pnl = +((e.px - t.entry) * s * q).toFixed(2); t.realizations = [...(t.realizations || []), { date: e.d, price: e.px, qty: q, pnl, execIds: e.ids }]; t.fee = +((t.fee || 0) + e.fee).toFixed(2); Act.settle(t);
      if (t.status === 'closed') { gain(t.pnl); fx.push((t === opened ? 'והיא נסגרת' : 'סוגר את העסקה מ-' + dayY(t.date)) + (t.pnl >= 0 ? ' ברווח.' : ' בהפסד.')); } else { gain(pnl); fx.push('מכירה חלקית. נשארות ' + cnt(t.remainingQty) + ' מניות.'); }
      if (e.q - q > 1e-6) fx.push('על ' + cnt(e.q - q) + ' מהמניות אין קנייה ביומן, והן לא ייכנסו.');
    };
    const inTrades = (e) => {
      const live = trades.filter((t) => t.ticker === e.t && Calc.isOpen(t)), dir = e.buy ? 'Long' : 'Short', other = live.find((t) => (t.dir === 'Short') === e.buy), same = live.find((t) => (t.dir === 'Short') === !e.buy);
      // עסקה שנרשמה ביד: רק מיישרים אותה למה שהיה בפועל
      const by = trades.find((t) => manual(t) && t.ticker === e.t && t.dir === dir && t.date === e.d && near(t.qty, e.q) && !t.buys?.some((b) => b.execIds));
      if (by) { const was = by.entry; by.entry = e.px; by.fee = !Calc.isOpen(by) && by.fee > e.fee ? by.fee : e.fee; by.buys = [lot(e)]; if (!Calc.isOpen(by)) regain(by); fx.push(near(was, e.px) ? 'כבר רשום ביומן.' : 'כבר רשום ביומן ב-' + iso(f2(was)) + '. המחיר יתוקן ל-' + iso(f2(e.px)) + '.'); return; }
      if (other) return close(e, other);
      const out = trades.find((t) => manual(t) && t.ticker === e.t && !Calc.isOpen(t) && (t.dir === 'Short') === e.buy && near(t.qty, e.q) && t.exit != null && t.date <= e.d && Math.abs(gapDays((t.realizations || []).at(-1)?.date || t.date, e.d)) <= 7 && !(t.realizations || []).some((r) => r.execIds || r.execId));
      if (out && (out.realizations || []).length <= 1) { const was = out.exit; out.exit = e.px; out.fee = +((out.fee || 0) + (near(was, e.px) ? 0 : e.fee)).toFixed(2); out.realizations = [{ date: e.d, price: e.px, qty: out.qty, pnl: 0, execIds: e.ids }]; out.remainingQty = 0; regain(out); fx.push(near(was, e.px) ? 'המכירה כבר רשומה ביומן.' : 'המכירה רשומה ב-' + iso(f2(was)) + '. המחיר יתוקן ל-' + iso(f2(e.px)) + '.'); return; }
      if (same) return grow(e, same); open(e, dir);
    };
    const inPort = (e) => {
      const h = port.find((x) => x.ticker === e.t && Calc.left(x) > 0);
      if (e.buy) {
        if (!h) { const n = { id: 'ibkr_' + e.ids[0], ticker: e.t, qty: e.q, avgCost: e.px, date: e.d, sector: '', notes: why, sales: [], buys: [lot(e)], remainingQty: e.q, source: 'ibkr' }; port.unshift(n); opened = n; return fx.push('מניה חדשה בתיק ההשקעות.'); }
        if (manual(h) && h.date === e.d && near(h.qty, e.q) && near(h.avgCost, e.px)) { h.buys = [lot(e)]; return fx.push('כבר רשום בתיק.'); }
        const had = Calc.left(h); Act.addLot(h, e.px, e.q, e.d, 'avgCost'); h.buys.at(-1).execIds = e.ids; return fx.push('היו לך ' + cnt(had) + ', יהיו ' + cnt(h.remainingQty) + ' במחיר ממוצע ' + iso(f2(h.avgCost)) + '.');
      }
      if (!h) return fx.push('אין ' + iso(e.t) + ' בתיק, ולכן אין ממה למכור. אולי זו עסקת סווינג?');
      const had = Calc.left(h), q = Math.min(e.q, had), pnl = +((e.px - h.avgCost) * q).toFixed(2); h.sales = [...(h.sales || []), { date: e.d, price: e.px, qty: q, pnl, execIds: e.ids }]; h.remainingQty = +(had - q).toFixed(6); if (h.remainingQty <= 1e-6) { h.remainingQty = 0; h.closedDate = e.d; } gain(pnl);
      fx.push(h.remainingQty ? 'נשארות לך ' + cnt(h.remainingQty) + ' מניות.' : 'מכרת את כל מה שהיה לך.'); if (e.q - q > 1e-6) fx.push('על ' + cnt(e.q - q) + ' מהמניות אין קנייה בתיק, והן לא ייכנסו.');
    };
    story.fills.forEach(dest === 'port' ? inPort : inTrades);
    return { trades, port, plans, fx, profit, opened: opened && (dest === 'port' || opened.dir) ? opened : null };
  },
  mark(ids) { Store.set(K.seen, [...new Set([...Store.list(K.seen).map(String), ...ids])].slice(-3000)); },
  approve(s, dest, opt) {
    const before = [K.trades, K.port, K.plans, K.seen].map((k) => [k, structuredClone(Store.list(k))]), r = this.run(s, dest, opt);
    if (dest === 'port') Store.set(K.port, r.port); else { Store.set(K.trades, r.trades); if (opt.plan) Store.set(K.plans, r.plans); } this.mark(s.ids);
    return { undo: () => before.forEach(([k, v]) => { if (k === K.seen || k === (dest === 'port' ? K.port : K.trades) || (k === K.plans && opt.plan)) Store.set(k, v); }), id: r.opened?.id };
  },
  file() { const i = document.createElement('input'); i.type = 'file'; i.accept = '.xml,text/xml'; i.onchange = async () => { try { this.take(await i.files[0].text()); Shell.to('/ibkr'); Store.emit(); toast(this.stories().length ? 'הדוח נקרא' : 'אין בדוח עסקאות חדשות'); } catch (e) { toast(/[א-ת]/.test(e.message) ? e.message : 'לא הצלחתי לקרוא את הקובץ'); } }; i.click(); },
};
