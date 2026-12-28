const site = 'https://cncshaft.com';
const origins = [site, 'https://www.cncshaft.com'];
const keys = ['name','Last name','email','Country','Phone','Company','message','Page'];
const columns = ['first_name','last_name','email','country','phone','company','message','page'];
const limits = [200,200,254,150,100,300,12000,2048];
const delays = [300,900,3600,10800,21600,43200];

function parse(data) {
  if (!data || data._honey || typeof data.Reference !== 'string' ||
      !/^TY-[A-Z0-9]{6,14}-[A-Z0-9]{4,36}$/.test(data.Reference)) return;
  const values = keys.map(k => data[k] ?? '');
  if (values.some((v,i) => typeof v !== 'string' || v.length > limits[i] ||
      v.includes('\0') || (i !== 6 && /[\r\n]/.test(v)))) return;
  if (!values[6].trim() || !/^[^\s@]+@[^\s@]+$/.test(values[2])) return;
  try {
    const page = new URL(values[7]);
    if (!origins.includes(page.origin) || page.username || page.password || page.search || page.hash) return;
  } catch { return; }
  return [data.Reference, ...values];
}

async function notify(env, ref) {
  // Atomic claim. A crashed worker leaves a lease that expires in five minutes.
  const row = await env.DB.prepare(`UPDATE inquiries
    SET notification='sending', attempts=attempts+1, due=unixepoch()+300
    WHERE reference=? AND notification IN ('pending','sending')
      AND due<=unixepoch() AND status!='spam'
      AND NOT EXISTS (SELECT 1 FROM owner_config WHERE mail_digest IS NOT NULL)
      RETURNING *`).bind(ref).first();
  if (!row) return;
  const fields = Object.fromEntries(keys.map((key,i) => [key,row[columns[i]]]));
  const body = new URLSearchParams({...fields, Reference:ref, _template:'table',
    _subject:'CNCshaft inquiry [' + ref + ']', _url:row.page});
  let error = 'network';
  try {
    const response = await fetch('https://formsubmit.co/ajax/yczhanb@gmail.com', {
      method:'POST', body, headers:{Accept:'application/json',Origin:site,Referer:site+'/'},
      signal:AbortSignal.timeout(90000), redirect:'manual'
    });
    error = 'HTTP ' + response.status;
    if (response.ok) {
      error = 'unconfirmed';
      const result = await response.json();
      if ([true,'true'].includes(result?.success) && !/activat|confirm your email/i.test(result.message || '')) error = null;
    }
  } catch (err) {
    if (error === 'network' && ['TimeoutError','TypeError','AbortError','Error'].includes(err.name)) {
      error = 'network: ' + err.name;
    }
  }
  const delay = delays[row.attempts-1];
  await env.DB.prepare(`UPDATE inquiries SET notification=?, last_error=?,
    due=unixepoch()+?, accepted_at=CASE WHEN ?='accepted' THEN CURRENT_TIMESTAMP ELSE NULL END
    WHERE reference=? AND attempts=? AND notification='sending'`)
    .bind(error ? (delay ? 'pending':'failed') : 'accepted',error,delay || 0,
          error ? 'failed':'accepted',ref,row.attempts).run();
}

export default {
  async fetch(request,env) {
    const origin = request.headers.get('Origin');
    const headers = {'Cache-Control':'no-store','Vary':'Origin'};
    const reply = (status,data={}) => Response.json(data,{status,headers});
    if (new URL(request.url).pathname !== '/inquiries') return reply(404);
    if (!origins.includes(origin)) return reply(403);
    headers['Access-Control-Allow-Origin'] = origin;
    if (request.method === 'OPTIONS') {
      headers['Access-Control-Allow-Methods']='POST';
      headers['Access-Control-Allow-Headers']='Content-Type';
      return new Response(null,{status:204,headers});
    }
    if (request.method !== 'POST') return reply(405);
    if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return reply(415);
    if (Number(request.headers.get('Content-Length')) > 65536) return reply(413);
    try {
      const rate = await env.LIMIT.limit({key:request.headers.get('CF-Connecting-IP') || 'unknown'});
      if (!rate.success) return reply(429);
      let raw = '';
      const decoder = new TextDecoder();
      for await (const chunk of request.body || []) {
        raw += decoder.decode(chunk,{stream:true});
        if (raw.length > 65536) return reply(413);
      }
      let args;
      try { args = parse(JSON.parse(raw + decoder.decode())); } catch {}
      if (!args) return reply(400);
      const [ref,...values] = args;
      const result = await env.DB.prepare(`INSERT INTO inquiries
        (reference,first_name,last_name,email,country,phone,company,message,page)
        VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(reference) DO NOTHING`).bind(...args).run();
      if (!result.success) return reply(503);
      if (!result.meta.changes) {
        const existing = await env.DB.prepare('SELECT * FROM inquiries WHERE reference=?').bind(ref).first();
        if (!existing || columns.some((col,i) => existing[col] !== values[i])) return reply(409);
      }
      return reply(200,{saved:true,reference:ref});
    } catch { return reply(503); }
  },
  async scheduled(event,env) {
    // Never forward a customer's details to the old provider after the Gmail handover.
    if (await env.DB.prepare('SELECT 1 FROM owner_config WHERE mail_digest IS NOT NULL').first()) return;
    const {results} = await env.DB.prepare(`SELECT reference FROM inquiries
      WHERE notification IN ('pending','sending') AND due<=unixepoch()
        AND status!='spam' ORDER BY due LIMIT 5`).all();
    await Promise.all(results.map(row => notify(env,row.reference)));
  }
};
