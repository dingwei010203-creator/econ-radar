/* The only persistent private payload is the authenticated ciphertext below.
 * No password, CryptoKey, notes, or record count leave this closure/storage boundary.
 */
'use strict';
const Vault = (() => {
  const name = 'econ-radar.encrypted.v2';
  const legacy = 'econ-radar-private-jobs-v1';
  const iterations = 600000;
  const utf8 = new TextEncoder();
  const random = n => crypto.getRandomValues(new Uint8Array(n));
  const encode = bytes => {
    let s = '';
    for (let i=0;i<bytes.length;i+=8192) s+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(s);
  };
  const decode = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
  const params = iv => ({name:'AES-GCM',iv, additionalData:utf8.encode(name)});
  const read = () => localStorage.getItem(name);
  const old = () => localStorage.getItem(legacy);
  let key=null, salt=null, snapshot=null, epoch=0;
  const lock = () => { ++epoch; key=null; salt=null; snapshot=null; };
  async function derive(password, saltBytes) {
    const material=await crypto.subtle.importKey('raw',utf8.encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations,salt:saltBytes},
      material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  async function seal(data, k, s) {
    const iv=random(12);
    const bytes=await crypto.subtle.encrypt(params(iv),k,utf8.encode(JSON.stringify(data)));
    return JSON.stringify({format:name,salt:encode(s),iv:encode(iv),ciphertext:encode(new Uint8Array(bytes))});
  }
  async function open(raw,password) {
    const v=JSON.parse(raw);
    if(v?.format!==name || typeof v.ciphertext!=='string')throw Error('无法识别备份格式');
    const s=decode(v.salt), iv=decode(v.iv);
    if(s.length!==16||iv.length!==12)throw Error('无效备份');
    const k=await derive(password,s);
    const bytes=await crypto.subtle.decrypt(params(iv),k,decode(v.ciphertext));
    return {k,s,data:{version:1,...RadarCore.backup(new TextDecoder().decode(bytes))}};
  }
  async function store(raw, previous, ticket) {
    const change=()=>{
      if(epoch!==ticket || read()!==previous) throw Error('记录已锁定或已在其他窗口更新，请重新解锁。');
      localStorage.setItem(name,raw);
      if(read()!==raw)throw Error('保存失败，请检查浏览器存储。');
      snapshot=raw;
    };
    if(navigator.locks) await navigator.locks.request(name,change);
    else change();
    if(ticket!==epoch)throw Error('已锁定，请重新解锁。');
  }
  async function unlock(password, initial, imported) {
    const previous=read(), ticket=epoch;
    if(imported && previous!==null)throw Error('已存在本机记录，请先解锁后合并。');
    let raw=previous??imported;
    if(raw==null) {
      if(password.trim().length<12)throw Error('请设置至少 12 位的独立密码。');
      const s=random(16);
      raw=await seal(initial,await derive(password,s),s);
    }
    const decoded=await open(raw,password);
    if(ticket!==epoch||read()!==previous)throw Error('记录已变动。');
    if(previous===null)await store(await seal(decoded.data,decoded.k,decoded.s),null,ticket);
    if(ticket!==epoch)throw Error('记录已锁定。');
    key=decoded.k; salt=decoded.s; snapshot=read();
    return decoded.data;
  }
  async function write(data) {
    if(!key)throw Error('请先解锁。');
    const ticket=epoch, previous=snapshot;
    const raw=await seal(data,key,salt);
    await store(raw,previous,ticket);
  }
  return {name, read, old, lock, unlock, write, ready:()=>Boolean(key),
    recover:async(raw,password)=>(await open(raw,password)).data,
    forgetOld:raw=>{if(key&&read()===snapshot&&old()===raw)localStorage.removeItem(legacy);}};
})();
