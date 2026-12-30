// actions.js — כל מה שמשנה נתונים, ותיבת טופס אחת שמשרתת את כולם
const $ = (id) => document.getElementById(id);
function toast(msg) { const e = $('toast'); e.textContent = msg; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 3200); }
function download(name, text, type) { if (window.SNAPSHOT) return setTimeout(() => toast('הורדה עובדת רק באתר עצמו'), 0); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

const Sheet = {
  // fields: {k, label, type: text|num|date|area|select, value, options, wide}. done מחזיר טקסט = שגיאה שנשארת בטופס
  open({ title, text, fields = [], ok = 'לשמור', danger, extra = [], live, done }) {
    const d = $('sheet'), inp = (f) => { const v = esc(f.value ?? ''), a = `name="${f.k}" id="sf-${f.k}"${f.need ? ' required' : ''}`; return f.type === 'area' ? `<textarea ${a} class="field" rows="4" dir="auto">${v}</textarea>` : f.type === 'select' ? `<select ${a} class="field">${f.options.map(([k, n]) => `<option value="${esc(k)}"${String(k) === String(f.value) ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>` : `<input ${a} class="field" value="${v}" ${f.type === 'date' ? 'type="date" dir="ltr"' : f.type === 'num' ? 'inputmode="decimal" dir="ltr"' : `dir="${f.ltr ? 'ltr' : 'auto'}"${f.ltr ? ' autocapitalize="characters"' : ''}`} autocomplete="off">`; };
    d.innerHTML = `<form><h2 class="k">${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}<div class="sfields">${fields.map((f) => `<label${f.type === 'area' || f.wide ? ' class="wide"' : ''}><span>${esc(f.label)}</span>${inp(f)}</label>`).join('')}</div><p class="slive" aria-live="polite"></p><p class="serr" role="alert"></p><div class="sbtns"><button class="btn ${danger ? 'red' : ''}">${esc(ok)}</button><button type="button" class="link" data-x>ביטול</button>${extra.map((x, i) => `<button type="button" class="link${x.danger ? ' danger' : ''}" data-e="${i}">${esc(x.label)}</button>`).join('')}</div></form>`;
    const form = d.firstChild, vals = () => Object.fromEntries(fields.map((f) => [f.k, form.elements[f.k].value.trim()])), show = () => { if (live) form.querySelector('.slive').textContent = live(vals()) || ''; };
    form.oninput = show; show(); form.querySelector('[data-x]').onclick = () => d.close();
    form.querySelectorAll('[data-e]').forEach((b) => { b.onclick = () => { d.close(); extra[+b.dataset.e].run(); }; });
    form.onsubmit = (e) => { e.preventDefault(); const err = done(vals()); if (typeof err === 'string') form.querySelector('.serr').textContent = err; else d.close(); };
    if (!d.open) d.showModal();
  },
  ask(title, text, ok, run) { this.open({ title, text, ok, danger: true, done: () => { run(); } }); },
};
$('sheet').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

const Act = {
  go(h) { Shell.to(h); },
  edit(k, id, f, msg) { Store.set(k, Store.list(k).map((x) => { if (String(x.id) !== String(id)) return x; const c = structuredClone(x); return f(c) || c; })); Store.saved(msg); },
  drop(k, id, msg = 'נמחק') { Store.set(k, Store.list(k).filter((x) => String(x.id) !== String(id))); Store.saved(msg); },

  // ── סווינג ──
  raw: (id) => Store.list(K.trades).find((t) => String(t.id) === String(id)),
  newTrade(o) {
    const fee = Store.num(K.fee, 2.5), id = Date.now().toString(), { planId, ...rest } = o;
    Store.set(K.trades, [{ id, status: 'open', exit: null, fee, pnl: null, riskUnit: Calc.risk(), realizations: [], remainingQty: o.qty, ...rest, ...(planId ? { planId } : {}) }, ...Store.list(K.trades)]);
    if (planId) Store.set(K.plans, Store.list(K.plans).map((p) => (p.id === planId ? { ...p, convertedTo: id, convertedAt: Date.now() } : p)));
    Store.saved('העסקה ביומן'); this.go('/trade/' + id);
  },
  patchTrade(id, o) { this.edit(K.trades, id, (t) => ({ ...t, ...o })); },
  // הרווח הסופי הוא סך המכירות פחות העמלה, כמו באתר הקודם
  settle(t) { t.remainingQty = Math.max(0, +(t.qty - t.realizations.reduce((a, r) => a + r.qty, 0)).toFixed(6)); if (t.remainingQty <= 1e-6) { t.remainingQty = 0; t.status = 'closed'; t.exit = t.realizations.at(-1).price; t.pnl = +(t.realizations.reduce((a, r) => a + r.pnl, 0) - (t.fee || 0)).toFixed(2); } return t; },
  sellTrade(id, qty, price, date = today(), isSl) {
    if (!(qty > 0) || !(price > 0)) return toast('חסרים מחיר וכמות'); const s = this.raw(id)?.dir === 'Short' ? -1 : 1;
    this.edit(K.trades, id, (t) => { t.realizations = [...(t.realizations || []), { date, price, qty, pnl: +((price - t.entry) * s * qty).toFixed(2), ...(isSl ? { isSl: true } : {}) }]; return this.settle(t); }, 'המכירה נרשמה');
  },
  stopHit(id) { const t = this.raw(id), left = Calc.left(t); Sheet.open({ title: 'נסגר בסטופ', text: cnt(left) + ' מניות של ' + t.ticker, fields: [{ k: 'p', label: 'באיזה מחיר', type: 'num', value: t.sl || '' }, { k: 'd', label: 'תאריך', type: 'date', value: today() }], ok: 'לסגור את העסקה', done: (v) => { if (!num(v.p)) return 'חסר מחיר'; this.sellTrade(id, left, num(v.p), v.d, true); } }); },
  moveStop(id) { const t = this.raw(id); Sheet.open({ title: 'להזיז סטופ', fields: [{ k: 'p', label: 'הסטופ החדש', type: 'num', value: t.sl || '' }], live: (v) => { const m = (num(v.p) - t.entry) * (t.dir === 'Short' ? -1 : 1) * Calc.left(t); return num(v.p) ? 'אם ייתפס: ' + iso(sg(m) || '$0') : ''; }, done: (v) => { if (!num(v.p)) return 'חסר מחיר'; this.patchTrade(id, { sl: num(v.p) }); } }); },
  addLot(x, price, qty, date, key) { const rem = Calc.left(x), old = x[key]; if (!x.buys?.length) x.buys = [{ date: x.date, price: old, qty: x.qty || rem }]; x.buys.push({ date, price, qty }); x[key] = +((old * rem + price * qty) / (rem + qty)).toFixed(4); x.remainingQty = rem + qty; x.qty = (x.qty || rem) + qty; return x; },
  more(x, avg, run) { Sheet.open({ title: 'לקנות עוד ' + x.ticker, fields: [{ k: 'p', label: 'מחיר', type: 'num' }, { k: 'q', label: 'כמות', type: 'num' }, { k: 'd', label: 'תאריך', type: 'date', value: today() }], live: (v) => { const p = num(v.p), q = num(v.q), r = Calc.left(x); return p && q ? 'המחיר הממוצע יהיה ' + iso(f2((avg * r + p * q) / (r + q))) : ''; }, ok: 'קניתי', done: (v) => { if (!num(v.p) || !num(v.q)) return 'חסרים מחיר וכמות'; run(num(v.p), num(v.q), v.d || today()); } }); },
  buyMoreTrade(id) { const t = this.raw(id); this.more(t, t.entry, (p, q, d) => this.edit(K.trades, id, (x) => this.addLot(x, p, q, d, 'entry'))); },
  trade(id) {
    const t = this.raw(id), re = t.realizations || [], closed = !Calc.isOpen(t);
    Sheet.open({ title: 'לתקן את ' + t.ticker, fields: [{ k: 'ticker', label: 'מניה', value: t.ticker, ltr: 1 }, { k: 'dir', label: 'כיוון', type: 'select', value: t.dir, options: [['Long', 'לונג'], ['Short', 'שורט']] }, { k: 'date', label: 'תאריך כניסה', type: 'date', value: t.date }, { k: 'entry', label: 'מחיר כניסה', type: 'num', value: t.entry }, { k: 'qty', label: 'כמות', type: 'num', value: t.qty }, { k: 'sl', label: 'סטופ', type: 'num', value: t.sl || '' }, { k: 'fee', label: 'עמלה', type: 'num', value: t.fee ?? '' }, { k: 'grade', label: 'סיווג', type: 'select', value: t.grade || '', options: [['', 'לא נבחר'], ['1', '1'], ['2', '2']] }, ...(closed ? [{ k: 'exitDate', label: 'תאריך יציאה', type: 'date', value: re.at(-1)?.date || t.exitDate || '' }, { k: 'exit', label: 'מחיר יציאה', type: 'num', value: t.exit ?? '' }] : []), { k: 'reason', label: 'למה נכנסת', type: 'area', value: t.reason }, { k: 'scenario', label: 'מה היה בפועל', type: 'area', value: t.scenario }],
      done: (v) => {
        const e = num(v.entry), q = num(v.qty), s = v.dir === 'Short' ? -1 : 1, sold = re.reduce((a, r) => a + r.qty, 0); if (!v.ticker || !v.date || !e || !q) return 'חסרים מניה, תאריך, מחיר או כמות'; if (re.length > 1 && q + 1e-6 < sold) return 'הכמות קטנה ממה שכבר נמכר';
        this.edit(K.trades, id, (x) => {
          Object.assign(x, { ticker: v.ticker.toUpperCase(), dir: v.dir, date: v.date, entry: e, qty: q, sl: num(v.sl) || null, fee: num(v.fee), grade: v.grade, reason: v.reason, scenario: v.scenario }); if (x.buys?.length === 1) x.buys = [{ date: v.date, price: e, qty: q }];
          const px = num(v.exit); if (closed) { if (re.length <= 1 && px) { x.exit = px; if (v.exitDate) x.realizations = [{ ...(re[0] || {}), date: v.exitDate, price: px, qty: q, pnl: 0 }]; } else if (re.length > 1 && v.exitDate) x.realizations.at(-1).date = v.exitDate; }
          // בעסקאות מ-IBKR העמלה כבר נמצאת בתוך כל מכירה
          x.realizations = (x.realizations || []).map((r) => ({ ...r, pnl: r.source === 'ibkr' && e === t.entry && v.dir === t.dir ? r.pnl : +((r.price - e) * s * r.qty).toFixed(2) }));
          if (x.realizations.length) { const same = e === t.entry && q === t.qty && v.dir === t.dir && num(v.fee) === num(t.fee) && (!closed || re.length > 1 || px === num(t.exit)); if (same && closed) { x.pnl = t.pnl; x.remainingQty = 0; if (x.realizations.length === 1 && !re.length) x.realizations[0].pnl = +(t.pnl + (t.fee || 0)).toFixed(2); } else this.settle(x); }
          else if (closed) x.pnl = +((x.exit - e) * s * q - x.fee).toFixed(2); else x.remainingQty = q; return x;
        });
      } });
  },
  deleteTrade(id) { const t = this.raw(id); Sheet.ask('למחוק את ' + t.ticker + '?', 'העסקה מ-' + dayY(t.date) + ' תימחק מהיומן.', 'למחוק', () => { this.go('/trades'); this.drop(K.trades, id); }); },
  savePlan(p) { const l = Store.list(K.plans), id = p.id || uid(), old = l.find((x) => x.id === id) || { createdAt: Date.now() }, n = { ...old, ...p, id }; Store.set(K.plans, l.some((x) => x.id === id) ? l.map((x) => (x.id === id ? n : x)) : [n, ...l]); Store.saved('התכנון נשמר'); this.go('/trades'); },
  deletePlan(id) { Sheet.ask('למחוק את התכנון?', '', 'למחוק', () => { this.go('/trades'); this.drop(K.plans, id); }); },

  // ── תיק ההשקעות, שלי ושל אבא ──
  hold: (who, id) => Store.list(Calc.portKey(who)).find((h) => String(h.id) === String(id)),
  buyMore(who, id) { const h = this.hold(who, id); this.more(h, h.avgCost, (p, q, d) => this.edit(Calc.portKey(who), id, (x) => this.addLot(x, p, q, d, 'avgCost'))); },
  closeOut(h) { const sold = (h.sales || []).reduce((a, x) => a + x.qty, 0); h.remainingQty = Math.max(0, +(h.qty - sold).toFixed(6)); if (h.remainingQty <= 1e-6) { h.remainingQty = 0; h.closedDate ||= h.sales.at(-1)?.date || today(); } else delete h.closedDate; return h; },
  sellHolding(who, id) {
    const h = this.hold(who, id), left = Calc.left(h);
    Sheet.open({ title: 'למכור ' + h.ticker, text: 'יש לך ' + cnt(left) + ' מניות, במחיר ממוצע ' + iso(f2(h.avgCost)), fields: [{ k: 'q', label: 'כמות', type: 'num', value: left }, { k: 'p', label: 'מחיר', type: 'num', value: Calc.now(h).toFixed(2) }, { k: 'd', label: 'תאריך', type: 'date', value: today() }], live: (v) => 'הרווח: ' + iso(sg((num(v.p) - h.avgCost) * num(v.q)) || '$0'), ok: 'מכרתי',
      done: (v) => { const q = num(v.q), p = num(v.p); if (!q || !p) return 'חסרים מחיר וכמות'; if (q > left + 1e-6) return 'יש לך רק ' + cnt(left) + ' מניות'; this.edit(Calc.portKey(who), id, (x) => { x.remainingQty = left - q; x.sales = [...(x.sales || []), { date: v.d || today(), price: p, qty: q, pnl: +((p - x.avgCost) * q).toFixed(2) }]; if (x.remainingQty <= 1e-6) { x.remainingQty = 0; x.closedDate = v.d || today(); } return x; }, 'המכירה נרשמה'); } });
  },
  sale(who, id, i) {
    const h = this.hold(who, id), s = h.sales[i], k = Calc.portKey(who);
    Sheet.open({ title: 'מכירה של ' + h.ticker, fields: [{ k: 'q', label: 'כמות', type: 'num', value: s.qty }, { k: 'p', label: 'מחיר', type: 'num', value: s.price }, { k: 'd', label: 'תאריך', type: 'date', value: s.date }], extra: [{ label: 'למחוק את המכירה', danger: 1, run: () => this.edit(k, id, (x) => { x.sales.splice(i, 1); return this.closeOut(x); }) }],
      done: (v) => { const q = num(v.q), p = num(v.p); if (!q || !p) return 'חסרים מחיר וכמות'; const cost = s.price - s.pnl / s.qty; this.edit(k, id, (x) => { x.sales[i] = { ...s, qty: q, price: p, date: v.d, pnl: q === s.qty && p === s.price ? s.pnl : +((p - cost) * q).toFixed(2) }; return this.closeOut(x); }); } });
  },
  holding(who, id) {
    const h = id ? this.hold(who, id) : null, k = Calc.portKey(who), many = (h?.buys?.length || 0) > 1 || !!h?.sales?.length;
    Sheet.open({ title: h ? h.ticker : 'מניה חדשה בתיק', fields: [...(h ? [] : [{ k: 't', label: 'מניה', ltr: 1 }]), ...(many ? [] : [{ k: 'q', label: 'כמות', type: 'num', value: h?.qty ?? '' }, { k: 'p', label: 'מחיר קנייה', type: 'num', value: h?.avgCost ?? '' }, { k: 'd', label: 'תאריך', type: 'date', value: h?.date || today() }]), { k: 'n', label: 'למה קנית', type: 'area', value: h?.notes || '' }],
      extra: h ? [{ label: 'למחוק מהתיק', danger: 1, run: () => Sheet.ask('למחוק את ' + h.ticker + ' מהתיק?', 'גם המכירות שנרשמו עליה יימחקו. כדי לרשום מכירה, בוחרים "למכור".', 'למחוק', () => this.drop(k, id)) }] : [],
      done: (v) => {
        if (h) return void this.edit(k, id, (x) => { x.notes = v.n; if (!many && num(v.q) && num(v.p)) Object.assign(x, { qty: num(v.q), remainingQty: num(v.q), avgCost: num(v.p), date: v.d, buys: [{ date: v.d, price: num(v.p), qty: num(v.q) }] }); return x; });
        const t = v.t.toUpperCase(), q = num(v.q), p = num(v.p); if (!t || !q || !p) return 'חסרים מניה, כמות או מחיר'; const old = Store.list(k).find((x) => x.ticker === t && Calc.left(x) > 0); if (old) return 'המניה כבר בתיק. אפשר לבחור בה "לקנות עוד"';
        Store.set(k, [{ id: Date.now().toString(), ticker: t, qty: q, avgCost: p, date: v.d, sector: '', notes: v.n, sales: [], buys: [{ date: v.d, price: p, qty: q }], remainingQty: q }, ...Store.list(k)]); Store.saved(); Market.refresh([t]);
      } });
  },
  cash(who) { Sheet.open({ title: 'המזומן בתיק', fields: [{ k: 'c', label: 'כמה דולרים', type: 'num', value: Calc.cash(who) || '' }], done: (v) => { Store.set(who === 'dad' ? K.cashDad : K.cash, num(v.c)); Store.saved(); } }); },

  // ── מחקר ──
  saveIdea(o) { const l = Store.list(K.ideas), old = l.find((x) => x.ticker === o.ticker); const n = { id: uid(), createdAt: Date.now(), ...old, ...o, updatedAt: Date.now() }; Store.set(K.ideas, old ? l.map((x) => (x === old ? n : x)) : [n, ...l]); Store.saved('הרעיון נשמר'); this.go('/research'); },
  newIdea() { Sheet.open({ title: 'רעיון חדש', fields: [{ k: 't', label: 'איזו מניה', ltr: 1, wide: 1 }], ok: 'להתחיל', done: (v) => { if (!v.t) return 'חסרה מניה'; this.go('/idea/' + v.t.toUpperCase()); } }); },
  patchCompany(t, f) { Store.set(K.research, Store.list(K.research).map((c) => { if ((c.symbol || '').toUpperCase() !== t) return c; const n = structuredClone(c); f(n); n.updatedAt = Date.now(); return n; })); Store.saved(); },
  companyFields(c = {}) { return [{ k: 'name', label: 'שם', value: c.name || '', wide: 1 }, { k: 'blurb', label: 'במשפט אחד', type: 'area', value: c.blurb || '' }, { k: 'cat', label: 'תחום', type: 'select', value: c.categoryId || '', options: [['', 'בלי'], ...Store.list(K.cats).map((x) => [x.id, x.name])] }, { k: 'stage', label: 'שלב', type: 'select', value: c.stage || '', options: [['', 'לא נבחר'], ...Object.entries(STAGES)] }]; },
  newCompany(t = '') { Sheet.open({ title: 'ניתוח חדש', fields: [{ k: 't', label: 'מניה', ltr: 1, value: t, wide: 1 }, ...this.companyFields()], ok: 'להתחיל', done: (v) => { const s = v.t.toUpperCase(); if (!s) return 'חסרה מניה'; if (Calc.company(s)) return void this.go('/research/' + s); Store.set(K.research, [{ id: uid(), symbol: s, name: v.name, blurb: v.blurb, categoryId: v.cat || undefined, stage: +v.stage || null, fields: {}, quarters: [], images: [], charts: [], createdAt: Date.now(), updatedAt: Date.now() }, ...Store.list(K.research)]); Store.saved(); this.go('/research/' + s); } }); },
  blankCompany(t) { Store.set(K.research, [{ id: uid(), symbol: t, name: companyName(t) === t ? '' : companyName(t), blurb: '', stage: null, fields: {}, quarters: [], images: [], charts: [], createdAt: Date.now(), updatedAt: Date.now() }, ...Store.list(K.research)]); },
  companyInfo(t) { const c = Calc.company(t).c; Sheet.open({ title: t, fields: this.companyFields(c), done: (v) => this.patchCompany(t, (x) => { Object.assign(x, { name: v.name, blurb: v.blurb, stage: +v.stage || null }); if (v.cat) x.categoryId = v.cat; else delete x.categoryId; }) }); },
  deleteCompany(t) { Sheet.ask('למחוק את הניתוח של ' + t + '?', 'כל הפרקים והדוחות שלו יימחקו.', 'למחוק', () => { this.go('/research'); this.drop(K.research, Calc.company(t).c.id); }); },
  quarter(t, id) {
    const q = id ? Calc.company(t).c.quarters.find((x) => x.id === id) : {}, strip = (h) => plain(h), rich = /<(ul|ol|b|strong|i|em|u|a)\b/i.test((q.text || '') + (q.concl || '')), n = (k, label) => ({ k, label, type: 'num', value: q[k] ?? '' });
    Sheet.open({ title: id ? 'הדוח של ' + (q.label || 'הרבעון') : 'דוח רבעוני', fields: [{ k: 'label', label: 'רבעון, למשל Q4 2026', value: q.label || '', ltr: 1, wide: 1 }, n('revCurr', 'הכנסות'), n('revPrev', 'הכנסות שנה קודם'), n('opCurr', 'הוצאות'), n('opPrev', 'הוצאות שנה קודם'), n('niCurr', 'רווח נקי'), n('niPrev', 'רווח נקי שנה קודם'), { k: 'forwardPE', label: 'מכפיל עתידי', value: q.forwardPE || '', ltr: 1 }, { k: 'text', label: rich ? 'מה היה בדוח (שינוי כאן מוחק את העיצוב)' : 'מה היה בדוח', type: 'area', value: strip(q.text) }, { k: 'concl', label: 'המסקנה', type: 'area', value: strip(q.concl) }],
      extra: id ? [{ label: 'למחוק את הדוח', danger: 1, run: () => this.patchCompany(t, (c) => { c.quarters = c.quarters.filter((x) => x.id !== id); }) }] : [],
      done: (v) => { if (!v.label) return 'חסר שם הרבעון'; const o = { ...v }; ['revCurr', 'revPrev', 'opCurr', 'opPrev', 'niCurr', 'niPrev'].forEach((k) => { o[k] = v[k] === '' ? '' : num(v[k].replace('−', '-')); }); ['text', 'concl'].forEach((k) => { o[k] = v[k] === strip(q[k]) ? q[k] || '' : esc(v[k]).replace(/\n/g, '<br>'); }); this.patchCompany(t, (c) => { c.quarters ||= []; if (id) c.quarters = c.quarters.map((x) => (x.id === id ? { ...x, ...o } : x)); else c.quarters.unshift({ id: uid(), ...o }); }); } });
  },
  categories() { const l = Store.list(K.cats); Sheet.open({ title: 'תחומים', text: 'שדה ריק מוחק את התחום. הניתוחים עצמם נשארים.', fields: [...l.map((c) => ({ k: c.id, label: 'תחום', value: c.name })), { k: 'new', label: 'תחום חדש', value: '' }], done: (v) => { Store.set(K.cats, [...l.map((c) => ({ ...c, name: v[c.id] })).filter((c) => c.name), ...(v.new ? [{ id: uid(), name: v.new, createdAt: Date.now() }] : [])]); Store.saved(); } }); },
  watch(id) {
    const l = Store.list(K.watch), w = l.find((x) => x.id === id) || {}, groups = [...new Set(l.map((x) => x.group).filter(Boolean))];
    Sheet.open({ title: id ? w.ticker : 'מניה למעקב', fields: [...(id ? [] : [{ k: 't', label: 'מניה', ltr: 1 }]), { k: 'g', label: 'קבוצה', type: 'select', value: w.group || '', options: [['', 'בלי'], ...groups.map((g) => [g, g])] }, { k: 'ng', label: 'או קבוצה חדשה', value: '' }, { k: 'n', label: 'הערה', type: 'area', value: w.note || '' }], extra: id ? [{ label: 'להוריד מהמעקב', danger: 1, run: () => this.drop(K.watch, id, 'ירדה מהמעקב') }] : [],
      done: (v) => { const group = v.ng || v.g; if (id) return void this.edit(K.watch, id, (x) => ({ ...x, group, note: v.n })); const t = v.t.toUpperCase(); if (!t) return 'חסרה מניה'; if (l.some((x) => x.ticker === t)) return 'המניה כבר במעקב'; Store.set(K.watch, [...l, { id: Date.now().toString(), ticker: t, group, note: v.n, addedAt: new Date().toISOString() }]); Store.saved(); } });
  },
  async askClaude(t) { const url = String(Store.get('tj_claude_project_url', '')); if (!/^https:\/\/claude\.ai\//.test(url)) return toast('אין קישור לפרויקט ניתוח המניות'); try { await navigator.clipboard.writeText('בוא נחקור את ' + t + ' ונבנה טזה.'); toast('הודעת הפתיחה הועתקה'); } catch { /* בלי העתקה */ } window.open(url, '_blank', 'noopener'); },

  // ── גיבוי: אותו פורמט כמו באתר הקודם, ובלי מפתחות ──
  backup() { const out = { _version: 1, _exported: new Date().toISOString() }; Object.entries(Store.data).forEach(([k, v]) => { if (!/^tj[_-]/.test(k) || [K.finn, K.fmp, K.cloud].includes(k) || v == null) return; if (k === K.ibCfg) { v = { ...v }; delete v.token; } out[k] = typeof v === 'string' ? v : JSON.stringify(v); }); download('bloomfield-' + today() + '.json', JSON.stringify(out, null, 2), 'application/json'); toast('הגיבוי ירד'); },
  restore() { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => { try { const j = JSON.parse(await i.files[0].text()); if (!j._version) throw 0; const keys = Object.keys(j).filter((k) => /^tj[_-]/.test(k) && k !== K.cloud); Sheet.ask('לשחזר מהגיבוי?', 'הגיבוי מ-' + dayY((j._exported || '').slice(0, 10)) + ' יחליף את מה שביומן עכשיו.', 'לשחזר', () => { keys.forEach((k) => { let v; try { v = JSON.parse(j[k]); } catch { v = j[k]; } if (k === K.ibCfg && !v.token) v.token = Store.get(k)?.token; Store.set(k, v); }); Store.saved('היומן שוחזר'); }); } catch { toast('הקובץ הזה הוא לא גיבוי של היומן'); } }; i.click(); },
};
