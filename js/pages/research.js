// research.js — ניתוח של חברה אחת. הציור משמאל הוא הכסף של החברה, והוא מתקדם עם הקריאה
const STAGES = { 1: 'שלב החלום', 2: 'שלב ההוכחה', 3: 'שלב הזינוק', 4: 'שלב הבריאות', 5: 'שלב המהפך', 6: 'תור הזהב', 7: 'המצאה מחדש' };
const FIELD_NAMES = { whoIs: 'מי החברה', businessModel: 'איך היא מרוויחה', competitors: 'המתחרים', partners: 'השותפות', stageNote: 'באיזה שלב היא', thesis: 'הטזה', bearCase: 'מה יכול להשתבש', triggers: 'מה צריך לקרות ומתי יוצאים' };
class ResearchPage extends UI.View {
  constructor(p) { super(p); this.t = p.ticker; this.state = { at: 0, sel: null, full: true, edit: false, logo: null }; this.el = null; this.cv = null; this.raf = 0; this.p = 0; this.b = null;
    this.scroller = (el) => { this.el = el; if (el && this.ro) { this.ro.observe(el); this.p = 0; this.onScroll(); } }; this.canvas = (el) => { this.cv = el; }; this.onScroll = () => { this.hot = performance.now(); this.kick(); };
    this.point = (e) => { if (!this.cv) return; const r = this.cv.getBoundingClientRect(), rw = r.width * this.part(); this.m = e.clientX < r.left + rw ? { x: (e.clientX - r.left) / rw, y: (e.clientY - r.top) / r.height } : null; this.hot = performance.now(); this.kick(); }; this.unpoint = () => { this.m = null; }; }
  componentDidMount() {
    this.mq = window.matchMedia('(prefers-reduced-motion: reduce)'); this.mq.addEventListener('change', this.onScroll);
    this.ro = new ResizeObserver(this.onScroll); if (this.el) this.ro.observe(this.el); this.build(); Market.logo(this.t).then((logo) => logo && this.setState({ logo })); document.fonts?.ready.then(this.onScroll); this.kick();
  }
  componentDidUpdate() { this.kick(); }
  componentWillUnmount() { cancelAnimationFrame(this.raf); this.ro?.disconnect(); this.mq?.removeEventListener('change', this.onScroll); }
  kick() { if (!this.raf) this.raf = requestAnimationFrame((t) => { this.raf = 0; this.frame(t); }); }
  go(i) { const s = this.el?.querySelector(`[data-sec="${i}"]`); if (s) this.el.scrollTo({ top: s.offsetTop, behavior: this.mq?.matches ? 'auto' : 'smooth' }); }
  // הציור מתרכז בצד שמאל, והחוטים שיוצאים ממנו ממשיכים חלש מאחורי הטקסט. בטלפון הוא תופס את כל הרוחב
  // בטלפון הציור הוא הרקע של כל המסך. הוא מלא ברווח שלפני כל פרק, ונמוג מתחת לטקסט. הרווח זז עם הגלילה, אז אין קו שחותך
  fade(cv, h, phone) {
    let m = ''; this.gaps = null; if (phone) { this.gaps = [];
      const el = this.el, y0 = el.scrollTop, lo = 0.13, st = [], put = (y, a) => st.push(`rgba(0,0,0,${a}) ${Math.max(st.length ? st.y : -999, y).toFixed(0)}px`) && (st.y = Math.max(st.y ?? -999, y)); put(-200, lo);
      el.querySelectorAll('[data-sec]').forEach((s) => { const a = s.offsetTop - y0, b = a + (s.querySelector('.lead > :not(.mark)')?.offsetTop ?? 0); if (b < -40 || a > h + 40) return; this.gaps.push([a, b]); put(a - 50, lo); put(a + 50, 1); put(b - 80, 1); put(b + 10, lo); });
      m = `linear-gradient(180deg,${st.join()}),linear-gradient(180deg,transparent,#000 46px)`;
    }
    if (m === this.maskWas) return; this.maskWas = m; this.mask0 ??= cv.style.maskImage || cv.style.webkitMaskImage; cv.style.webkitMaskImage = cv.style.maskImage = m || this.mask0; cv.style.webkitMaskComposite = m ? 'source-in' : ''; cv.style.maskComposite = m ? 'intersect' : '';
  }
  part() { return this.el && this.el.clientWidth <= 760 ? 1 : 0.53; }
  // הצבעים של כל חברה: רקע, החוטים של הכסף, מה שנשאר, אפור, ובהיר
  brand() { return this.B ||= brandOf(this.t); }
  // איפה בסיפור נמצאים: לפי הפרק שבאמצע המסך. בזמן קריאה הציור כמעט עומד, ובין פרקים הוא זז
  goal() {
    const el = this.el, v = el.clientHeight, mid = el.scrollTop + v * 0.5; let p = 0;
    el.querySelectorAll('[data-sec]').forEach((s) => { const i = +s.dataset.sec, a = s.offsetTop, h = s.offsetHeight; if (i) { const t = Math.max(0, Math.min(1, (mid - a + v * 0.3) / (v * 0.66))); p += (i - p) * t * t * (3 - 2 * t); }
      if (i < 6 && mid > a + v * 0.36) p = Math.max(p, i + 0.14 * Math.min(1, (mid - a - v * 0.36) / Math.max(1, h - v * 0.66))); });
    return Math.min(6, p);
  }
  build() {
    const own = Stories[this.t]; if (!own) return this.weave();
    const th = [], G = 6.2, rnd = (i) => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < 67; i++) { // מכירות: כל חוט 2.5 מיליון
      const slot = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * G, j = [[12, -9], [20, 0.42], [34, 0.62], [67, 0.84]].find((q) => i < q[0])[1], sd = Math.sign(slot) || 1, rank = Math.round(slot / G) + 33;
      const pts = j < 0 ? [[-9, slot]] : [[j - 0.55 - rnd(i) * 0.2, sd * (560 + rnd(i) * 260)], [j + rnd(i) * 0.04, slot]], sh = rank < 33 ? -44 : 44;
      pts.push([1.52, slot], [1.8, slot + sh], [2.24, slot + sh], [2.44, slot], [2.74, slot]);
      if (rank >= 26 && rank < 41) { const c = (rank - 33) * 10; pts.push([3.0, c], [3.8, c]); th.push({ pts, y0: -9, y1: 3.8, c: 1, w: 7.4, flat: 1, late: 2.6 }); }
      else { const e = rank < 26 ? 26 - rank : rank - 40; pts.push([3.2 + rnd(i) * 0.12, (rank < 26 ? -1 : 1) * (700 + e * 14)]); th.push({ pts, y0: -9, y1: 3.3, c: 0, w: 5 }); }
    }
    for (let i = 0; i < 82; i++) { const x = (i - 40.5) * 5.7, q = Math.floor((81 - i) / 14); th.push({ pts: [[3.64, x * 0.3], [3.84, x]], y0: 3.72, y1: 3.98 + q * 0.082, c: q % 2 ? 2 : 3, w: 4.9 }); } // קופה: כל חוט 10 מיליון
    for (let i = 0; i < 62; i++) { const old = i < 40, k = i - 40, fin = old ? (i - 19.5) * G : (k % 2 ? 1 : -1) * (124 + 10 + Math.floor(k / 2) * G), c = (i / 61 - 0.5) * 5; // מניות: 40 ותיקות ועוד 22 חדשות, אותו יחס כמו 100 ו-55
      th.push({ pts: old ? [[4.5, fin * 0.3], [4.68, fin], [5.36, fin], [5.53, c]] : [[4.5 + rnd(i) * 0.1, Math.sign(fin) * (560 + rnd(i) * 260)], [4.9 + rnd(i) * 0.04, fin], [5.36, fin], [5.53, c]], y0: old ? 4.56 : 4.5, y1: 9, c: old ? 0 : 1, w: 5 }); }
    this.th = th; this.rnd = rnd;
    const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)), ramp = (d, m, l) => Array.from({ length: 33 }, (_, i) => { const t = i / 32; return 'rgb(' + (t < 0.6 ? mix(d, m, t / 0.6) : mix(m, l, (t - 0.6) / 0.4)).join() + ')'; });
