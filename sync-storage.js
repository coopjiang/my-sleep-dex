// Web Crypto envelopes, per-browser credentials and the same-origin relay.
window.BoxSyncStorage = (() => {
  'use strict';
  const utf8=new TextEncoder(), text=new TextDecoder('utf-8',{fatal:true});
  function encode(bytes) {
    let s='';
    for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  function decode(value) {
    if(typeof value!=='string'||!/^[-\w]+$/.test(value)||value.length>4100000)throw Error('invalid');
    const bytes=Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),ch=>ch.charCodeAt(0));
    if(encode(bytes)!==value)throw Error('invalid');
    return bytes;
  }
  const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
  function checkKey(value) {
    try{if(value?.length===43&&decode(value).length===32)return value}catch{}
    throw Error('key');
  }
  const importKey=value=>crypto.subtle.importKey('raw',decode(checkKey(value)),'AES-GCM',false,['encrypt','decrypt']);
  const digest=async content=>encode(new Uint8Array(await crypto.subtle.digest('SHA-256',utf8.encode(content))));
  async function seal(key,context,value) {
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf8.encode(context)},key,utf8.encode(value));
    const data=new Uint8Array(13+bytes.byteLength);
    data[0]=1;data.set(iv,1);data.set(new Uint8Array(bytes),13);
    return encode(data);
  }
  async function open(key,context,value) {
    try{
      const data=decode(value);
      if(data[0]!==1||data.length<29)throw Error();
      const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(1,13),additionalData:utf8.encode(context)},key,data.slice(13));
      return text.decode(bytes);
    }catch{throw Error('key')}
  }
  // Only the recipient's repository name or relay capability travels with the
  // shared encryption key. A GitHub credential is always local to its device.
  const pairing=c=>'DEX1.'+encode(utf8.encode(JSON.stringify([c.provider,c.repo||c.key,c.secret])));
  function unpack(code,provider) {
    try{
      if(!code.startsWith('DEX1.')||code.length>600)throw Error();
      const [type,id,secret]=JSON.parse(text.decode(decode(code.slice(5))));
      if(provider!==type||!id||typeof id!=='string')throw Error();
      return {provider,secret:checkKey(secret),...(type==='github'?{repo:id}:{key:checkKey(id)})};
    }catch{throw Error('key')}
  }

  // IndexedDB clones non-extractable CryptoKeys. This keeps credentials out of
  // Box exports and localStorage. Same-origin application code must be trusted.
  function vault() {
    const name='my-sleep-dex.sync.v1', scope=name+':device';
    function access(mode,request) {
      return new Promise((resolve,reject)=>{
        const fail=()=>reject(Error('storage'));
        const op=indexedDB.open(name,1);
        op.onupgradeneeded=()=>op.result.createObjectStore('device');
        op.onerror=op.onblocked=fail;
        op.onsuccess=()=>{
          const db=op.result;
          try{
            const tx=db.transaction('device',mode);
            const task=request(tx.objectStore('device'));
            tx.oncomplete=()=>resolve(task.result);
            tx.onerror=tx.onabort=fail;
          }catch{fail()}finally{db.close()}
        };
      });
    }
    return {
      async load(){
        try{
          const record=await access('readonly',s=>s.get('link'));
          if(!record)return null;
          return JSON.parse(await open(record.device,scope,record.payload));
        }catch{throw Error('storage')}
      },
      async save(link){
        try{
          const device=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
          const payload=await seal(device,scope,JSON.stringify(link));
          await access('readwrite',s=>s.put({device,payload},'link'));
        }catch{throw Error('storage')}
      },
      // The read-only archive is already sealed for this pairing. Keep it out
      // of the small credential record rewritten on each acknowledgement.
      readArchive:()=>access('readonly',s=>s.get('fieldbook')),
      saveArchive:({version,data})=>access('readwrite',s=>s.put({version,data},'fieldbook')),
      clearArchive:()=>access('readwrite',s=>s.delete('fieldbook')),
      readRatings:()=>access('readonly',s=>s.get('ratings')),
      saveRatings:({version,data})=>access('readwrite',s=>s.put({version,data},'ratings')),
      clearRatings:()=>access('readwrite',s=>s.delete('ratings')),
      async clear(){
        await access('readwrite',s=>{
          s.delete('fieldbook');
          s.delete('ratings');
          return s.delete('link');
        });
      }
    };
  }
  async function request(url,options={}) {
    let response;
    try{
      response=await fetch(url,{mode:'same-origin',credentials:'same-origin',cache:'no-store',redirect:'error',
        referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000),...options});
    }catch{throw Error('offline')}
    if(response.status===204)return null;
    if(response.status===404&&!options.method&&url.startsWith('/api/box'))return {version:0};
    if(!response.ok)throw Error(({401:'auth',403:'auth',409:'conflict',413:'tooLarge',429:'rate'})[response.status]||'offline');
    try{return await response.json()}catch{throw Error('invalid')}
  }
  async function config(){
    const c=await request('box-sync-config.json');
    if(!['github','relay'].includes(c?.provider))throw Error('invalid');
    return {provider:c.provider,preview:c.provider==='relay'&&c.preview===true};
  }
  async function createKey(){
    const result=await request('/api/box/create',{method:'POST',headers:{'X-Dex-Preview':'1'}});
    return checkKey(result?.key);
  }
  function relay({key}) {
    const headers={'X-Dex-Key':checkKey(key)};
    return {
      async read(version){
        const obj=await request('/api/box'+(version?'?version='+version:''),{headers});
        if(obj===null&&version)return null;
        if(!Number.isSafeInteger(obj?.version)||obj.version<0)throw Error('invalid');
        return obj;
      },
      async write(version,data) {
        const result=await request('/api/box',{method:'PUT',headers:{...headers,'Content-Type':'application/json'},
          body:JSON.stringify({version,data})});
        if(result?.version!==version+1)throw Error('invalid');
        return result.version;
      }
    };
  }
  return {vault,checkKey,random,importKey,digest,seal,open,pairing,unpack,config,createKey,relay};
})();
