// store.js — הנתונים. אותם מפתחות ואותם מבנים כמו באתר הקודם.
// TRIAL: true = גרסת ניסיון. קוראת מהענן, אף פעם לא כותבת אליו ולא נוגעת בעותק שבמכשיר. שינויים חיים רק עד רענון.
const K = { trades: 'tj_trades_v4', port: 'tj_port_v4', portDad: 'tj_port_dad_v1', plans: 'tj-prep', ideas: 'tj_ideas_v1', research: 'tj_company_analysis_v1', cats: 'tj_company_analysis_categories_v1', watch: 'tj_watchlist_v1', risk: 'tj_risk_unit', fee: 'tj_default_fee', cash: 'tj_invest_cash', cashDad: 'tj_invest_cash_dad', ibCash: 'tj_ibkr_cash_v1', ibCfg: 'tj_ibkr_cfg_v1', swingBase: 'tj_trading_val', carry: 'tj_tax_carry_v1', finn: 'tj_finnhub_key', fmp: 'tj_fmp_key', cloud: 'tj_cloud_cfg_v1' };
const Store = {
  TRIAL: false, data: {}, status: 'local', sb: null, uid: '', failed: new Map(), subs: new Set(),
  local(k) { try { const r = localStorage.getItem(k); if (r === null) return undefined; try { return JSON.parse(r); } catch { return r; } } catch { return undefined; } },
  get(k, def) { const v = this.data[k]; return v === undefined || v === null ? def : v; },
  list(k) { const v = this.get(k, []); return Array.isArray(v) ? v : []; },
  num(k, def = 0) { const v = parseFloat(this.get(k)); return Number.isFinite(v) ? v : def; },
  secret(k) { return String(this.get(k, '')).replace(/[^\w-]/g, ''); },
  set(k, v) {
    if ((this.stale || this.syncing) && !(k in this.base)) { this.base[k] = this.local(k) ?? null; this.keep(); } // שינוי לפני שהענן ענה: זוכרים ממה יצאנו, ומשלבים
    this.data[k] = v; Calc.reset(); this.emit();
    if (this.TRIAL) return;
    try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch { toast('אין מקום לשמור במכשיר הזה'); }
    this.push(k, v);
  },
  // שמירות יוצאות אחת אחרי השנייה, תמיד עם הערך האחרון. מה שעוד לא הגיע לענן רשום במכשיר, ונשלח גם אחרי סגירה ופתיחה
  waiting(k, on) { const w = new Set(this.local('nx_pending') || []); if (on) w.add(k); else w.delete(k); try { localStorage.setItem('nx_pending', JSON.stringify([...w])); } catch { /* אין זיכרון */ } return w.size; },
  // stale: מה שמוצג הגיע מהמכשיר, ועוד לא הושווה לענן. עד אז לא שולחים כלום
  stale: false, syncing: false, base: {},
  keep() { try { localStorage.setItem('nx_base', JSON.stringify(this.base)); } catch { /* מלא */ } },
  push(k) { if (!this.uid) return; this.waiting(k, true); this.failed.set(k, 1); if (this.stale || this.syncing || !this.sb) return; this.line = (this.line || Promise.resolve()).then(() => this.send(k)); },
  async send(k) {
    if (!this.failed.has(k)) return; const value = this.data[k];
    const { error } = await this.sb.from('journal_data').upsert({ user_id: this.uid, data_key: k, value, updated_at: new Date().toISOString() }, { onConflict: 'user_id,data_key' }).then((r) => r, (e) => ({ error: e }));
    if (error) { if (this.status !== 'error') toast('לא נשמר בענן. זה שמור במכשיר, ואנסה שוב'); this.status = 'error'; clearTimeout(this.again); this.again = setTimeout(() => this.retry(), 20e3); } else if (this.data[k] === value) { this.failed.delete(k); this.waiting(k, false); if (!this.failed.size) this.status = 'ok'; }
  },
  async retry() { clearTimeout(this.again); if (this.stale) { if (!this.uid || this.syncing) return; try { await this.load(); this.emit(); } catch { this.again = setTimeout(() => this.retry(), 20e3); } return; } [...this.failed.keys()].forEach((k) => this.push(k)); },
  emit() { this.subs.forEach((f) => f()); },
  // הספרייה של הענן נטענת ברקע, כדי שהיומן ייפתח בלעדיה
  lib() { return this.libP ||= window.supabase ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/supabase.js?v=2.45.4'; s.onload = ok; s.onerror = () => { this.libP = null; no(new Error('אין חיבור לאינטרנט')); }; document.head.append(s); }); },
  // רשימות משולבות לפי פריט: מה ששונה כאן נכנס לתוך מה שבענן. כל השאר: מה ששונה כאן
  merge(base, mine, theirs) {
    const id = (x) => String(x && typeof x === 'object' ? x.id ?? '' : x), flat = (x) => JSON.stringify(x, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
    if (![base, mine, theirs].every((l) => Array.isArray(l) && l.every(id) && new Set(l.map(id)).size === l.length)) return mine;
    const B = new Map(base.map((x) => [id(x), flat(x)])), M = new Map(mine.map((x) => [id(x), x])), T = new Set(theirs.map(id));
    return [...mine.filter((x) => !T.has(id(x)) && B.get(id(x)) !== flat(x)), ...theirs.filter((x) => M.has(id(x)) || !B.has(id(x))).map((x) => { const m = M.get(id(x)); return m !== undefined && flat(m) !== B.get(id(x)) ? m : x; })];
  },
  // פתיחה מהירה: היומן מהעותק שבמכשיר, מיד. fresh() מביא אחר כך את מה שבענן
  quick() {
    const c = this.local(K.cloud); if (window.SNAPSHOT || !c?.uid || !Array.isArray(this.local(K.trades)) || !Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k))) return false;
    this.uid = c.uid; this.offline(); this.status = 'local'; return true;
  },
  // מחזיר: 'ok' | 'setup' (אין הגדרת ענן) | 'login'
  async load() {
    if (window.SNAPSHOT) { this.data = structuredClone(window.SNAPSHOT); this.status = 'snapshot'; return 'ok'; }
    const cfg = this.local(K.cloud); if (!cfg?.url || !cfg.key || !cfg.uid) return 'setup';
    this.uid = cfg.uid; if (!window.supabase) try { await this.lib(); } catch (e) { if (this.local(K.trades)) return this.offline(); throw e; }
    this.sb ||= window.supabase.createClient(cfg.url, cfg.key);
    const { data } = await this.sb.auth.getSession().catch(() => ({ data: null }));
    if (!data?.session) { if (navigator.onLine === false && this.local(K.trades)) return this.offline(); return 'login'; }
    return this.pull();
  },
  async pull() {
    this.syncing = true;
    const { data, error } = await this.sb.from('journal_data').select('data_key, value').eq('user_id', this.uid).not('data_key', 'like', 'tj_backup%').then((r) => r, (e) => ({ error: e })); this.syncing = false;
    if (error || !data?.length) { // אין רשת: העותק שבמכשיר, והוא מסומן ככזה
      const r = this.offline(); clearTimeout(this.again); this.again = setTimeout(() => this.retry(), 20e3); return r;
    }
    this.data = Object.fromEntries(data.map((r) => [r.data_key, r.value])); this.status = 'ok'; this.stale = false;
    if (!this.TRIAL) (this.local('nx_pending') || []).forEach((k) => { let v = this.local(k); if (v !== undefined) { if (k in this.base) v = this.merge(this.base[k], v, this.data[k]); this.data[k] = v; data.forEach((r) => { if (r.data_key === k) r.value = v; }); try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch { /* מלא */ } this.push(k); } });
    this.base = {}; Calc.reset();
    if (!this.TRIAL) localStorage.removeItem('nx_base');
    if (!this.TRIAL) data.forEach((r) => { if (r.value != null) localStorage.setItem(r.data_key, typeof r.value === 'string' ? r.value : JSON.stringify(r.value)); });
    return 'ok';
  },
  offline() {
    const keys = Object.keys(localStorage).filter((k) => k.startsWith('tj_') || k === 'tj-prep'); if (!keys.length) throw new Error('אין חיבור לענן, ואין עותק במכשיר הזה');
    this.data = Object.fromEntries(keys.map((k) => [k, this.local(k)])); this.status = 'error'; this.stale = true; this.base = this.local('nx_base') || {}; (this.local('nx_pending') || []).forEach((k) => this.failed.set(k, 1)); Calc.reset(); return 'ok';
  },
  saved(msg = 'נשמר') { toast(this.TRIAL ? 'גרסת ניסיון: השינוי מוצג כאן, ולא נשמר ביומן' : msg); },
};
addEventListener('online', () => Store.retry());
addEventListener('beforeunload', (e) => { if (Store.failed.size && Store.status === 'ok') e.preventDefault(); });

