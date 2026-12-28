// ═══════════════════════════════════════════════════════════
//  db.js — Cloud sync layer (Supabase + localStorage)
//  All writes go to localStorage immediately and Supabase async.
//  On startup, pulls latest data from cloud before rendering.
// ═══════════════════════════════════════════════════════════

const DB_CFG_KEY = 'tj_cloud_cfg_v1';
let _sbClient = null;

// ── Config ──────────────────────────────────────────────────
function dbGetConfig() {
  try { return JSON.parse(localStorage.getItem(DB_CFG_KEY) || 'null'); }
  catch { return null; }
}

function dbSaveConfig(cfg) {
  localStorage.setItem(DB_CFG_KEY, JSON.stringify(cfg));
  _sbClient = null;
}

function dbGetUserId() {
  return dbGetConfig()?.uid || '';
}

function dbIsReady() {
  const c = dbGetConfig();
  return !!(c && c.url && c.key && c.uid);
}

// ── Supabase client ─────────────────────────────────────────
function _getClient() {
  if (_sbClient) return _sbClient;
  const c = dbGetConfig();
  if (!c || !c.url || !c.key) return null;
  try {
    _sbClient = window.supabase.createClient(c.url, c.key);
    return _sbClient;
  } catch(e) { console.warn('[db] Supabase init failed', e); return null; }
}

// ── Sign-in ──────────────────────────────────────────────────
// הנתונים בענן שייכים למשתמש מחובר בלבד. בלי כניסה אין קריאה ואין כתיבה.
async function dbSession() {
  const sb = _getClient();
  if (!sb) return null;
  try { const { data } = await sb.auth.getSession(); return data?.session || null; }
  catch (e) { console.warn('[db] session', e.message); return null; }
}

const _LOGIN_ERR = [
  [/invalid login credentials/i, 'הסיסמה לא נכונה, או שעוד לא נקבעה סיסמה'],
  [/email not confirmed/i, 'צריך לאשר את המייל שנשלח אליך, ואז להיכנס'],
  [/already registered/i, 'כבר נקבעה סיסמה לחשבון הזה. היכנס איתה'],
  [/password/i, 'הסיסמה חלשה מדי. נסה סיסמה ארוכה יותר'],
  [/rate limit|too many|seconds/i, 'יותר מדי ניסיונות. נסה שוב בעוד כמה דקות'],
  [/fetch|network/i, 'אין חיבור לאינטרנט'],
];
const _loginErr = m => (_LOGIN_ERR.find(([re]) => re.test(m || '')) || [0, 'הכניסה נכשלה: ' + m])[1];

// ממתין עד שיש משתמש מחובר. מציג את חלון הכניסה רק כשאין.
async function dbRequireLogin() {
  if (await dbSession()) return true;
  const box = document.getElementById('login');
  const form = document.getElementById('login-form');
  const pass = document.getElementById('login-pass');
  const msg = document.getElementById('login-msg');
  const go = document.getElementById('login-go');
  const swap = document.getElementById('login-swap');
  let first = false;
  document.getElementById('login-email').value = dbGetUserId();
  const paint = () => {
    document.getElementById('login-title').textContent = first ? 'בחירת סיסמה' : 'כניסה ליומן';
    document.getElementById('login-help').hidden = !first;
    pass.autocomplete = first ? 'new-password' : 'current-password';
    go.textContent = first ? 'לקבוע סיסמה' : 'להיכנס';
    swap.textContent = first ? 'כבר יש לי סיסמה' : 'פעם ראשונה? לבחור סיסמה';
    msg.textContent = '';
  };
  swap.onclick = () => { first = !first; paint(); pass.focus(); };
  paint();
  box.hidden = false;
  pass.focus();
  return new Promise(done => {
    form.onsubmit = async e => {
      e.preventDefault();
      if (first && pass.value.length < 10) { msg.textContent = 'לפחות 10 תווים'; return; }
      go.disabled = true; msg.textContent = '';
      const sb = _getClient();
      const cred = { email: dbGetUserId(), password: pass.value };
      let res;
      try {
        res = first
          ? await sb.auth.signUp({ ...cred, options: { emailRedirectTo: location.origin + location.pathname } })
          : await sb.auth.signInWithPassword(cred);
      } catch (err) { res = { error: err }; }
      go.disabled = false;
      if (res.error) { msg.textContent = _loginErr(res.error.message); return; }
      if (!res.data.session) {          // נרשם, ממתין לאישור המייל
        first = false; paint();
        msg.textContent = 'הסיסמה נקבעה. פתח את המייל שנשלח אליך, אשר, וחזור לכאן להיכנס';
        return;
      }
      pass.value = ''; box.hidden = true;
      done(true);
    };
  });
}

