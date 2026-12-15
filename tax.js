// ═══════════════════════════════════════════════════════════
//  מס שנתי — רווח והפסד ממומש לשנת מס, בדולרים ובשקלים
// ═══════════════════════════════════════════════════════════
// כל מכירה שבוצעה בשנה הנבחרת: מימושים מיומן המסחר + מכירות מהתיק שלי
// (לא התיק של אבא). לכל מכירה: עלות, תמורה ורווח בדולרים, השער היציג ביום
// הקנייה וביום המכירה, ושני חישובים בשקלים:
//   • נומינלי — תמורה בשער המכירה פחות עלות בשער הקנייה.
//   • ריאלי — לפי הכלל ליחיד בנייר ערך הנקוב במטבע חוץ, שער המטבע משמש כמדד:
//     הרווח בדולרים כפול השער היציג ביום המכירה.
// זה אומדן לעזרה בהכנת הדוח, לא תחליף לדוח השנתי של IBKR או לרואה חשבון.

const TAX_FX_KEY    = 'fx_usdils_v1';        // מטמון שערים — בלי קידומת tj_ כדי שלא יסונכרן לענן
const TAX_CARRY_KEY = 'tj_tax_carry_v1';     // הפסד מועבר משנים קודמות, לפי שנה (₪)
const TAX_RATE      = 0.25;

let taxYear   = null;
let taxSource = 'all';                        // all · trades · portfolio
let taxFxBusy = false;
let taxFxErr  = '';

// ── שערים יציגים ──
function taxFxLoad() {
  try { return JSON.parse(localStorage.getItem(TAX_FX_KEY) || 'null') || { rates: {}, src: '' }; }
  catch { return { rates: {}, src: '' }; }
}
function taxFxSave(c) { try { localStorage.setItem(TAX_FX_KEY, JSON.stringify(c)); } catch {} }
let taxFx = taxFxLoad();
let taxFxDates = Object.keys(taxFx.rates).sort();

// השער היציג ביום נתון — ואם לא פורסם שער באותו יום (סופ"ש/חג), האחרון שפורסם לפניו
function taxRateOn(d) {
  if (!d || !taxFxDates.length) return null;
  let lo = 0, hi = taxFxDates.length - 1, ans = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (taxFxDates[m] <= d) { ans = m; lo = m + 1; } else hi = m - 1; }
  if (ans < 0) return null;
  const gap = (new Date(d + 'T12:00:00Z') - new Date(taxFxDates[ans] + 'T12:00:00Z')) / 864e5;
  return gap <= 7 ? taxFx.rates[taxFxDates[ans]] : null;
}

const taxShift = (d, days) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + days); return t.toISOString().slice(0, 10); };

// מושך שערים רק אם חסר שער לאחד התאריכים. מקור ראשון: בנק ישראל דרך Frankfurter;
// גיבוי: FMP (שער שוק, לא השער היציג — מסומן במסך).
async function taxEnsureRates(dates, force) {
  const need = dates.filter(Boolean).sort();
  if (!need.length) return;
  const missing = force || need.some(d => taxRateOn(d) === null);
  if (!missing || taxFxBusy) return;
  taxFxBusy = true; taxFxErr = '';
  const from = taxShift(need[0], -10);
  const to   = need[need.length - 1] > today() ? today() : need[need.length - 1];
  let got = null, src = '';
  try {
    const res = await fetch(`https://api.frankfurter.dev/v2/rates?base=USD&quotes=ILS&providers=boi&from=${from}&to=${to}`);
    if (res.ok) {
      const json = await res.json();
      const rows = Array.isArray(json) ? json : (json && json.rates) || [];
      const map = {};
      rows.forEach(r => { if (r && r.date && +r.rate > 0) map[r.date] = +r.rate; });
      if (Object.keys(map).length) { got = map; src = 'boi'; }
    }
  } catch (e) {}
  if (!got && typeof getFmpKey === 'function' && getFmpKey()) {
    const k = encodeURIComponent(getFmpKey());
    const urls = [
      `https://financialmodelingprep.com/stable/historical-price-eod/light?symbol=USDILS&from=${from}&to=${to}&apikey=${k}`,
      `https://financialmodelingprep.com/api/v3/historical-price-full/USDILS?from=${from}&to=${to}&apikey=${k}`,
    ];
    for (const url of urls) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const json = await res.json();
        const rows = Array.isArray(json) ? json : (json && json.historical) || [];
        const map = {};
        rows.forEach(r => { const v = +(r.price ?? r.close); if (r.date && v > 0) map[String(r.date).slice(0, 10)] = v; });
        if (Object.keys(map).length) { got = map; src = 'fmp'; break; }
      } catch (e) {}
    }
  }
  if (got) {
    // שער יציג של בנק ישראל גובר תמיד על שער שוק שנשמר קודם
    if (src === 'boi' || taxFx.src !== 'boi') taxFx.src = src;
    taxFx.rates = src === 'boi' ? { ...taxFx.rates, ...got } : { ...got, ...taxFx.rates };
    taxFxSave(taxFx);
    taxFxDates = Object.keys(taxFx.rates).sort();
  } else {
    taxFxErr = 'לא הצלחתי למשוך שערים יציגים. בדוק חיבור לאינטרנט ונסה שוב.';
  }
  taxFxBusy = false;
}

