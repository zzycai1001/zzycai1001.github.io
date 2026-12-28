const states = ['new','contacted','closed','spam'];
const notifications = ['pending','sending','accepted','failed'];
const filters = ['reference','first_name','last_name','company','email','phone','country','message','page'];
const cookie = '__Host-inbox';
const hex = bytes => Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
export const digest = async value => hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))));
const token = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const policy = {
  'Cache-Control':'private, no-store',
  'Referrer-Policy':'no-referrer',
  'X-Frame-Options':'DENY',
  'X-Content-Type-Options':'nosniff',
  'X-Robots-Tag':'noindex, nofollow',
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
};
const json = (data,status=200,extra={}) => Response.json(data,{status,headers:{...policy,...extra}});
const fail = status => json({ok:false},status);
const sessionCookie = (value,age) => ({'Set-Cookie':cookie+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age});

async function list(db, data) {
  const where = ['1=1'], args=[];
  for (const [key,col,allowed] of [['status','status',states],['mail','notification',notifications]]) {
    if (!data[key]) continue;
    if (!allowed.includes(data[key])) return fail(400);
    where.push(col+'=?');
    args.push(data[key]);
  }
  const q = String(data.q || '').trim();
  if (q.length > 300) return fail(400);
  if (q) {
    where.push('instr(lower('+filters.join(" || ' ' || ")+'),lower(?))>0');
    args.push(q);
  }
  const before = data.before || Number.MAX_SAFE_INTEGER;
  if (!Number.isSafeInteger(before) || before<1) return fail(400);
  const clause = ' FROM inquiries WHERE '+where.join(' AND ');
  const count = db.prepare('SELECT count(*) AS n'+clause);
  const [totals,items,cfg]=await db.batch([
    args.length ? count.bind(...args) : count,
    db.prepare('SELECT *'+clause+' AND id<? ORDER BY id DESC LIMIT 31').bind(...args,before),
    db.prepare('SELECT mail_digest IS NOT NULL AS active,last_sync FROM owner_config WHERE id=1')
  ]);
  const rows=items.results.slice(0,30);
  return json({rows,total:totals.results[0].n,next:items.results.length>30 ? rows.at(-1).id : null,
    provider:cfg.results[0].active?'gmail':'formsubmit',lastSync:cfg.results[0].last_sync});
}

async function admin(req,env,action,data) {
  const db=env.DB;
  if (action==='login') {
    const ip=req.headers.get('CF-Connecting-IP') || 'unknown';
    if (!(await env.LIMIT.limit({key:'login:'+ip})).success) return fail(429);
    if (typeof data.key!=='string' || data.key.length<32 || data.key.length>256) return fail(401);
    const verified=await db.prepare('SELECT id FROM owner_config WHERE id=1 AND key_digest=?')
      .bind(await digest(data.key)).first();
    if (!verified) return fail(401);
    const value=token();
    await db.batch([db.prepare('DELETE FROM owner_session WHERE expires<=unixepoch()'),
      db.prepare('INSERT INTO owner_session VALUES(?,unixepoch()+28800)').bind(await digest(value))]);
    return json({ok:true},200,sessionCookie(value,28800));
  }
  const raw=req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-inbox=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!raw) return fail(401);
  const key=await digest(raw);
  if (action==='logout') {
    await db.prepare('DELETE FROM owner_session WHERE digest=?').bind(key).run();
    return json({ok:true},200,sessionCookie('',0));
  }
  if (!await db.prepare('SELECT 1 FROM owner_session WHERE digest=? AND expires>unixepoch()').bind(key).first()) return fail(401);
  if (action==='list') return list(db,data);
  if (action==='status') {
    if (!states.includes(data.status) || !states.includes(data.previous) || typeof data.reference!=='string') return fail(400);
    const update=await db.prepare('UPDATE inquiries SET status=? WHERE reference=? AND status=?')
      .bind(data.status,data.reference,data.previous).run();
    return update.meta.changes ? json({ok:true}) : fail(409);
  }
  if (action==='link') {
    if (!/^[0-9a-f]{64}$/.test(data.fingerprint) || typeof data.fingerprint!=='string') return fail(400);
    await db.prepare('UPDATE owner_config SET pending_digest=? WHERE id=1').bind(data.fingerprint).run();
    return json({ok:true});
  }
  return fail(404);
}

