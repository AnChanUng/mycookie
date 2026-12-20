import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {existsSync} from 'node:fs';
const values=new Map();
globalThis.localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};
globalThis.window=new EventTarget();
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const errors=[],originalError=console.error;
console.error=(...a)=>{errors.push(a.join(' '));};
try{
 const {default:api}=await server.ssrLoadModule('/src/api.ts');
 let fail=false;const requests=[];
 api.defaults.adapter=async config=>{
  requests.push(config);
  if(fail)throw Object.assign(new Error('duplicate'),{response:{status:409,data:{error:'이미 사용 중인 닉네임입니다.'}}});
  return {data:{nickname:JSON.parse(config.data).nickname},status:200,statusText:'OK',headers:{},config};
 };
 const {changeNickname}=await server.ssrLoadModule('/src/sync.ts');
 localStorage.setItem('sync:account',JSON.stringify({nickname:'before',token:'same-token'}));
 fail=true;
 await assert.rejects(changeNickname('duplicate'));
 assert.equal(JSON.parse(localStorage.getItem('sync:account')).nickname,'before');
 fail=false;await changeNickname('after');
 assert.deepEqual(JSON.parse(localStorage.getItem('sync:account')),{nickname:'after',token:'same-token'});
 assert.equal(requests.at(-1).headers.Authorization,'Bearer same-token');
 for(const file of ['ipe-written-summary.pdf','ipe-written-review.pdf','sqld-concepts.pdf','ipe-silgi-theory.pdf','adsp-summary.pdf','bigdata-analyst-summary.pdf']){
  assert.equal(existsSync(`public/notes/${file}`),false,'no static public PDF copies');
  assert.equal(existsSync(`../backend/src/main/resources/private-notes/${file}`),false,'PDF must not be bundled in the backend');
 }
 assert.deepEqual(errors,[]);
 console.log('Membership passed: no packaged PDFs, nickname uniqueness and stable identity. No live network.');
}finally{await server.close();console.error=originalError;}
