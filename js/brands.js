// brands.js — צבעים ושמות של חברות, וסיפורים מצוירים לחברות שקיבלו כזה
const BRAND_COLORS = { ONDS: '#14305A', ORCL: '#C0402E', ASTS: '#2B2F6B', BE: '#2F7A3B', NVDA: '#3F7D00', QQQ: '#0B5FA5', MSFT: '#0067B8', CLS: '#00557F', BLZE: '#B3122B', SPCX: '#1D2A35', APLD: '#1B4D45', PLTR: '#101113', DELL: '#0672CB', AAOI: '#003B71', GOOG: '#1967D2', META: '#0A5BD3', AMZN: '#232F3E', TSLA: '#B5121B', AAPL: '#2C2C2E', AMD: '#00695C', VOO: '#8A1020', VUG: '#8A1020' };
const NAMES = { QQQ: 'נאסד״ק 100', VOO: 'S&P 500', SPY: 'S&P 500', VUG: 'מניות צמיחה', VTI: 'כל השוק האמריקאי', ORCL: 'Oracle', ONDS: 'Ondas', ASTS: 'AST SpaceMobile', NVDA: 'Nvidia', BE: 'Bloom Energy', SPCX: 'SpaceX', DELL: 'Dell', PLTR: 'Palantir' };
const companyName = (t) => (NAMES[t] || Calc.company(t)?.c.name || '').replace(/,?\s+(Inc|Corp|Corporation|Technologies Corp|Ltd|Plc)\.?$/i, '') || t;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), hex = (a) => '#' + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const blend = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
// חברה בלי צבע ידוע מקבלת גוון קבוע לפי האותיות שלה. הגוונים בין 40 ל-70 (צהוב) מדולגים
const colorOf = (t) => { if (BRAND_COLORS[t]) return BRAND_COLORS[t]; let n = 0; for (const c of t) n = (n * 31 + c.charCodeAt(0)) % 3301; const h = (n % 280) + 130, H = (h % 360) / 60, C = 0.42, X = C * (1 - Math.abs((H % 2) - 1)), m = 0.1, [r, g, b] = [[C, X, 0], [X, C, 0], [0, C, X], [0, X, C], [X, 0, C], [C, 0, X]][Math.floor(H)]; return hex([r, g, b].map((v) => (v + m) * 255)); };
const LUT_GREY = [[38, 42, 50], [142, 152, 168], [220, 226, 236]], LUT_LIGHT = [[44, 52, 66], [214, 221, 232], [255, 255, 255]];
function brandOf(t) {
  if (t === 'ONDS') return { bg: '#0A1728', line: '#2B3D58', soft: '#BCC9DB', text: '#E3E9F1', accent: '#C83A2C', pink: '#FF9C8F', hot: '#F0523F', lut: [[[14, 30, 56], [86, 126, 182], [214, 232, 255]], [[56, 12, 8], [222, 66, 48], [255, 190, 180]], LUT_GREY, LUT_LIGHT] };
  const c = rgb(colorOf(t)), dark = [9, 11, 15], white = [255, 255, 255], top = Math.max(...c, 1), vivid = c.map((v) => v * Math.min(3, 200 / top)), glow = blend(vivid, white, 0.12);
  return { bg: hex(blend(dark, c, 0.13)), line: hex(blend(dark, vivid, 0.34)), soft: hex(blend(vivid, white, 0.74)), text: hex(blend(vivid, white, 0.9)), accent: colorOf(t), pink: '#FF9C9C', hot: hex(glow), lut: [[blend([0, 0, 0], c, 0.45), glow, blend(glow, white, 0.7)], LUT_LIGHT, LUT_GREY, LUT_LIGHT] };
}
// הסיפור המצויר של Ondas: מספרים מהדוחות עד Q3 2026. שאר הטקסט מגיע מהיומן
const Stories = { ONDS: { points: [['$167.5M', 'המכירות ברבעון האחרון. בסוף 2025 הן היו 30 מיליון.'], ['49%', 'מהכסף מגיע משלושה לקוחות. ומי עוד רוצה את הלקוחות האלה?'], ['22%', 'נשאר אחרי הייצור. כל השאר הוא עלות.'], ['$820M', 'בקופה, והפעילות שורפת 141 מיליון ברבעון.', 'כל מדרגה בציור היא הכסף שנשרף ברבעון אחד. הראשונה היא Q4 2026, ובקצב הזה הקופה מתרוקנת ב-Q1 2028.'], ['+55%', 'מניות חדשות בתשעה חודשים. וזה לא הסיכון היחיד.']] } };