// ── איסוף המכירות ──
// עלות בשקלים לפי שקלול הקניות (עלות ממוצעת, כמו ביומן): כל קנייה בשער של יום הקנייה
function taxBuyRate(lots, saleDate) {
  const before = lots.filter(l => l.date && (!saleDate || l.date <= saleDate));
  const use = before.length ? before : lots;
  let usd = 0, ils = 0;
  for (const l of use) {
    const amt = (+l.price || 0) * (+l.qty || 0);
    const r = taxRateOn(l.date);
    if (!amt) continue;
    if (r === null) return null;
    usd += amt; ils += amt * r;
  }
  return usd > 0 ? ils / usd : null;
}

function taxMakeEvent({ src, id, ticker, dir, date, qty, price, pnl, lots, openDate, noDate }) {
  const gain  = +pnl || 0;
  const short = dir === 'Short';
  let proceeds, cost;
  if (short) { cost = (+price || 0) * qty; proceeds = cost + gain; }
  else       { proceeds = (+price || 0) * qty; cost = proceeds - gain; }
  return {
    src, id, ticker, dir, date, qty: +qty || 0, proceeds, cost, gain, lots,
    openDate: openDate || (lots[0] && lots[0].date) || '', short, noDate: !!noDate,
  };
}

function taxMyPortfolio() {
  if (typeof getMyPortfolio === 'function') return getMyPortfolio() || [];
  return (typeof ld === 'function') ? ld(SK.port) : [];
}

