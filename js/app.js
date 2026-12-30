// app.js — ניווט, כניסה, רענון מחירים
const Shell = {
  view: null, settings: null, seq: 0, path: '', trail: [],
  // באתר הכתובת מנהלת את הניווט. בעותק הניסיון, שאין לו כתובת משלו, הרשימה כאן מנהלת אותו
  to(h) { h = h.replace(/^#/, ''); if (!window.SNAPSHOT) { location.hash = h; return; } this.trail.push(this.path); this.path = h; this.go(); },
  back() { if (!window.SNAPSHOT) return history.length > 1 ? history.back() : this.to('/research'); this.path = this.trail.pop() || '/research'; this.go(); },
  // כתובת -> [תבנית, מחלקה, נתונים, לשונית]
  route(h) {
    const [a = '', b, c] = h.replace(/^#?\/?/, '').split('/').map(decodeURIComponent), t = (x) => (x || '').toUpperCase().replace(/[^A-Z0-9.\-]/g, '');
    if (a === 'dad') return ['portfolio', PortfolioPage, { who: 'dad' }, 'home'];
    if (a === 'research') return b ? ['research', ResearchPage, { ticker: t(b) }, 'full'] : ['companies', CompaniesPage, {}, 'research'];
    if (a === 'idea' && b) return ['idea', IdeaPage, { ticker: t(b) }, 'full'];
    if (a === 'trades') return ['trades', TradesPage, { only: t(b) }, 'trades'];
    if (a === 'trade' && b) return ['trade', TradePage, { id: b }, 'trades'];
    if (a === 'ibkr') return ['ibkr', IbkrPage, {}, 'trades'];
    if (a === 'plan') return ['plan', PlanPage, b === 'new' ? { ticker: t(c) } : { id: b }, 'trades'];
    if (a === 'summary') return ['summary', SummaryPage, {}, 'summary'];
    if (a === 'tax') return ['tax', TaxPage, { year: +b || undefined }, 'summary'];
    return ['portfolio', PortfolioPage, {}, 'home'];
  },
  async go() {
    const [name, C, props, tab] = this.route(window.SNAPSHOT ? this.path : location.hash), me = ++this.seq; this.view?.componentWillLeave?.(); this.close();
    const v = new C(props); await UI.template(name); if (me !== this.seq) return; this.view?.destroy();
    const host = document.createElement('div'); host.className = 'page'; host.dataset.page = name; $('view').replaceChildren(host); this.view = v;
    document.body.classList.toggle('full', tab === 'full'); document.querySelectorAll('[data-tab]').forEach((x) => (x.dataset.tab === tab ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current')));
    const dad = $('dad'); dad.hidden = tab !== 'home'; dad.innerHTML = props.who === 'dad' ? '<span>התיק&nbsp;</span>שלי' : '<span>התיק&nbsp;של&nbsp;</span>אבא'; dad.ariaLabel = props.who === 'dad' ? 'לתיק שלי' : 'לתיק של אבא'; dad.href = props.who === 'dad' ? '#/' : '#/dad';
    scrollTo(0, 0); await UI.mount(host, name, v); document.title = ({ portfolio: 'התיק', companies: 'מחקר', research: props.ticker, idea: props.ticker, trades: 'מסחר', ibkr: 'מה קרה ב-IBKR', trade: 'עסקה', plan: 'עסקה חדשה', summary: 'סיכום', tax: 'מס שנתי' })[name] + ' · Bloomfield';
  },
  async open() { const b = $('setbox'); b.hidden = false; $('shade').hidden = false; $('gear').setAttribute('aria-expanded', 'true'); this.settings = await UI.mount($('setview'), 'settings', new SettingsPanel()); $('setclose').focus(); },
  badge() { const n = Sync.stories().length, a = document.querySelector('[data-tab=trades]'); a.innerHTML = 'מסחר' + (n ? '<i class="count">' + n + '</i>' : ''); a.ariaLabel = n ? 'מסחר, ' + n + ' מחכות לאישור' : 'מסחר'; },
  close() { if ($('setbox').hidden) return; $('setbox').hidden = $('shade').hidden = true; $('gear').setAttribute('aria-expanded', 'false'); this.settings?.destroy(); this.settings = null; },
  async logout() { if (!Store.sb) return toast('בעותק הניסיון אין מה לנתק'); if (Store.failed.size) return toast('יש שינויים שעוד לא נשמרו בענן'); Sheet.ask('להתנתק מהמכשיר הזה?', 'הנתונים נשארים בענן.', 'להתנתק', async () => { const { error } = await Store.sb.auth.signOut({ scope: 'local' }); if (error) return toast('ההתנתקות נכשלה. אפשר לנסות שוב'); if (!Store.TRIAL) Object.keys(localStorage).filter((k) => /^(tj[_-]|nx_|bc_px)/.test(k) && k !== K.cloud).forEach((k) => localStorage.removeItem(k)); location.reload(); }); },
  gate(kind, msg = '') {
    $('view').innerHTML = kind === 'login' ? `<form class="gate"><h1 class="k">כניסה ליומן</h1><label><span>מייל</span><input class="field" dir="ltr" name="email" autocomplete="username" value="${esc(Store.uid)}" readonly></label><label><span>סיסמה</span><input class="field" dir="ltr" name="pass" type="password" autocomplete="current-password" required></label><p class="serr" role="alert">${esc(msg)}</p><button class="btn">להיכנס</button></form>`
      : kind === 'setup' ? `<form class="gate"><h1 class="k">מכשיר חדש</h1><p>צריך את קוד ההגדרה מהמכשיר הקודם. הוא נמצא שם בהגדרות, בלחיצה על "ענן".</p><label><span>קוד הגדרה</span><textarea class="field" dir="ltr" name="code" rows="4" required></textarea></label><p class="serr" role="alert">${esc(msg)}</p><button class="btn">להמשיך</button></form>`
      : `<div class="gate"><h1 class="k">היומן לא נטען</h1><p>${esc(msg)}</p><button class="btn" onclick="location.reload()">לנסות שוב</button></div>`;
    const f = $('view').querySelector('form'); if (!f) return;
    f.onsubmit = async (e) => { e.preventDefault(); const err = f.querySelector('.serr');
      if (kind === 'setup') { try { const c = JSON.parse(decodeURIComponent(escape(atob(f.code.value.trim())))); if (!c.url || !c.key || !c.uid) throw 0; localStorage.setItem(K.cloud, JSON.stringify(c)); return this.start(); } catch { err.textContent = 'הקוד לא תקין'; return; } }
      const b = f.querySelector('button'); b.disabled = true; const { error } = await Store.sb.auth.signInWithPassword({ email: Store.uid, password: f.pass.value }).catch((x) => ({ error: x })); b.disabled = false;
      if (error) { err.textContent = /invalid/i.test(error.message) ? 'הסיסמה לא נכונה' : /fetch|network/i.test(error.message) ? 'אין חיבור לאינטרנט' : 'הכניסה נכשלה. אפשר לנסות שוב'; return; } this.start(); };
  },
  async start() {
    const fast = !this.on && Store.quick(); if (fast) { await this.show(); }
    let r; try { r = await Store.load(); } catch (e) { return this.gate('error', e.message); } if (r !== 'ok') { this.view?.destroy(); this.view = null; document.body.classList.remove('ready'); return this.gate(r); }
    if (fast) Store.emit(); else await this.show();
    if (!this.net) { this.net = true; Sync.auto(); this.histories(); }
  },
  // מציג את הדף מהנתונים שיש עכשיו
  async show() {
    Market.init(); Sync.init(); $('trial').hidden = !Store.TRIAL; document.body.classList.add('ready'); await this.go(); if (this.on) return; this.on = true;
    let q = false; Store.subs.add(() => { if (q) return; q = true; queueMicrotask(() => { q = false; this.badge(); if (!this.view?.state?.edit) this.view?.render(); this.settings?.render(); }); });
    addEventListener('hashchange', () => this.go()); const tick = () => document.visibilityState === 'visible' && Market.refresh(Calc.allTickers()); tick(); setInterval(tick, 60e3); this.badge(); let left = 0;
    // חוזרים לאתר אחרי הפסקה: טוענים מחדש מהענן, כדי לא לשמור מעל שינוי ממכשיר אחר
    document.addEventListener('visibilitychange', async () => { if (document.visibilityState !== 'visible') { left = Date.now(); return; } tick(); if (Date.now() - left > 60e3 && Store.sb && !Store.failed.size && !$('sheet').open && !this.view?.state?.edit) { try { await Store.pull(); Store.emit(); } catch { /* נשאר מה שיש */ } } Sync.auto(); });
  },
  // סגירות יומיות אמיתיות, אחת אחת ברקע. עד שהן מגיעות הגרף מחבר בין המחירים הידועים
  async histories() { const fl = Calc.flows('me'); if (!fl.length) return; for (const t of ['VOO', ...new Set(fl.map((f) => f.t))]) if (await Market.history(t, addDays(fl[0].d, -7))) { Calc.reset(); Store.emit(); } },
};
if (window.SNAPSHOT) document.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#/"]'); if (a) { e.preventDefault(); Shell.to(a.getAttribute('href')); } });
$('gear').onclick = () => ($('setbox').hidden ? Shell.open() : Shell.close()); $('shade').onclick = $('setclose').onclick = () => { Shell.close(); $('gear').focus(); };
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('sheet').open) Shell.close(); });
Shell.start();

// עותק של קבצי האתר במכשיר, כדי שהפתיחה הבאה לא תחכה לרשת
if (!window.SNAPSHOT && navigator.serviceWorker) navigator.serviceWorker.register('sw.js').catch(() => { /* בלי עותק, הכול עובד כרגיל */ });