// ── מחירים: Finnhub למחיר עכשיו, FMP להיסטוריה. השער היציג: בנק ישראל דרך Frankfurter ──
const Market = {
  quotes: {}, hist: {}, fx: { rates: {}, src: '' }, fxDays: [], busy: false, logos: {},
  cache(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch { return null; } },
  init() { this.quotes = window.SNAPSHOT?.$quotes || this.cache('nx_quotes') || {}; this.hist = window.SNAPSHOT?.$hist || {}; this.fx = window.SNAPSHOT?.$fx || this.cache('fx_usdils_v1') || this.fx; this.fxDays = Object.keys(this.fx.rates).sort(); this.logos = this.cache('nx_logos') || {}; },
  price(t) { return this.quotes[t]?.p || null; },
  async refresh(tickers) {
    const key = Store.secret(K.finn); if (window.SNAPSHOT || !key || this.busy) return; this.busy = true; let any = false;
    for (const t of new Set(tickers)) {
      if (Date.now() - (this.quotes[t]?.ts || 0) < 55e3) continue;
      try { const r = await fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(t)}&token=${key}`); if (r.status === 429) break; const d = r.ok ? await r.json() : null; if (d?.c > 0) { this.quotes[t] = { p: d.c, pc: d.pc, ts: Date.now() }; any = true; } } catch { break; }
      await new Promise((r) => setTimeout(r, 120));
    }
    this.busy = false; if (any) { this.cache('nx_quotes', this.quotes); Calc.reset(); Store.emit(); }
  },
  // סגירות יומיות [[תאריך, מחיר]], מהישן לחדש. נשמר ליום אחד
  async history(t, from) {
    if (window.SNAPSHOT) return this.hist[t] || null;
    const ck = 'bc_px_v1:' + t, c = this.cache(ck); if (c?.day === today() && c.from <= from && c.data?.length) return (this.hist[t] = c.data);
    const key = Store.secret(K.fmp); if (!key) return null;
    const s = encodeURIComponent(t);
    for (const url of [`https://financialmodelingprep.com/stable/historical-price-eod/light?symbol=${s}&from=${from}&apikey=${key}`, `https://financialmodelingprep.com/api/v3/historical-price-full/${s}?from=${from}&serietype=line&apikey=${key}`]) {
      try { const r = await fetch(url); if (!r.ok) continue; const j = await r.json(), rows = Array.isArray(j) ? j : j?.historical || [], data = rows.map((x) => [x.date, +(x.close ?? x.price)]).filter((x) => x[0] && x[1] > 0).sort((a, b) => (a[0] < b[0] ? -1 : 1)); if (!data.length) continue; this.cache(ck, { day: today(), from, data }); return (this.hist[t] = data); } catch { /* המקור הבא */ }
    }
    return null;
  },
  close(t, d) { const a = this.hist[t]; if (!a?.length) return null; let lo = 0, hi = a.length - 1, k = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (a[m][0] <= d) { k = m; lo = m + 1; } else hi = m - 1; } return k < 0 ? null : a[k][1]; },
  // השער היציג ביום נתון, ובסוף שבוע או חג האחרון שפורסם לפניו
  rate(d) { let k = -1, lo = 0, hi = this.fxDays.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (this.fxDays[m] <= d) { k = m; lo = m + 1; } else hi = m - 1; } return k < 0 || gapDays(this.fxDays[k], d) > 7 ? null : this.fx.rates[this.fxDays[k]]; },
  async rates(dates) {
    const need = dates.filter(Boolean).sort(); if (!need.length || need.every((d) => this.rate(d) !== null)) return true;
    try {
      const r = await fetch(`https://api.frankfurter.dev/v2/rates?base=USD&quotes=ILS&providers=boi&from=${addDays(need[0], -10)}&to=${need.at(-1)}`), j = r.ok ? await r.json() : null, map = {};
      (Array.isArray(j) ? j : j?.rates || []).forEach((x) => { if (x?.date && +x.rate > 0) map[x.date] = +x.rate; });
      if (!Object.keys(map).length) return false;
      this.fx = { src: 'boi', rates: { ...this.fx.rates, ...map } }; this.fxDays = Object.keys(this.fx.rates).sort(); this.cache('fx_usdils_v1', this.fx); return true;
    } catch { return false; }
  },
  // הלוגו הרשמי, רק כשאפשר להפוך אותו לצורה לבנה נקייה. אחרת נשארת האות
  async logo(t) {
    if (window.SNAPSHOT || !t) return null; if (t in this.logos) return this.logos[t];
    const img = new Image(); img.crossOrigin = 'anonymous'; img.src = `https://financialmodelingprep.com/image-stock/${encodeURIComponent(t)}.png`;
    let out = null;
    try {
      await img.decode(); const n = 128, c = document.createElement('canvas'), k = n / Math.max(img.width, img.height); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height); const px = g.getImageData(0, 0, c.width, c.height); let clear = 0; const all = px.data.length / 4;
      for (let i = 0; i < px.data.length; i += 4) { if (px.data[i + 3] < 40) clear++; px.data[i] = px.data[i + 1] = px.data[i + 2] = 255; }
      if (clear / all > 0.2 && clear / all < 0.97) { g.putImageData(px, 0, 0); out = c.toDataURL('image/png'); }
    } catch { return null; }
    this.logos[t] = out; this.cache('nx_logos', this.logos); return out;
  },
};
