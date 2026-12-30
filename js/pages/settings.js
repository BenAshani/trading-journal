// settings.js — חלונית ההגדרות
class SettingsPanel extends UI.View {
  constructor(p) { super(p); this.state = { key: '' }; }
  renderVals() {
    const risk = Calc.risk(), set = (d) => () => { Store.set(K.risk, Math.max(25, Math.min(5000, risk + d))); Store.saved(); }, ok = '#FFFFFF', bad = '#FF4A5C', c = Store.get(K.ibCash), age = c?.ts ? gapDays(ymd(c.ts), today()) : null;
    const link = (name, on, yes, no, k) => ({ name, state: on ? yes : no, c: on ? ok : bad, go: () => this.key(name, k) });
    return { risk: '$' + risk, up: set(25), down: set(-25), fee: Store.num(K.fee, 2.5).toFixed(2), setFee: (e) => { Store.set(K.fee, num(e.target.value)); Store.saved(); },
      links: [link('IBKR', age !== null && age < 3, 'עודכן ' + ['היום', 'אתמול', 'לפני יומיים'][age], age === null ? 'לא מחובר' : 'עודכן ' + dayY(ymd(c.ts)), K.ibCfg), link('מחירים', !!Store.secret(K.finn) || !!window.SNAPSHOT, window.SNAPSHOT ? 'מ-28.12' : 'חיים', 'חסר מפתח', K.finn), link('גרפים', !!Store.secret(K.fmp) || !!window.SNAPSHOT, 'מחוברים', 'חסר מפתח', K.fmp), link('ענן', /ok|snapshot/.test(Store.status), window.SNAPSHOT ? 'עותק' : 'מסונכרן', 'לא מסונכרן', '')],
      backup: () => Act.backup(), restore: () => Act.restore(), out: () => Shell.logout(), trial: Store.TRIAL };
  }
  key(name, k) {
    if (window.SNAPSHOT) return toast('בעותק הניסיון אין חיבורים');
    if (!k) { const c = Store.local(K.cloud), code = btoa(unescape(encodeURIComponent(JSON.stringify({ url: c.url, key: c.key, uid: c.uid })))); return Sheet.open({ title: 'ענן', text: (Store.status === 'ok' ? 'הכול שמור בענן.' : 'יש שינויים שעוד לא הגיעו לענן.') + ' כדי לחבר מכשיר נוסף, מעתיקים את הקוד ומדביקים אותו שם. אחר כך נכנסים עם הסיסמה.', fields: [{ k: 'c', label: 'קוד למכשיר חדש', type: 'area', value: code }], ok: 'להעתיק את הקוד', done: () => { navigator.clipboard.writeText(code).then(() => toast('הקוד הועתק'), () => toast('אפשר לסמן את הקוד ולהעתיק ביד')); } }); }
    if (k === K.ibCfg) { const c = Store.get(k, {}) || {}; return Sheet.open({ title: 'חיבור ל-IBKR', text: 'המפתח נשמר בענן שלך בלבד. שדה ריק משאיר את המפתח הקיים.', fields: [{ k: 't', label: 'מפתח חדש', ltr: 1, wide: 1 }, { k: 'q', label: 'Query ID', type: 'num', value: c.queryId || '' }, ...(c.accounts || []).map((a, i) => ({ k: 'a' + i, label: 'חשבון ' + a, type: 'select', value: c.accountDest?.[a] || '', options: [['', 'לפי המניה'], ['trades', 'סווינג'], ['port', 'השקעות']] }))], extra: [{ label: 'לבדוק עכשיו', run: () => { Shell.to('/ibkr'); Sync.pull(); } }, { label: 'לטעון דוח מקובץ', run: () => Sync.file() }],
      done: (v) => { const n = { ...c, queryId: v.q, ...(v.t ? { token: v.t.replace(/\s/g, '') } : {}) }; if (c.accounts?.length) { n.accountDest = Object.fromEntries(c.accounts.map((a, i) => [a, v['a' + i]]).filter((x) => x[1])); if (JSON.stringify(n.accountDest) !== JSON.stringify(c.accountDest || {})) delete n.cashAccounts; } Store.set(k, n); Store.saved(); } }); }
    Sheet.open({ title: name, text: 'שדה ריק משאיר את המפתח הקיים.', fields: [{ k: 't', label: 'מפתח חדש', ltr: 1, wide: 1 }], done: (v) => { if (v.t) { Store.set(k, v.t.replace(/[^\w-]/g, '')); Store.saved(); } } });
  }
}
