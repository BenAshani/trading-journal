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
    if (!k) return toast(Store.status === 'ok' ? 'הכול שמור בענן' : 'אין כרגע חיבור לענן');
    if (window.SNAPSHOT) return toast('בעותק הניסיון אין חיבורים');
    if (k === K.ibCfg) { const c = Store.get(k, {}) || {}; return Sheet.open({ title: 'חיבור ל-IBKR', text: 'המפתח נשמר בענן שלך בלבד. שדה ריק משאיר את המפתח הקיים.', fields: [{ k: 't', label: 'מפתח חדש', ltr: 1, wide: 1 }, { k: 'q', label: 'Query ID', type: 'num', value: c.queryId || '' }], done: (v) => { Store.set(k, { ...c, queryId: v.q, ...(v.t ? { token: v.t } : {}) }); Store.saved(); } }); }
    Sheet.open({ title: name, text: 'שדה ריק משאיר את המפתח הקיים.', fields: [{ k: 't', label: 'מפתח חדש', ltr: 1, wide: 1 }], done: (v) => { if (v.t) { Store.set(k, v.t.replace(/[^\w-]/g, '')); Store.saved(); } } });
  }
}
