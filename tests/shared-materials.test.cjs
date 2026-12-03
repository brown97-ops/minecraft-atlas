/* Integration of the real sync.js against a simulated Contents API and minimal UI ports.
   No browser, GitHub credentials, network, or repository writes are used. */
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const S=require('../sync-core.js');
const source=fs.readFileSync(require.resolve('../sync.js'),'utf8');
const initial=require('../restored-plan.json');
const clone=x=>structuredClone(x);
const fixture=()=>{const plan=clone(initial);plan.zones[0].materials=[{blockId:'minecraft:ice',name:'얼음',color:'#91b9ed',target:100,acquired:0}];return {plan,revision:1,puts:0,offline:false,race:null};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function settle(){await tick();await tick();await tick();}
class Element{
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.value='';this.textContent='';this.disabled=false;this.hidden=false;this.open=false;}
  append(...xs){this.children.push(...xs);}
  replaceChildren(...xs){this.children=[...xs];}
  setAttribute(){}
  focus(){}
  showModal(){this.open=true;}
  close(){this.open=false;}
  matches(){return false;}
  all(tag){return this.children.flatMap(x=>x instanceof Element?[...(x.tagName===tag?[x]:[]),...x.all(tag)]:[]);}
}
function storage(seed={}){const data=new Map(Object.entries(seed));return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),dump:()=>Object.fromEntries(data)};}
async function client(state,seed={}){
  const elements=new Map(),events=new Map(),editor=new Element('main');
  const $=id=>{if(!elements.has(id))elements.set(id,new Element(id.startsWith('sync-')&&['sync-conflicts','sync-connection'].includes(id)?'dialog':'div'));return elements.get(id);};
  const local=storage(seed),session=storage();
  const document={activeElement:new Element('body'),hidden:false,createElement:t=>new Element(t),querySelectorAll:()=>[editor],querySelector:()=>[...elements.values()].find(x=>x.tagName==='DIALOG'&&x.open)||null,addEventListener:()=>{}};
  const context={AtlasSyncCore:S,initial:initial.zones.map(({materials,...z})=>z),nodes:initial.zones.map(({materials,...z})=>z),selected:'rainbow',key:'test-atlas',drag:null,$,document,localStorage:local,sessionStorage:session,structuredClone,TextEncoder,TextDecoder,Uint8Array,AbortController,Date,console,
    btoa:s=>Buffer.from(s,'binary').toString('base64'),atob:s=>Buffer.from(s,'base64').toString('binary'),setTimeout,clearTimeout,setInterval:()=>0,render:()=>{},toast:()=>{},
    addEventListener:(name,fn)=>events.set(name,[...(events.get(name)||[]),fn]),
    fetch:async(url,options)=>{
      if(state.offline)throw new Error('offline');
      const response=(body,status=200)=>({ok:status===200,status,headers:{get:()=>null},json:async()=>body});
      if(!url.includes('/contents/'))return response({permissions:{push:true}});
      if(options.method==='PUT'){
        if(state.race){state.race(state);state.race=null;state.revision++;}
        const body=JSON.parse(options.body);
        if(body.sha!==String(state.revision))return response({},409);
        assert.equal(options.headers.Authorization,'Bearer simulated-token');
        state.plan=JSON.parse(Buffer.from(body.content,'base64').toString('utf8'));state.revision++;state.puts++;
        return response({content:{sha:String(state.revision)}});
      }
      return response({type:'file',encoding:'base64',sha:String(state.revision),content:Buffer.from(JSON.stringify(state.plan)).toString('base64')});
    }};
  context.window=context;vm.createContext(context);vm.runInContext(source,context,{filename:'sync.js'});await settle();
  return {context,$,local,session,editor,changed:()=>{for(const fn of events.get('atlas:change')||[])fn();},connect:async()=>{$('sync-token').value='simulated-token';await $('sync-connection-submit').onclick();},publish:()=>$('sync-publish').onclick(),refresh:()=>$('sync-refresh').onclick()};
}
const mat=c=>c.context.nodes[0].materials[0];