async function dbLogout() {
  await dbFlush();
  if (_dbFailed.size) { toast('⚠ יש שינויים שעוד לא נשמרו בענן. בדוק חיבור ונסה שוב'); return; }
  if (!confirm('להתנתק מהמכשיר הזה? הנתונים יימחקו ממנו ויישארו בענן.')) return;
  const { error } = await _getClient().auth.signOut({ scope: 'local' });
  if (error) { toast('⚠ ההתנתקות נכשלה. נסה שוב'); return; }
  Object.keys(localStorage)
    .filter(k => (k.startsWith('tj_') || k === 'tj-prep') && k !== DB_CFG_KEY)
    .forEach(k => localStorage.removeItem(k));
  location.reload();
}

// ── Write ────────────────────────────────────────────────────
// Fire-and-forget — caller doesn't need to await
const _dbPending = new Set();
const _dbFailed = new Map();      // key → הערך האחרון שלא הגיע לענן
function dbPush(key, value) {
  const sb = _getClient();
  const uid = dbGetUserId();
  if (!sb || !uid) return;
  const job = Promise.resolve(sb.from('journal_data').upsert(
    { user_id: uid, data_key: key, value: value, updated_at: new Date().toISOString() },
    { onConflict: 'user_id,data_key' }
  )).catch(error => ({ error })).then(({ error }) => {
    if (error) { _dbFailed.set(key, value); dbSetSyncStatus('error'); console.warn('[db] push error', key, error.message); }
    else if (_dbFailed.delete(key) && !_dbFailed.size) dbSetSyncStatus('ok');
  }).finally(() => _dbPending.delete(job));
  _dbPending.add(job);
}
async function dbFlush() {
  [..._dbFailed].forEach(([k, v]) => dbPush(k, v));
  await Promise.all([..._dbPending]);
}
window.addEventListener('online', () => { dbFlush(); });

// ── Read all from cloud → localStorage ──────────────────────
async function dbPullAll() {
  const sb = _getClient();
  const uid = dbGetUserId();
  if (!sb || !uid) return false;
  if (!await dbSession()) return false;   // בלי כניסה הענן מחזיר רשימה ריקה, לא שגיאה
  try {
    const { data, error } = await sb
      .from('journal_data')
      .select('data_key, value, updated_at')
      .eq('user_id', uid);
    if (error) throw error;
    if (data && data.length) {
      data.forEach(row => {
        // ערכים סקלריים (API key וכו') נשמרים ב-localStorage כמחרוזת גולמית —
        // JSON.stringify עליהם מוסיף גרשיים והורס את הערך (מפתח Finnhub שבור = אין מחירים)
        if (row.value === null || row.value === undefined) { localStorage.removeItem(row.data_key); return; }
        localStorage.setItem(row.data_key,
          typeof row.value === 'string' ? row.value : JSON.stringify(row.value));
      });
      console.log(`[db] Pulled ${data.length} keys from cloud`);
    } else {
      // ענן חדש וריק — מעלים אליו את מה שיש במכשיר
      await dbPushAll(Object.keys(localStorage).filter(k => (k.startsWith('tj_') || k === 'tj-prep') && k !== DB_CFG_KEY));
    }
    return true;
  } catch(e) {
    console.warn('[db] pullAll failed', e.message);
    return false;
  }
}

// ── Pull specific keys (e.g. after Claude wrote an analysis in the cloud) ──
// מחזיר את רשימת המפתחות ששונו בענן מאז הפעם האחרונה
async function dbPullKeys(keys) {
  const sb = _getClient();
  const uid = dbGetUserId();
  if (!sb || !uid || !keys.length) return [];
  try {
    const { data, error } = await sb.from('journal_data')
      .select('data_key, value, updated_at').eq('user_id', uid).in('data_key', keys);
    if (error) throw error;
    const changed = [];
    (data || []).forEach(row => {
      if (row.value === null || row.value === undefined) return;
      const next = typeof row.value === 'string' ? row.value : JSON.stringify(row.value);
      if (localStorage.getItem(row.data_key) !== next) { localStorage.setItem(row.data_key, next); changed.push(row.data_key); }
    });
    return changed;
  } catch (e) { console.warn('[db] pullKeys failed', e.message); return []; }
}