this.ramp = ramp;
  }
  x(pts, y) { if (y <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (y < pts[i][0]) { const a = pts[i - 1], b = pts[i], t = (y - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t); } return pts[pts.length - 1][1]; }
  frame(time) {
    const el = this.el, cv = this.cv; if (!el || !cv || !this.th) return;
    const B = this.brand(); if (this.lutFor !== B) { this.lutFor = B; this.lut = B.lut.map((q) => this.ramp(...q)); }
    const calm = this.mq?.matches, goal = this.goal(), moving = Math.abs(goal - this.p) > 0.001 || time - (this.hot || 0) < 600;
    if (!calm && !moving && time - (this.lastT || 0) < 32) return this.kick(); this.lastT = time;
    const t0 = performance.now(); this.p = calm || Math.abs(goal - this.p) < 0.0008 ? goal : this.p + (goal - this.p) * 0.14;
    const p = this.p, fw = cv.clientWidth, w = fw * this.part(), h = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1), T = calm ? 0 : time / 1000; if (!w) { this.p = goal; const at = +([...el.querySelectorAll('[data-sec]')].filter((q) => q.offsetTop <= el.scrollTop + 90).at(-1)?.dataset.sec ?? 0); if (at !== this.state.at) this.setState({ at }); return; } // בלי ציור: רק הלשונית מתעדכנת
    if (cv.width !== Math.round(fw * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(fw * d); cv.height = Math.round(h * d); }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, fw, h); g.lineCap = 'butt';
    const c01 = (v) => Math.max(0, Math.min(1, v)), ss = (t) => t * t * (3 - 2 * t), le = ss(c01((p - 5.25) / 0.6)), k = w < 560 ? Math.max(0.46, w / (Stories[this.t] ? 760 : 580)) : Math.min(1.12, w / 740), phone = fw <= 760, cx = w * (phone ? 0.5 : 0.47 + 0.383 * le), span = phone ? 1.5 : 0.92, top = p - span * (phone ? 0.25 : 0.5) + (phone && Stories[this.t] ? 0.13 * Math.exp(-(((p - 4) / 0.3) ** 2)) : 0); this.fade(cv, h, phone);
    // הבליטה: כמו כדור שמתגלגל מאחורי החוטים. היא הולכת אחרי העכבר, וכשאין עכבר היא נעה לבד
    const tgt = this.m || { x: 0.47 + 0.13 * Math.sin(T * 0.5), y: 0.5 + 0.24 * Math.cos(T * 0.37) }, q = this.b || tgt; this.b = calm ? { x: 0.5, y: 0.5 } : { x: q.x + (tgt.x - q.x) * 0.1, y: q.y + (tgt.y - q.y) * 0.1 };
    const bx = this.b.x * w, by = this.b.y * h, R = 118 * k, amp = 0.62 * (1 - le);
    const turn = (Stories[this.t] ? [[1.14, 1.5], [2.34, 2.7], [3.22, 3.62], [5.12, 5.42]] : [[0.3, 0.72], [2.3, 2.75], [3.25, 3.7], [5.12, 5.42]]), step = 8, rows = Math.ceil(h / step) + 1, lut = this.lut, prev = new Float32Array(this.th.length).fill(NaN);
    const col = (c, v) => lut[c][Math.max(0, Math.min(32, Math.round(v * 32)))];
    for (let r = 0; r <= rows; r++) {
      const y = r * step, Y = top + y / h * span; let ph = 0; for (const [a, b] of turn) if (Y > a) ph += Math.PI * ss(c01((Y - a) / (b - a))); if (Y > 3.68 && Stories[this.t]) ph -= 3 * Math.PI; const co = Math.cos(ph), si = Math.sin(ph), n = this.th.length;
      for (let u = 0; u < n; u++) {
        const i = u, o = this.th[i]; if (Y < o.y0 || Y > o.y1 || (Y < o.pts[0][0] && o.pts[0][0] > -5)) { prev[i] = NaN; continue; }
        const rel = this.x(o.pts, Y), wide = Math.min(1, Math.abs(rel) / 300), z = rel * si, wave = Math.sin(rel * 0.021 + Y * 8 - T * 0.55), pr = 1 / (1 - (z + 24 * wave * (1 - le)) / 760);
        let X = cx + rel * co * pr * k; const dx = X - bx, dy = y - by, bump = amp * Math.exp(-(dx * dx + dy * dy) / (2 * R * R)); X += dx * bump;
        const x0 = prev[i]; prev[i] = X; if (x0 !== x0) continue;
        let v = 0.5 + 0.2 * Math.cos(rel * 0.021 + Y * 8 - T * 0.55) + 0.2 * si * Math.sign(rel || 1) - 0.12 * (1 - Math.abs(co)) + bump * (0.35 - dx / R * 0.45 - dy / R * 0.3);
        const pulse = (Y * 1.1 - T * 0.1 + this.rnd(i)) % 1; if (!calm && (pulse < 0 ? pulse + 1 : pulse) < 0.028) v += 0.55;
        let c = o.c; if (o.late && Y < o.late) c = 0; let W = (o.flat && Y < 2.95 ? 5 + 2.4 * c01((Y - 2.74) / 0.21) : o.w) * k * pr * (1 + bump * 0.75); if (Y > 5.38) W *= 1 - 0.62 * c01((Y - 5.38) / 0.15);
        const y0 = y - step - 0.6;
        g.strokeStyle = col(c, v * 0.36); g.lineWidth = W; g.beginPath(); g.moveTo(x0, y0); g.lineTo(X, y); g.stroke();
        g.strokeStyle = col(c, v); g.lineWidth = W * 0.62; g.beginPath(); g.moveTo(x0 - W * 0.07, y0); g.lineTo(X - W * 0.07, y); g.stroke();
        g.strokeStyle = col(c, v + 0.34); g.lineWidth = W * 0.2; g.beginPath(); g.moveTo(x0 - W * 0.17, y0); g.lineTo(X - W * 0.17, y); g.stroke();
      }
    }
    g.textBaseline = 'middle'; const yy = (Y) => (Y - top) / span * h;
    const label = (Y, x, big, small, al) => { const y = yy(Y); if (y < -40 || y > h + 40 || (this.gaps && !this.gaps.some(([a, b]) => y > a + 20 && y < b - 45))) return; const X = cx + x * k, f = Math.round(42 * k), sf = Math.round(16 * Math.max(1, k)); g.textAlign = al; g.direction = 'ltr'; g.font = `400 ${f * 0.8}px Anton, sans-serif`; const bw = big ? g.measureText(big).width : 0;
      g.font = `600 ${sf}px "IBM Plex Sans Hebrew", sans-serif`; const ww = Math.max(bw, g.measureText(small).width) + 20, hh = (big ? f * 0.95 : 0) + sf * 1.7, L = al === 'right' ? X - ww : al === 'left' ? X : X - ww / 2; g.fillStyle = B.bg; g.fillRect(L, y - hh / 2, ww, hh);
      const tx = al === 'right' ? X - 10 : al === 'left' ? X + 10 : X; g.fillStyle = '#FFFFFF'; if (big) { g.font = `400 ${f * 0.8}px Anton, sans-serif`; g.fillText(big, tx, y - hh / 2 + f * 0.55); } g.direction = 'rtl'; g.font = `600 ${sf}px "IBM Plex Sans Hebrew", sans-serif`; g.fillStyle = B.soft; g.fillText(small, tx, y + hh / 2 - sf * 0.85); };
    const tell = Stories[this.t]; if (tell) {
    label(-0.12, -52, '$30.1M', 'Q4 2025', 'right'); label(0.52, -76, '$50.1M', 'Q1 2026', 'right'); label(0.73, -120, '$83.8M', 'Q2 2026', 'right'); label(1.02, 0, '$167.5M', 'Q3 2026', 'center');
    label(1.98, 154, '49%', 'שלושה לקוחות', 'center'); label(1.98, -154, '51%', 'כל השאר', 'center'); label(3.1, -84, '$36.9M', 'מה שנשאר', 'right'); label(3.03, 210, '', 'עלות הייצור', 'center');
    label(3.9, 0, '$820M', 'סוף Q3 2026', 'center');
    for (let s = 0; s < 6; s++) label(3.98 + s * 0.082 + 0.022, 234 - Math.min(82, (s + 1) * 14) * 5.7 + 12, '', ['Q4 2026', 'Q1 2027', 'Q2 2027', 'Q3 2027', 'Q4 2027', 'נגמר ב-Q1 2028'][s], 'left');
    label(5, 0, '100', 'המניות שהיו', 'center'); label(5, 214, '+55', 'חדשות', 'left');
    } else (this.tags || []).forEach((q) => label(...q));
    const L = el.querySelector('[data-last]'); if (L) { const a = c01((p - 5.72) / 0.22); L.style.opacity = a; L.style.visibility = a > 0.01 ? 'visible' : 'hidden'; }
    this.ms = performance.now() - t0; el.dataset.ms = this.ms.toFixed(1);
    const at = Math.round(p); if (at !== this.state.at) this.setState({ at });
    if (document.visibilityState === 'visible' && (!calm || goal !== this.p)) this.kick();
  }
  // חברה בלי סיפור מצויר: 100 חוטים הם כל דולר של מכירות. מה שהלך על הוצאות מתפצל, ומה שנשאר נשאר במרכז
  weave() {
    const q = this.quarter(), n = 60, G = 6.4, rnd = (i) => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); }, spent = q ? q.op / q.rev : null, keep = spent !== null && spent < 1 ? Math.max(1, Math.round((1 - spent) * n)) : 0, th = [];
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * G, c = (i / (n - 1) - 0.5) * 5, kept = i >= n - keep, k = i - (n - keep), pts = [[-9, x * 0.55], [0.35, x * 0.55], [0.7, x], [1.3, x]];
      if (keep) pts.push([1.62, kept ? 60 + k * G : -(n - keep) * G + i * G - 20], [2.3, kept ? 60 + k * G : -(n - keep) * G + i * G - 20]); pts.push([2.75, x], [4.2, x * 0.7], [4.7, x * 1.1], [5.36, x], [5.53, c]);
      th.push({ pts, y0: -9, y1: 9, c: kept ? 1 : 0, w: 5.2, late: 1.5 });
    }
    this.th = th; this.rnd = rnd; const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)); this.ramp = (d, m, l) => Array.from({ length: 33 }, (_, i) => { const t = i / 32; return 'rgb(' + (t < 0.6 ? mix(d, m, t / 0.6) : mix(m, l, (t - 0.6) / 0.4)).join() + ')'; });
    const out = spent === null ? 0 : Math.round(spent * 100); this.tags = spent === null ? [] : [[0.98, 0, '$100', 'של מכירות', 'center'], ...(keep ? [[1.95, -(n - keep) * G / 2 - 20, '$' + out, 'הוצאות', 'center'], [1.95, 60 + keep * G / 2, '$' + (100 - out), 'נשארו', 'center']] : [[1.95, 0, '$' + out, 'הוצאות על כל $100', 'center']])];
  }
  rec() { return Calc.company(this.t)?.c; }
  qs() { return (this.rec()?.quarters || []).map((q) => ({ ...q, name: (q.label || '').match(/Q\d\s*(FY)?\s*\d{4}/)?.[0] || q.label || 'רבעון', rev: num(q.revCurr), op: num(q.opCurr) })); }
  quarter() { return this.qs().find((q) => q.rev > 0 && q.op > 0); }
  first(html, max = 110) { const p = plain(html), m = p.match(/^.{20,}?[.!?](?=\s|$)/)?.[0] || p; return m.length <= max ? m : m.slice(0, max).replace(/\s+\S*$/, '') + '...'; }
  quarterHtml(q) {
    const ch = (a, b) => (num(b) ? sgp((num(a) / num(b) - 1) * 100) : ''), sgp = (n) => (n > 0 ? '+' : '−') + Math.abs(n).toFixed(0) + '%', row = (n, a, b, x) => (a === '' || a == null ? '' : `<tr><th>${n}</th><td><bdi dir="ltr">${num(a).toLocaleString('en-US')}</bdi></td><td><bdi dir="ltr">${b === '' || b == null ? '' : num(b).toLocaleString('en-US')}</bdi></td><td><bdi dir="ltr">${x}</bdi></td></tr>`);
    const t = row('הכנסות', q.revCurr, q.revPrev, ch(q.revCurr, q.revPrev)) + row('הוצאות', q.opCurr, q.opPrev, ch(q.opCurr, q.opPrev)) + row('רווח נקי', q.niCurr, q.niPrev, '');
    return `<details${q === this._top ? ' open' : ''}><summary><b dir="ltr">${esc(q.name)}</b><button type="button" data-q="${esc(q.id)}">לערוך</button></summary>${t ? `<table><thead><tr><th></th><th>הרבעון</th><th>שנה קודם</th><th>שינוי</th></tr></thead><tbody>${t}</tbody></table>` : ''}${q.forwardPE && q.forwardPE !== 'אין' ? `<p>מכפיל רווח עתידי: <bdi dir="ltr">${esc(q.forwardPE)}</bdi></p>` : ''}<div>${clean(q.text)}</div>${q.concl ? `<p><b>המסקנה:</b> ${clean(q.concl)}</p>` : ''}</details>`;
  }
  chapters() {
    const c = this.rec() || {}, f = c.fields || {}, qs = this.qs(), q = this.quarter(), st = Stories[this.t], stage = STAGES[c.stage], stageH = stage || plain(f.stageNote) ? `<h3>באיזה שלב החברה</h3>${stage ? `<p><b>${stage}</b></p>` : ''}${clean(f.stageNote)}` : ''; this._top = qs[0];
    const quarters = qs.length ? '<h3>הדוחות</h3>' + qs.map((x) => this.quarterHtml(x)).join('') : '', P = [clean(f.whoIs), clean(f.businessModel) || clean(f.howEarns), clean(f.competitors), clean(f.partners), clean(f.thesis), clean(f.bearCase), clean(f.triggers)];
    const grow = q && num(q.revPrev) ? (q.rev / num(q.revPrev) - 1) * 100 : null, mk = (name, big, ltr, lead, html, keys, note) => ({ name, big, ltr, heb: !ltr, lead, html, keys, note });
    const L = (h, no) => (plain(h) ? this.first(h) : no);
    if (st) { const pt = st.points; return [mk('החברה', this.t, 0, c.blurb || L(f.whoIs, ''), P[0] + (P[3] ? '<h3>השותפויות</h3>' + P[3] : ''), ['whoIs', 'partners']), mk('מכירות', pt[0][0], 1, pt[0][1], P[1] + quarters, ['businessModel']), mk('מתחרים', pt[1][0], 1, pt[1][1], P[2], ['competitors']), mk('רווחיות', pt[2][0], 1, pt[2][1], stageH, ['stageNote']), mk('קופה', pt[3][0], 1, pt[3][1], qs[0] ? '<h3>' + esc(qs[0].name) + '</h3>' + clean(qs[0].text) : '', [], pt[3][2]), mk('סיכונים', pt[4][0], 1, pt[4][1], P[5], ['bearCase']), mk('החלטה', 'ההחלטה', 0, 'המחירים, והסיבות מאחוריהם.', P[4] + P[6], ['thesis', 'triggers'])]; }
    return [mk('החברה', this.t, 0, c.blurb || L(f.whoIs, 'עוד לא נכתב מי החברה.'), P[0] + stageH, ['whoIs', 'stageNote']),
      mk('איך מרוויחה', grow !== null ? (grow > 0 ? '+' : '−') + Math.abs(grow).toFixed(0) + '%' : 'הכסף', grow !== null, grow !== null ? 'ההכנסות ב-' + iso(q.name) + ', לעומת אותו רבעון שנה קודם.' : L(P[1], 'עוד לא נכתב איך היא מרוויחה.'), P[1] + quarters, ['businessModel']),
      mk('מתחרים', 'המתחרים', 0, L(P[2], 'עוד לא נכתב מי המתחרים.'), P[2], ['competitors']), mk('שותפות', 'השותפות', 0, L(P[3], 'עוד לא נכתב עם מי היא עובדת.'), P[3], ['partners']), mk('טזה', 'הטזה', 0, L(P[4], 'עוד לא נכתב למה לקנות.'), P[4], ['thesis']), mk('סיכונים', 'הסיכונים', 0, L(P[5], 'עוד לא נכתב מה יכול להשתבש.'), P[5], ['bearCase']), mk('החלטה', 'ההחלטה', 0, 'המחירים, והסיבות מאחוריהם.', P[6], ['triggers'])];
  }
  // המחירים שכתובים בניתוח וברעיון, יחד עם מה שקורה בתיק
  prices() {
    const f = this.rec()?.fields || {}, txt = plain(f.thesis) + ' ' + plain(f.bearCase) + ' ' + plain(f.triggers), find = (re) => num(txt.match(re)?.[1]), h = Calc.holdings('me').find((x) => x.ticker === this.t && Calc.left(x) > 0), idea = Store.list(K.ideas).find((x) => x.ticker === this.t) || {}, now = Market.price(this.t);
    const o = [['bull', find(/תרחיש חיובי: כ-([\d.]+)/), 'התרחיש החיובי', 'המחיר אם גם ההכנסות וגם הרווחיות מגיעות ליעד.'], ['tgt', num(idea.tgt), 'מתחיל למכור', 'היעד שקבעת ברעיון.'], ['buy', h ? h.avgCost : num(idea.buy), h ? 'קנית כאן' : 'רוצה לקנות כאן', h ? cnt(Calc.left(h)) + ' מניות במחיר ממוצע.' + (h.notes ? ' ' + h.notes : '') : idea.why || ''], ['base', find(/תרחיש רגיל: כ-([\d.]+)/), 'התרחיש הרגיל', 'המחיר אם החברה עומדת ביעד ומתומחרת כמו המתחרות.'], ['now', now, 'עכשיו', h && now ? 'מאז הקנייה: ' + iso(pct1((now / h.avgCost - 1) * 100)) + '.' : 'המחיר בשוק כרגע.'], ['exit', num(idea.out) || find(/מחיר יציאה: כ-([\d.]+)/), 'כאן אני יוצא', idea.bad || 'מחיר היציאה שקבעת. לא מורידים אותו כשהמניה מתקרבת.'], ['bear', find(/שווה כ-([\d.]+) דולר/), 'התרחיש השלילי', 'המחיר אם הסיכונים מתממשים.']].filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
    return o;
  }
  // i = הפרק שבו פותחים את העריכה
  startEdit(i) {
    if (this.state.edit) { this.keep(); return this.setState({ edit: false }); }
    if (!this.rec()) Act.blankCompany(this.t); this.setState({ edit: true, full: true }, () => { if (i !== undefined) { const s = this.el?.querySelector(`[data-sec="${i}"]`); if (s) this.el.scrollTop = s.offsetTop; s?.querySelector('.editor')?.focus({ preventScroll: true }); } });
  }
  componentDidUpdate() { const nav = this.el?.parentNode.querySelector('nav'), on = nav?.querySelector('[aria-current="step"]'); if (!on || on === this.onNav) return; this.onNav = on; const a = nav.getBoundingClientRect(), b = on.getBoundingClientRect(); nav.scrollBy({ left: (b.left + b.right - a.left - a.right) / 2, behavior: this.mq?.matches ? 'auto' : 'smooth' }); }
  // שומר רק פרקים שבאמת השתנו
  keep() { const f = {}; this.el.querySelectorAll('[data-key]').forEach((e) => { if (e.dataset.was !== e.innerHTML) f[e.dataset.key] = clean(e.innerHTML); }); if (Object.keys(f).length) Act.patchCompany(this.t, (c) => { c.fields = { ...c.fields, ...f }; }); }
  componentWillLeave() { if (this.state.edit) this.keep(); }
  renderVals() {
    const s = this.state, B = this.brand(), all = this.chapters().map((c, i) => ({ ...c, i })), story = !!Stories[this.t], sig = JSON.stringify(this.quarter() || 0); if (this.sig !== undefined && this.sig !== sig) this.build(); this.sig = sig;
    const raw0 = this.prices(), written = (c) => story || !!c.html || (c.i === 6 && raw0.length), bare = !s.edit && !all.some((c) => c.html), C = s.edit ? all : all.filter(written), miss = s.edit ? [] : all.filter((c) => !c.html && !story), cur = C.filter((c) => c.i <= s.at).at(-1)?.i ?? C[0]?.i, plainPage = !story && !this.quarter(), f = this.rec()?.fields || {}, raw = raw0, hi = raw[0]?.[1] || 1, lo = raw.at(-1)?.[1] || 0, sel = s.sel || (raw.some((x) => x[0] === 'now') ? 'now' : raw[0]?.[0]); let last = -99;
    const px = Market.price(this.t), h = Calc.holdings('me').find((x) => x.ticker === this.t && Calc.left(x) > 0), pc = Market.quotes[this.t]?.pc;
    const marks = raw.map(([id, v, name, text]) => { const y = Math.max(8 + (hi - v) / (hi - lo || 1) * 86, last + 11); last = y; const on = sel === id; return { id, name, text, on, price: f2(v), top: Math.min(99, y).toFixed(1) + '%', tick: id === 'exit' ? B.hot : '#FFFFFF', bg: on ? '#FFFFFF' : 'transparent', ink: on ? B.bg : '#FFFFFF', pick: () => this.setState({ sel: id }) }; });
    const chg = h && px ? (px / h.avgCost - 1) * 100 : px && pc ? (px / pc - 1) * 100 : null;
    return { bare, page: !bare, hasMiss: miss.length > 0, miss: miss.map((c) => ({ name: c.name, go: () => this.startEdit(c.i) })), start: () => this.startEdit(0), coName: companyName(this.t) === this.t ? '' : companyName(this.t), own: h ? [['מניות', cnt(Calc.left(h))], ['קנית במחיר', f2(h.avgCost)], ...(px ? [['עכשיו', f2(px)], ['הרווח', sg((px - h.avgCost) * Calc.left(h)) + ' (' + pct1((px / h.avgCost - 1) * 100) + ')']] : [])].map(([k, v]) => ({ k, v })) : [], why: h?.notes || '',
      cls: 'fl' + (s.at === 6 ? ' end' : '') + (plainPage ? ' plain' : '') + (s.edit ? ' editing' : ''), theme: `--bg:${B.bg};--line:${B.line};--soft:${B.soft};--text:${B.text};--accent:${B.accent};--pink:${B.pink}`, scroller: this.scroller, canvas: this.canvas, onScroll: this.onScroll, point: this.point, unpoint: this.unpoint, marks, sel: marks.find((m) => m.on) || { text: 'עוד אין מחירים. אפשר לכתוב אותם ברעיון ההשקעה.' },
      t: this.t, aria: 'הניתוח של ' + this.t, price: px ? f2(px) : '', chg: chg === null ? '' : pct1(chg), chgC: chg >= 0 ? '#7FE0A8' : 'var(--pink)', back: () => { Shell.back(); }, plan: '#/plan/new/' + this.t, idea: '#/idea/' + this.t, tv: 'https://www.tradingview.com/chart/?symbol=' + this.t,
      logo: s.logo, letter: s.logo ? '' : (this.rec()?.name || this.t)[0], full: s.full, fullLabel: s.full ? 'רק העיקר' : 'הניתוח המלא', editLabel: s.edit ? 'לשמור' : this.rec() ? 'לערוך' : 'להתחיל ניתוח', editGo: () => this.startEdit(), editing: s.edit, addQ: () => Act.quarter(this.t), info: () => Act.companyInfo(this.t), del: () => Act.deleteCompany(this.t), print: () => window.print(), ask: () => Act.askClaude(this.t), has: !!this.rec(),
      toggleFull: () => { const at = s.at; this.setState({ full: !s.full }, () => { const e = this.el?.querySelector(`[data-sec="${at}"]`); if (e) this.el.scrollTop = e.offsetTop; this.onScroll(); }); },
      onBody: (e) => { const b = e.target.closest('[data-q]'); if (b) { e.preventDefault(); Act.quarter(this.t, b.dataset.q); } },
      secs: C.map((c, n) => ({ ...c, first: !c.i, rest: !!c.i, last: c.i === 6, end: n === C.length - 1, showBody: s.full && !s.edit && !!c.html, showEdit: s.edit, fields: s.edit ? c.keys.map((k) => ({ k, name: FIELD_NAMES[k], label: c.keys.length > 1 ? FIELD_NAMES[k] : '', init: (el) => { if (el) { el.innerHTML = clean(f[k]); el.dataset.was = el.innerHTML; } } })) : [] })),
      stops: C.map((c) => { const i = c.i, on = cur === i; return { name: c.name, cur: on ? 'step' : 'false', line: on ? B.hot : 'transparent', ink: on ? '#FFFFFF' : B.soft, w: on ? 700 : 500, go: () => this.go(i) }; }) };
  }
}