test('two editors preserve material target + acquired edits and original positions/notes in v4 API payload',async()=>{
  const state=fixture(),a=await client(state),b=await client(state);await a.connect();await b.connect();
  mat(a).target=200;a.changed();mat(b).acquired=37;b.changed();
  await a.publish();await b.publish();
  assert.equal(state.plan.version,4);assert.equal(state.plan.zones[0].materials[0].target,200);assert.equal(state.plan.zones[0].materials[0].acquired,37);
  assert.equal(state.plan.zones[0].x,initial.zones[0].x);assert.equal(state.plan.zones[0].note,initial.zones[0].note);
  await a.refresh();assert.equal(mat(a).acquired,37);
});
test('same quantity opens conflict UI and blocks writes; cancel preserves draft, explicit choice resumes save',async()=>{
  const state=fixture(),a=await client(state),b=await client(state);await a.connect();await b.connect();
  mat(a).target=200;a.changed();mat(b).target=300;b.changed();await a.publish();
  let pending=b.publish();await settle();assert.equal(state.puts,1);assert.ok(b.$('sync-conflicts').open);assert.ok(b.editor.inert);
  b.$('sync-cancel-conflicts').onclick();await pending;assert.equal(mat(b).target,300);assert.equal(state.puts,1);assert.equal(b.editor.inert,false);
  pending=b.publish();await settle();const select=b.$('sync-conflict-list').all('SELECT')[0];select.value='local';select.onchange();assert.equal(b.$('sync-apply-conflicts').disabled,false);b.$('sync-apply-conflicts').onclick();await pending;
  assert.equal(state.plan.zones[0].materials[0].target,300);assert.equal(state.puts,2);
});
test('409 race refetches fresh SHA and merges latest acquired quantity before retrying',async()=>{
  const state=fixture(),a=await client(state);await a.connect();mat(a).target=500;a.changed();state.race=s=>{s.plan.zones[0].materials[0].acquired=45;};
  await a.publish();assert.equal(state.puts,1);assert.equal(state.plan.zones[0].materials[0].target,500);assert.equal(state.plan.zones[0].materials[0].acquired,45);
});
test('offline failures preserve durable drafts and never persist tokens; reload restores material inputs',async()=>{
  const state=fixture(),a=await client(state);await a.connect();mat(a).target=1000;a.changed();state.offline=true;await a.publish();
  assert.equal(state.puts,0);assert.equal(mat(a).target,1000);assert.equal(a.$('sync-status').textContent,'공동 연결을 확인해주세요');
  const dump=a.local.dump();assert.ok(!JSON.stringify(dump).includes('simulated-token'));assert.ok(!JSON.stringify(a.session.dump()).includes('simulated-token'));
  const reloaded=await client(state,dump);assert.equal(mat(reloaded).target,1000);assert.equal(reloaded.$('sync-connect').textContent,'편집 연결');
});
test('legacy JSON loads with empty palettes; downgrade after material baseline blocks destructive shared save',async()=>{
  const state=fixture();state.plan.version=3;for(const z of state.plan.zones)delete z.materials;
  const a=await client(state);assert.equal(a.context.nodes[0].materials.length,0);assert.equal(a.$('sync-status').textContent,'✓ 공동 계획과 같아요');
  state.plan=fixture().plan;state.revision++;await a.refresh();await a.connect();mat(a).target=600;a.changed();
  state.plan.version=3;for(const z of state.plan.zones)delete z.materials;state.revision++;
  await a.publish();assert.equal(state.puts,0);assert.equal(mat(a).target,600);assert.match(a.$('sync-hint').textContent,/이전 형식/);
});
test('invalid material input prevents transport; explicit refresh locks editors until complete',async()=>{
  const state=fixture(),a=await client(state);await a.connect();a.context.AtlasMaterialUI={canProceed:()=>false};mat(a).target=700;a.changed();await a.publish();assert.equal(state.puts,0);
  a.context.AtlasMaterialUI.canProceed=()=>true;const pending=a.refresh();assert.equal(a.editor.inert,true);await pending;assert.equal(a.editor.inert,false);
});