// ── Setup code (for sharing config between devices) ─────────
function dbGenSetupCode() {
  const cfg = dbGetConfig();
  if (!cfg) return '';
  try { return btoa(unescape(encodeURIComponent(JSON.stringify(cfg)))); }
  catch { return ''; }
}

function dbApplySetupCode(code) {
  try {
    const cfg = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
    if (!cfg.url || !cfg.key || !cfg.uid) return false;
    dbSaveConfig(cfg);
    return true;
  } catch { return false; }
}

// ── Push ALL current localStorage data to cloud (one-time migrate) ──
async function dbPushAll(keys) {
  const sb = _getClient();
  const uid = dbGetUserId();
  if (!sb || !uid) return false;
  const rows = [];
  keys.forEach(k => {
    const raw = localStorage.getItem(k);
    if (raw === null) return;
    let value; try { value = JSON.parse(raw); } catch { value = raw; }   // מפתחות נשמרים כטקסט רגיל
    rows.push({ user_id: uid, data_key: k, value, updated_at: new Date().toISOString() });
  });
  if (!rows.length) return true;
  try {
    const { error } = await sb.from('journal_data').upsert(rows, { onConflict: 'user_id,data_key' });
    if (error) throw error;
    console.log(`[db] Pushed ${rows.length} keys to cloud`);
    return true;
  } catch(e) {
    console.warn('[db] pushAll failed', e.message);
    return false;
  }
}

// ── Sync status indicator ────────────────────────────────────
function dbSetSyncStatus(state) {
  const el = document.getElementById('db-sync-status');
  if (!el) return;
  const map = {
    ok:      { icon: 'ti-cloud-check', color: 'var(--green)',  text: 'מסונכרן' },
    error:   { icon: 'ti-cloud-off',   color: 'var(--amber-t)', text: 'שגיאת סינכרון' },
    local:   { icon: 'ti-database',    color: 'var(--tx3)',    text: 'מקומי בלבד' },
    syncing: { icon: 'ti-loader-2',    color: 'var(--blue-t)', text: 'מסנכרן...' },
  };
  const s = map[state] || map.local;
  el.innerHTML = `<i class="ti ${s.icon}" style="font-size:13px;${state==='syncing'?'animation:spin 1s linear infinite':''}"></i>${s.text}`;
  el.style.color = s.color;
}

// ── Settings UI helpers ──────────────────────────────────────
function dbOpenSetup() {
  const cfg = dbGetConfig() || {};
  const urlEl  = document.getElementById('db-url');
  const keyEl  = document.getElementById('db-anon-key');
  const uidEl  = document.getElementById('db-user-id');
  const codeEl = document.getElementById('db-setup-code');
  if (urlEl)  urlEl.value  = cfg.url  || '';
  if (keyEl)  keyEl.value  = cfg.key  || '';
  if (uidEl)  uidEl.value  = cfg.uid  || '';
  if (codeEl) codeEl.value = '';
  document.getElementById('db-save-feedback')?.classList.remove('show');
}

async function dbSaveSettings() {
  const url = document.getElementById('db-url')?.value.trim().replace(/\/$/, '');
  const key = document.getElementById('db-anon-key')?.value.trim();
  const uid = document.getElementById('db-user-id')?.value.trim().toLowerCase();
  if (!url || !key || !uid) { toast('⚠ מלא את כל שדות הסינכרון'); return; }
  dbSaveConfig({ url, key, uid });

  location.reload();      // הטעינה מחדש פותחת את חלון הכניסה ומסנכרנת
}

async function dbApplyCode() {
  const code = document.getElementById('db-setup-code')?.value.trim();
  if (!code) { toast('⚠ הדבק קוד הגדרה'); return; }
  if (!dbApplySetupCode(code)) { toast('⚠ קוד לא תקין'); return; }
  toast('✓ ההגדרות נשמרו. מרענן');
  setTimeout(() => location.reload(), 800);
}

function dbCopyCode() {
  const code = dbGenSetupCode();
  if (!code) { toast('⚠ הגדר סינכרון תחילה'); return; }
  navigator.clipboard.writeText(code).then(() => toast('✓ קוד הגדרה הועתק!'));
}
