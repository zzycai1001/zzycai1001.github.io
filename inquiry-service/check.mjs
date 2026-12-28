import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
import {digest,manage} from './management.mjs';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('schema.sql',import.meta.url),'utf8'));
db.exec(readFileSync(new URL('management.sql',import.meta.url),'utf8'));
const env = {
  LIMIT:{limit:async () => ({success:true})},
  DB:{batch(stmts){return stmts.map(s=>s.all());},prepare(sql) {
    const statement = db.prepare(sql);
    let args=[];
    return {
      bind(...a){ args=a; return this; },
      run(){ return {success:true,meta:statement.run(...args)}; },
      first(){ return statement.get(...args); },
      all(){ return {results:statement.all(...args)}; }
    };
  }}
};
const sample = {Reference:'TY-12345678-ABCDE',email:'demo@example.com',
  message:"Sample ' inquiry",Page:'https://cncshaft.com/contact/'};
const post = (obj=sample, origin='https://cncshaft.com') => worker.fetch(
  new Request('https://example.test/inquiries',{method:'POST',
    headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(obj)}),env);
const inbox = () => db.prepare('SELECT * FROM inbox').all();
let mails=0;
globalThis.fetch = async () => { mails++; return new Response('error',{status:500}); };
assert.equal((await post(sample,'https://example.org')).status,403);
assert.equal((await post({...sample,_honey:'spam'})).status,400);
assert.deepEqual(await (await post()).json(),{saved:true,reference:sample.Reference});
assert.equal(mails,0);
assert.equal((await post()).status,200);
assert.equal((await post({...sample,message:'other'})).status,409);
assert.equal(inbox().length,1);
await Promise.all([worker.scheduled({},env),worker.scheduled({},env)]);
assert.equal(mails,1);
assert.equal(inbox()[0].message,sample.message);
assert.equal(inbox()[0].last_error,'HTTP 500');
assert.equal(inbox()[0].notification,'pending');
const tick = async () => {
  db.exec('UPDATE inquiries SET due=0');
  await worker.scheduled({},env);
};
globalThis.fetch = async () => Response.json({success:'true'});
await tick();
assert.equal(inbox()[0].notification,'accepted');
await tick();
assert.equal(inbox()[0].attempts,2);
await post({...sample,Reference:'TY-12345678-BCDEF'});
globalThis.fetch = async () => { throw new Error('timeout'); };
for(let i=0;i<8;i++) await tick();
assert.equal(inbox()[0].notification,'failed');
assert.equal(inbox()[0].attempts,7);
assert.equal(inbox().length,2);
const owner=crypto.randomUUID(),relay='5'.repeat(64);
db.prepare('UPDATE owner_config SET key_digest=?').run(await digest(owner));
let cookie='';
const call = (path,obj={},auth='',origin='https://example.test')=>manage(new Request('https://example.test'+path,{
  method:'POST',headers:{Origin:origin,Cookie:cookie,Authorization:auth,'Content-Type':'application/json'},
  body:JSON.stringify(obj)}),env);
const action=(a,data)=>call('/admin/api/'+a,data);
assert.equal((await action('list')).status,401);
assert.equal((await action('login',{key:'unknown'})).status,401);
const login=await action('login',{key:owner});
assert.equal(login.status,200);
cookie=login.headers.get('set-cookie').split(';')[0];
assert.equal((await call('/admin/api/list',{},'','https://other.test')).status,403);
assert.equal((await (await action('list',{q:"' inq"})).json()).total,2);
const update={previous:'new',status:'contacted',reference:sample.Reference};
assert.equal((await action('status',update)).status,200);
assert.equal((await action('status',update)).status,409);
assert.equal((await (await action('list',{status:'contacted'})).json()).total,1);
assert.equal((await action('link',{fingerprint:await digest(relay)})).status,200);
const poll=()=>call('/notify',{action:'poll',quota:true},'Bearer '+relay);
assert.equal((await call('/notify',{action:'poll'})).status,401);
await post({...sample,Reference:'TY-12345678-CDEFG'});
const first=await (await poll()).json();
assert.deepEqual(first.refs,['TY-12345678-CDEFG']);
assert.deepEqual((await (await poll()).json()).refs,[]);
const ack=(batch,sent)=>call('/notify',{action:'ack',batch,sent},'Bearer '+relay);
assert.equal((await ack(first.batch,false)).status,200);
await tick();
assert.equal(inbox()[0].notification,'pending');
const second=await (await poll()).json();
assert.equal((await ack(first.batch,true)).status,200);
assert.equal(inbox()[0].notification,'sending');
assert.equal((await ack(second.batch,true)).status,200);
assert.equal(inbox()[0].notification,'accepted');
assert.equal((await action('logout')).status,200);
assert.equal((await action('list')).status,401);
console.log('PASS: login, filter, follow-up, Gmail activation, batch delivery, stale receipts, logout');
db.close();
assert.equal((await post()).status,503);
console.log('PASS: write, deduplication, conflict, mail failure, retry, exhaustion, closed DB');
