// sw.js — קבצי האתר בלבד. נתוני היומן, המחירים וכל כתובת אחרת לא עוברים כאן.
// הדף עצמו: קודם הרשת, ואם היא לא עונה תוך חצי שנייה, העותק שבמכשיר. קבצים עם גרסה בכתובת: מהמכשיר.
const BOX = 'bloomfield-1', BASE = new URL('./', location.href).href;
const put = async (req, res) => { if (res.ok) await (await caches.open(BOX)).put(req, res.clone()); return res; };
// גרסה חדשה: מביאים את כל הקבצים שלה, ורק אז מוחקים את הישנים
async function fill(html, was) {
  const box = await caches.open(BOX), v = /BUILD = '(\w+)'/.exec(html)?.[1]; if (!v) return;
  const want = [...html.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map((m) => m[1]).concat('vendor/supabase.js?v=2.45.4', VIEWS.map((n) => `views/${n}.html?v=${v}`)).map((u) => BASE + u);
  await Promise.all(want.map(async (u) => { if (!await box.match(u)) { const r = await fetch(u); if (!r.ok) throw r.status; await box.put(u, r); } }));
  for (const r of await box.keys()) if (/[?]v=/.test(r.url) && !want.includes(r.url) && !(was && r.url.endsWith('=' + was))) await box.delete(r);
}
const VIEWS = ['portfolio', 'companies', 'research', 'idea', 'trades', 'trade', 'plan', 'summary', 'tax', 'settings', 'ibkr'];
async function page(e) {
  const old = await caches.match(BASE), was = old && /BUILD = '(\w+)'/.exec(await old.clone().text())?.[1]; // הגרסה הקודמת נשארת, כי ייתכן שהיא פתוחה עכשיו
  const net = fetch(BASE, { cache: 'no-cache' }).then(async (r) => { if (r.ok) { const html = await r.clone().text(); await fill(html, was); await put(BASE, r); } return r; });
  e.waitUntil(net.catch(() => {}));
  if (!old) return net;
  return Promise.race([net.catch(() => old), new Promise((ok) => setTimeout(() => ok(old), 500))]);
}
addEventListener('install', (e) => { skipWaiting(); e.waitUntil(fetch(BASE, { cache: 'no-cache' }).then(async (r) => { await fill(await r.clone().text()); await put(BASE, r); })); });
addEventListener('activate', (e) => e.waitUntil(clients.claim()));
addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(BASE)) return;
  if (e.request.mode === 'navigate') { if (u.pathname === new URL(BASE).pathname || u.pathname.endsWith('/index.html')) e.respondWith(page(e)); return; }
  if (u.searchParams.has('v') || /\.woff2$/.test(u.pathname)) e.respondWith(caches.match(e.request).then((c) => c || fetch(e.request).then((r) => put(e.request, r))));
});