function taxAllEvents() {
  const evs = [];
  (typeof trades !== 'undefined' ? trades : []).forEach(t => {
    const dir  = t.dir || 'Long';
    const lots = (t.buys && t.buys.length) ? t.buys : [{ date: t.date, price: t.entry, qty: t.qty }];
    const reals = t.realizations || [];
    if (reals.length) {
      const mine = reals.map(r => taxMakeEvent({ src: 'trades', id: t.id, ticker: t.ticker, dir, date: r.date, qty: r.qty, price: r.price, pnl: r.pnl, lots, openDate: t.date }));
      // בעסקה סגורה ה-P&L הסופי כולל עמלה שלא נרשמה בשורות המימוש — נזקפת למכירה האחרונה
      if (t.status === 'closed' && t.pnl !== null && t.pnl !== undefined) {
        const resid = t.pnl - reals.reduce((s, r) => s + (+r.pnl || 0), 0);
        if (Math.abs(resid) > 0.005) {
          const last = mine[mine.length - 1];
          last.gain += resid;
          if (last.short) last.proceeds += resid; else last.cost -= resid;
        }
      }
      evs.push(...mine);
    } else if (t.status === 'closed' && t.pnl !== null && t.pnl !== undefined) {
      // עסקה שנסגרה דרך הטופס בלי מימושים — אין תאריך יציאה שמור, אז נזקפת ליום הכניסה
      const qty   = +t.qty || 0;
      const price = t.exit != null ? +t.exit : (qty ? (dir === 'Short' ? t.entry - t.pnl / qty : t.entry + t.pnl / qty) : 0);
      const ev = taxMakeEvent({ src: 'trades', id: t.id, ticker: t.ticker, dir, date: t.date, qty, price, pnl: t.pnl, lots, openDate: t.date, noDate: true });
      evs.push(ev);
    }
  });
  taxMyPortfolio().forEach(h => {
    const lots = (typeof holdingBuys === 'function') ? holdingBuys(h) : [{ date: h.date, price: h.avgCost, qty: h.qty }];
    (h.sales || []).forEach(s => {
      evs.push(taxMakeEvent({ src: 'portfolio', id: h.id, ticker: h.ticker, dir: 'Long', date: s.date, qty: s.qty, price: s.price, pnl: s.pnl, lots, openDate: h.date }));
    });
  });
  return evs.filter(e => e.date).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// מחשב את השדות בשקלים לכל מכירה לפי השערים שבמטמון
function taxPrice(e) {
  const rSell = taxRateOn(e.date);
  let rBuy, proceedsIls = null, costIls = null;
  if (e.short) {
    // שורט: המכירה בוצעה ביום הפתיחה והקנייה החוזרת ביום הסגירה
    rBuy = taxRateOn(e.openDate);
    if (rBuy !== null && rSell !== null) { proceedsIls = e.proceeds * rBuy; costIls = e.cost * rSell; }
  } else {
    rBuy = taxBuyRate(e.lots, e.date);
    if (rBuy !== null && rSell !== null) { proceedsIls = e.proceeds * rSell; costIls = e.cost * rBuy; }
  }
  const nominal = proceedsIls !== null ? proceedsIls - costIls : null;
  const real    = rSell !== null ? e.gain * rSell : null;
  const buyDates = e.short ? [e.openDate] : [...new Set(e.lots.filter(l => l.date && l.date <= e.date).map(l => l.date))];
  return { ...e, rSell, rBuy, proceedsIls, costIls, nominal, real, buyDates: buyDates.length ? buyDates : [e.openDate],
           mixed: nominal !== null && real !== null && Math.sign(Math.round(nominal)) !== Math.sign(Math.round(real)) && Math.abs(nominal - real) > 1 };
}

// ── הפסד מועבר ──
function taxCarryGet(y) { try { return +((JSON.parse(localStorage.getItem(TAX_CARRY_KEY) || '{}') || {})[y]) || 0; } catch { return 0; } }
function taxCarrySet(y, v) {
  let o = {};
  try { o = JSON.parse(localStorage.getItem(TAX_CARRY_KEY) || '{}') || {}; } catch {}
  const n = Math.max(0, parseFloat(v) || 0);
  if (n) o[y] = n; else delete o[y];
  if (typeof sv === 'function') sv(TAX_CARRY_KEY, o); else localStorage.setItem(TAX_CARRY_KEY, JSON.stringify(o));
  taxRender();
}

// ── עיצוב מספרים ──
const taxUsd = (n, sign) => n === null || n === undefined ? '—'
  : `<span dir="ltr">${sign && n > 0 ? '+' : n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>`;
const taxIls = (n, sign) => n === null || n === undefined ? '—'
  : `<span dir="ltr">${sign && n > 0 ? '+' : n < 0 ? '-' : ''}₪${Math.abs(n).toLocaleString('en', { maximumFractionDigits: 0 })}</span>`;
const taxCol = n => n === null || n === undefined ? 'var(--tx3)' : pnlCol(n);
const taxEsc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function taxSum(rows, f) { return rows.reduce((s, r) => s + (r[f] ?? 0), 0); }

// ── מסך ──
function taxYears(evs) {
  const ys = new Set(evs.map(e => +e.date.slice(0, 4)));
  ys.add(new Date().getFullYear());
  return [...ys].filter(Boolean).sort((a, b) => b - a);
}

function setTaxSource(s) { taxSource = s; taxRender(); }
function setTaxYear(y)   { taxYear = +y; taxRender(); }

async function taxRender(force) {
  const root = document.getElementById('tax-root');
  if (!root) return;
  const all = taxAllEvents();
  const years = taxYears(all);
  if (!taxYear || !years.includes(taxYear)) taxYear = years.includes(new Date().getFullYear()) ? new Date().getFullYear() : years[0];

  const ySel = document.getElementById('tax-year');
  if (ySel) ySel.innerHTML = years.map(y => `<option value="${y}"${y === taxYear ? ' selected' : ''}>${y}</option>`).join('');
  document.querySelectorAll('#tax-src-seg button').forEach(b => b.classList.toggle('on', b.dataset.src === taxSource));

  const yearEvs = all.filter(e => +e.date.slice(0, 4) === taxYear && (taxSource === 'all' || e.src === taxSource));

  // שערים: צריך את ימי המכירה ואת ימי הקנייה של כל מכירה בשנה
  const dates = [];
  yearEvs.forEach(e => { dates.push(e.date, e.openDate); e.lots.forEach(l => dates.push(l.date)); });
  if (force || dates.some(d => d && taxRateOn(d) === null)) {
    if (!taxFxBusy) {
      root.innerHTML = taxHtml(yearEvs.map(taxPrice), true);
      await taxEnsureRates(dates, force);
    }
  }
  root.innerHTML = taxHtml(yearEvs.map(taxPrice), false);
}

function taxHtml(rows, loading) {
  const y = taxYear;
  if (!rows.length) {
    return `<div class="card tax-empty"><div class="empty-state" style="padding:2.5rem"><i class="ti ti-receipt-tax"></i>
      <p>אין מכירות ב-${y}${taxSource === 'trades' ? ' ביומן המסחר' : taxSource === 'portfolio' ? ' בתיק ההשקעות' : ''}</p>
      <p class="bc-muted">מכירה נכנסת לשנה שבה בוצעה, גם אם הקנייה הייתה בשנה קודמת.</p></div></div>`;
  }
  const missing = rows.some(r => r.real === null || r.nominal === null);
  const gainsUsd  = rows.filter(r => r.gain > 0).reduce((s, r) => s + r.gain, 0);
  const lossesUsd = rows.filter(r => r.gain < 0).reduce((s, r) => s + r.gain, 0);
  const netUsd    = gainsUsd + lossesUsd;
  const realRows  = rows.filter(r => r.real !== null);
  const gainsIls  = realRows.filter(r => r.real > 0).reduce((s, r) => s + r.real, 0);
  const lossesIls = realRows.filter(r => r.real < 0).reduce((s, r) => s + r.real, 0);
  const netIls    = missing ? null : gainsIls + lossesIls;
  const nomIls    = missing ? null : taxSum(rows, 'nominal');
  const turnover  = rows.some(r => r.proceedsIls === null) ? null : taxSum(rows, 'proceedsIls');
  const h1 = rows.filter(r => r.date.slice(5, 7) <= '06'), h2 = rows.filter(r => r.date.slice(5, 7) > '06');
  const half = list => list.some(r => r.real === null) ? null : taxSum(list, 'real');
  const h1Net = half(h1), h2Net = half(h2);

  const carry    = taxCarryGet(y);
  const afterCar = netIls === null ? null : netIls - carry;
  const taxDue   = afterCar === null ? null : Math.max(0, afterCar) * TAX_RATE;
  const carryOut = afterCar === null ? null : Math.max(0, -afterCar);

  const srcNote = taxFx.src === 'fmp'
    ? 'שערים משוק המט״ח (FMP), לא השער היציג של בנק ישראל. לפני ההגשה כדאי לרענן.'
    : 'שערים יציגים של בנק ישראל.';
  const status = loading ? `<div class="tax-note"><i class="ti ti-loader-2 tax-spin"></i>מושך שערים יציגים…</div>`
    : taxFxErr ? `<div class="tax-note tax-note-warn"><i class="ti ti-alert-triangle"></i>${taxFxErr}</div>`
    : missing ? `<div class="tax-note tax-note-warn"><i class="ti ti-alert-triangle"></i>חסרים שערים לחלק מהתאריכים, אז הסכומים בשקלים חלקיים. לחץ "רענן שערים".</div>`
    : '';

  const card = (lbl, icon, val, sub, cls = '') => `<div class="s-card ${cls}"><div class="s-label"><i class="ti ti-${icon}"></i>${lbl}</div><div class="s-val">${val}</div>${sub ? `<div class="s-sub">${sub}</div>` : ''}</div>`;

  const summary = `<div class="tax-summary">
    ${card(`רווח ריאלי נטו ${y}`, 'scale', `<span style="color:${taxCol(netIls)}">${taxIls(netIls, true)}</span>`, `בדולרים ${taxUsd(netUsd, true)} · ${rows.length} מכירות`, 's-hero')}
    ${card('רווחים', 'trending-up', `<span style="color:var(--green)">${taxIls(gainsIls, true)}</span>`, taxUsd(gainsUsd, true))}
    ${card('הפסדים', 'trending-down', `<span style="color:var(--red)">${taxIls(lossesIls, true)}</span>`, taxUsd(lossesUsd, true))}
    ${card('מחזור מכירות', 'cash', taxIls(turnover), 'סך התמורה בשקלים, נדרש בדוח')}
    ${card('מחצית 1 (ינו׳–יוני)', 'calendar', `<span style="color:${taxCol(h1Net)}">${taxIls(h1Net, true)}</span>`, `${h1.length} מכירות`)}
    ${card('מחצית 2 (יולי–דצמ׳)', 'calendar', `<span style="color:${taxCol(h2Net)}">${taxIls(h2Net, true)}</span>`, `${h2.length} מכירות`)}
  </div>`;

  const taxBox = `<div class="card tax-calc">
    <div class="tax-calc-row"><span>רווח ריאלי נטו</span><b style="color:${taxCol(netIls)}">${taxIls(netIls, true)}</b></div>
    <div class="tax-calc-row"><label for="tax-carry">הפסד מועבר משנים קודמות</label>
      <span class="tax-carry-in"><span>₪</span><input id="tax-carry" type="number" min="0" step="1" inputmode="numeric" value="${carry || ''}" placeholder="0" onchange="taxCarrySet(${y}, this.value)"></span></div>
    <div class="tax-calc-row tax-calc-total"><span>אומדן מס (25%)</span><b>${taxIls(taxDue)}</b></div>
    ${carryOut ? `<div class="tax-calc-row"><span>הפסד שיעבור ל-${y + 1}</span><b>${taxIls(carryOut)}</b></div>` : ''}
    <p class="bc-muted tax-calc-foot">לפני קיזוז מול דיבידנדים ולפני זיכוי על מס שנוכה בחו״ל. דיבידנדים לא נרשמים ביומן, הם בדוח הדיבידנדים של IBKR.</p>
  </div>`;

  const srcLbl = s => s === 'portfolio' ? 'תיק' : 'יומן';
  const table = `<div class="card closed-table-card tax-table-card"><div class="tax-table-wrap"><table class="tax-table">
    <thead><tr>
      <th>תאריך מכירה</th><th>מניה</th><th>כמות</th><th>תאריך קנייה</th>
      <th>עלות $</th><th>תמורה $</th><th>רווח $</th>
      <th>שער קנייה</th><th>שער מכירה</th>
      <th>עלות ₪</th><th>תמורה ₪</th><th>נומינלי ₪</th><th>ריאלי ₪</th>
    </tr></thead>
    <tbody>${rows.map(r => `<tr>
      <td>${r.date}${r.noDate ? ' <i class="ti ti-info-circle tax-flag" title="לא נשמר תאריך יציאה לעסקה הזו, אז היא נזקפה ליום הכניסה. בדוק את התאריך מול IBKR."></i>' : ''}</td>
      <td><span class="tax-tkr">${taxEsc(r.ticker)}</span><span class="tax-src">${srcLbl(r.src)}${r.short ? ' · שורט' : ''}</span></td>
      <td>${r.qty}</td>
      <td>${r.buyDates.length > 1 ? `${r.buyDates[0]} <span class="tax-src">+${r.buyDates.length - 1}</span>` : (r.buyDates[0] || '—')}</td>
      <td>${taxUsd(r.cost)}</td><td>${taxUsd(r.proceeds)}</td>
      <td style="color:${taxCol(r.gain)}">${taxUsd(r.gain, true)}</td>
      <td>${r.rBuy !== null && r.rBuy !== undefined ? r.rBuy.toFixed(4) : '—'}</td>
      <td>${r.rSell !== null ? r.rSell.toFixed(3) : '—'}</td>
      <td>${taxIls(r.costIls)}</td><td>${taxIls(r.proceedsIls)}</td>
      <td style="color:${taxCol(r.nominal)}">${taxIls(r.nominal, true)}</td>
      <td style="color:${taxCol(r.real)}"><b>${taxIls(r.real, true)}</b>${r.mixed ? ' <i class="ti ti-alert-circle tax-flag" title="הרווח הנומינלי והריאלי בכיוונים הפוכים בגלל שינוי בשער הדולר. במקרה כזה כדאי לבדוק עם רואה חשבון איך לדווח."></i>' : ''}</td>
    </tr>`).join('')}</tbody>
    <tfoot><tr>
      <td colspan="6">סה״כ ${y}</td>
      <td style="color:${taxCol(netUsd)}">${taxUsd(netUsd, true)}</td>
      <td colspan="2"></td>
      <td>${taxIls(rows.some(r => r.costIls === null) ? null : taxSum(rows, 'costIls'))}</td>
      <td>${taxIls(turnover)}</td>
      <td style="color:${taxCol(nomIls)}">${taxIls(nomIls, true)}</td>
      <td style="color:${taxCol(netIls)}"><b>${taxIls(netIls, true)}</b></td>
    </tr></tfoot>
  </table></div></div>`;

  return `${status}${summary}
    <div class="tax-grid">${taxBox}
      <div class="card tax-how">
        <h3>איך זה מחושב</h3>
        <p><b>ריאלי:</b> הרווח בדולרים כפול השער היציג ביום המכירה. ליחיד, בנייר ערך הנקוב במטבע חוץ, שער המטבע משמש כמדד, ולכן זה הסכום שמדווחים.</p>
        <p><b>נומינלי:</b> התמורה בשער המכירה פחות העלות בשער הקנייה. מוצג להשוואה.</p>
        <p class="bc-muted">${srcNote} העלות לפי עלות ממוצעת, כמו ביומן. IBKR מחשב לפי FIFO, אז הדוח השנתי שלהם הוא המקור הקובע. זה אומדן, וכדאי שרואה חשבון יעבור עליו לפני ההגשה.</p>
      </div>
    </div>
    <section class="closed-sec">
      <div class="closed-sec-head"><h2>מכירות ב-${y}</h2><span class="bc-muted">${rows.length} שורות</span></div>
      ${table}
    </section>`;
}

// ── ייצוא CSV (לצירוף כפירוט מכירות לטופס 1325, או להעברה לרואה החשבון) ──
function taxExportCsv() {
  const rows = taxAllEvents()
    .filter(e => +e.date.slice(0, 4) === taxYear && (taxSource === 'all' || e.src === taxSource))
    .map(taxPrice);
  if (!rows.length) { toast('אין מכירות לייצוא'); return; }
  const n = (v, d = 2) => v === null || v === undefined ? '' : (+v).toFixed(d);
  const head = ['תאריך מכירה', 'מניה', 'מקור', 'כיוון', 'כמות', 'תאריכי קנייה', 'עלות $', 'תמורה $', 'רווח $',
                'שער קנייה', 'שער מכירה', 'עלות ₪', 'תמורה ₪', 'רווח נומינלי ₪', 'רווח ריאלי ₪', 'הערה'];
  const lines = rows.map(r => [
    r.date, r.ticker, r.src === 'portfolio' ? 'תיק' : 'יומן', r.dir, r.qty, r.buyDates.join(' '),
    n(r.cost), n(r.proceeds), n(r.gain), n(r.rBuy, 4), n(r.rSell, 3),
    n(r.costIls), n(r.proceedsIls), n(r.nominal), n(r.real),
    [r.noDate ? 'תאריך יציאה לא נשמר' : '', r.mixed ? 'נומינלי וריאלי בכיוונים הפוכים' : ''].filter(Boolean).join('; '),
  ]);
  const esc = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = '﻿' + [head, ...lines].map(l => l.map(esc).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `מכירות-${taxYear}${taxSource !== 'all' ? '-' + taxSource : ''}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