// The notification client can only claim references and acknowledge its own batch.
async function mail(req,db,data) {
  const bearer=req.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!bearer) return fail(401);
  const hash=await digest(bearer);
  const config=await db.prepare('SELECT mail_digest,pending_digest FROM owner_config WHERE id=1').first();
  if (hash!==config.mail_digest && hash!==config.pending_digest) return fail(401);
  if (data.action==='poll') {
    if (hash===config.pending_digest) {
      await db.batch([
        db.prepare(`UPDATE inquiries SET due=unixepoch(),attempts=0,last_error=NULL
          WHERE notification='pending' AND EXISTS(SELECT 1 FROM owner_config WHERE pending_digest=?)`).bind(hash),
        db.prepare('UPDATE owner_config SET mail_digest=?,pending_digest=NULL,last_sync=unixepoch() WHERE pending_digest=?').bind(hash,hash)
      ]);
    }
    const alive=await db.prepare('UPDATE owner_config SET last_sync=unixepoch() WHERE id=1 AND mail_digest=?').bind(hash).run();
    if (!alive.meta.changes) return fail(401);
    if (!data.quota) return json({refs:[]});
    const batch=token();
    const [, , claimed]=await db.batch([
      db.prepare(`INSERT OR REPLACE INTO mail_claim(reference,batch)
        SELECT reference,? FROM inquiries WHERE notification IN ('pending','sending')
        AND status!='spam' AND due<=unixepoch() ORDER BY due,id LIMIT 25`).bind(batch),
      db.prepare(`UPDATE inquiries SET notification='sending',attempts=attempts+1,due=unixepoch()+600
        WHERE reference IN (SELECT reference FROM mail_claim WHERE batch=?)`).bind(batch),
      db.prepare('SELECT reference FROM mail_claim WHERE batch=?').bind(batch)
    ]);
    return json({batch,refs:claimed.results.map(r=>r.reference)});
  }
  if (data.action!=='ack' || hash!==config.mail_digest || !/^[a-f0-9]{64}$/.test(data.batch) ||
      typeof data.sent!=='boolean') return fail(400);
  const statement = data.sent ?
    "notification='accepted',accepted_at=CURRENT_TIMESTAMP,last_error=NULL" :
    `notification=CASE WHEN attempts>=7 THEN 'failed' ELSE 'pending' END,
     due=unixepoch()+CASE attempts WHEN 1 THEN 300 WHEN 2 THEN 900 WHEN 3 THEN 3600 WHEN 4 THEN 10800 WHEN 5 THEN 21600 ELSE 43200 END,
     last_error='Gmail send failed'`;
  await db.batch([
    db.prepare("UPDATE inquiries SET "+statement+" WHERE notification='sending' AND reference IN (SELECT reference FROM mail_claim WHERE batch=?)").bind(data.batch),
    db.prepare('DELETE FROM mail_claim WHERE batch=?').bind(data.batch)
  ]);
  return json({ok:true});
}

export async function manage(req,env,assets={}) {
  const url=new URL(req.url), path=url.pathname;
  if (req.method==='GET' && Object.hasOwn(assets,path)) {
    const [type,body]=assets[path];
    return new Response(body,{headers:{...policy,'Content-Type':type+'; charset=utf-8'}});
  }
  const relay=path==='/notify';
  if (req.method!=='POST' || (!relay && !path.startsWith('/admin/api/'))) return fail(404);
  if (!relay && req.headers.get('Origin')!==url.origin) return fail(403);
  if (req.headers.get('Content-Type')?.split(';')[0]!=='application/json') return fail(415);
  if (!req.body || Number(req.headers.get('Content-Length'))>4096) return fail(413);
  let data;
  try {
    let body='',size=0;
    const decoder=new TextDecoder();
    for await (const chunk of req.body) {
      size+=chunk.length;
      if (size>4096) return fail(413);
      body+=decoder.decode(chunk,{stream:true});
    }
    data=JSON.parse(body+decoder.decode());
    if (!data || typeof data!=='object') return fail(400);
  } catch {return fail(400);}
  try {
    return relay ? await mail(req,env.DB,data) : await admin(req,env,path.slice('/admin/api/'.length),data);
  } catch {return fail(503);}
}
