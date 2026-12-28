import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import worker from './worker.mjs';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('schema.sql',import.meta.url),'utf8'));
const env = {
  LIMIT:{limit:async () => ({success:true})},
  DB:{prepare(sql) {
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
db.close();
assert.equal((await post()).status,503);
console.log('PASS: write, deduplication, conflict, mail failure, retry, exhaustion, closed DB');
