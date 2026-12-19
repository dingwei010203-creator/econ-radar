const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInNewContext}=require('node:vm');
const {webcrypto,randomUUID}=require('node:crypto');
const read=f=>readFileSync(join(__dirname,'..','web',f),'utf8');
const store=new Map();
function browser(){
  const localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  return runInNewContext(read('core.js')+'\n'+read('vault.js')+'\nVault',
    {crypto:webcrypto,TextEncoder,TextDecoder,btoa,atob,localStorage,navigator:{}});
}
test('ciphertext only, incorrect password rejected, backup restores with authenticated encryption',async()=>{
  const v=browser(),password=randomUUID(),note=randomUUID(),id=randomUUID();
  const data={version:1,jobs:[{id,school:'Example',stage:'面试',submission:'submitted',notes:note,feedId:'job-1'}]};
  await v.unlock(password,data);
  const raw=v.read();
  assert.equal(store.size,1);
  for(const token of [password,note,id,'Example','job-1','submitted'])assert(!raw.includes(token));
  v.lock();
  await assert.rejects(v.write(data));
  await assert.rejects(v.unlock(randomUUID()));
  assert(!v.ready());assert.equal(v.read(),raw);
  const copy=JSON.parse(raw);
  copy.ciphertext=(copy.ciphertext[0]==='J'?'F':'J')+copy.ciphertext.slice(1);
  await assert.rejects(v.recover(JSON.stringify(copy),password));
  store.clear();
  const restored=await v.unlock(password,null,raw);
  assert.equal(restored.jobs[0].notes,note);
  assert.equal(restored.jobs[0].feedId,'job-1');
  assert.equal(restored.jobs[0].submission,'submitted');
  assert.notEqual(v.read(),raw);
  const b=browser();
  await b.unlock(password);
  await v.write({...restored,keywords:'new'});
  await assert.rejects(b.write(restored));
  assert.equal((await b.recover(v.read(),password)).keywords,'new');
});
test('private storage never writes plaintext over a legacy copy',async()=>{
  const v=browser();store.clear();
  const legacy='econ-radar-private-jobs-v1';
  store.set(legacy,'old');
  await v.unlock(randomUUID(),{version:1,jobs:[]});
  assert.equal(v.old(),'old');
  v.forgetOld('changed');assert.equal(v.old(),'old');
  v.forgetOld('old');assert.equal(v.old(),null);
});
test('public snapshots stay data, with no mixed personal fields',()=>{
  const h=read('index.html');
  assert(!/<script[^>]*(?:public-jobs|conference-data|reference-data)/.test(h));
  assert.match(h,/form-action 'none'/);
  const raw=read('public-jobs.js').split('window.RADAR_PUBLIC_JOBS')[1].trim().replace(/^=\s*/,'').replace(/;$/,'');
  const snapshot=JSON.parse(raw);
  const allowed=new Set(['id','title','url','status','verification','publishedAt','sourceName','deadline','deadlineLabel','checkedAt','firstSeenAt','summary']);
  for(const row of snapshot.items)for(const k of Object.keys(row))assert(allowed.has(k));
  assert.equal(new Set(snapshot.items.map(x=>x.id)).size,snapshot.items.length);
});
