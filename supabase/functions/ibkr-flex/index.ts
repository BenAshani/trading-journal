// ibkr-flex — מושך דוח Flex מ-IBKR עבור המשתמש המחובר.
// המפתח וה-Query ID נקראים מהנתונים של המשתמש עצמו (דרך RLS), ולא עוברים בכתובת.
// חובה לפרוס עם אימות JWT פעיל.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const BASE = 'https://gdcdyn.interactivebrokers.com/Universal/servlet/FlexStatementService';
const UA = { 'User-Agent': 'trading-journal/1.0' };

const fail = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const xmlOut = (body: string, status = 200) =>
  new Response(body, { status, headers: { ...CORS, 'Content-Type': 'text/xml; charset=utf-8' } });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fail(405, 'use POST');

  const auth = req.headers.get('Authorization') || '';
  const apikey = req.headers.get('apikey') || '';
  const project = Deno.env.get('SUPABASE_URL');

  try {
    // מי שלא מחובר (כולל מי שיש לו רק את המפתח הציבורי) נעצר כאן
    const who = await fetch(`${project}/auth/v1/user`, { headers: { Authorization: auth, apikey } });
    if (!who.ok) return fail(401, 'not signed in');

    const row = await fetch(
      `${project}/rest/v1/journal_data?data_key=eq.tj_ibkr_cfg_v1&select=value&limit=1`,
      { headers: { Authorization: auth, apikey } });
    const cfg = row.ok ? (await row.json())[0]?.value : null;
    const t = cfg?.token, q = cfg?.queryId;
    if (!t || !q) return fail(400, 'missing IBKR token or Query ID in settings');

    const sendXml = await (await fetch(
      `${BASE}.SendRequest?t=${encodeURIComponent(t)}&q=${encodeURIComponent(q)}&v=3`, { headers: UA })).text();
    const ref = sendXml.match(/<ReferenceCode>([^<]+)<\/ReferenceCode>/)?.[1];
    if (!ref) return xmlOut(sendXml, 502);          // שגיאה של IBKR, מתורגמת בצד האתר

    // IBKR צריך לפעמים כמה שניות להפיק את הדוח
    for (let i = 0; i < 8; i++) {
      await new Promise(r => setTimeout(r, i === 0 ? 1000 : 2000));
      const xml = await (await fetch(
        `${BASE}.GetStatement?t=${encodeURIComponent(t)}&q=${encodeURIComponent(ref)}&v=3`, { headers: UA })).text();
      if (!xml.includes('<ErrorCode>1019</ErrorCode>') && !xml.includes('generation in progress')) return xmlOut(xml);
    }
    return fail(504, 'IBKR statement generation timed out');
  } catch {
    return fail(500, 'IBKR request failed');         // בלי פרטים, כדי שהכתובת עם המפתח לא תדלוף
  }
});
