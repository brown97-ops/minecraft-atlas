const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('../materials-core.js');
const S=require('../sync-core.js');
const current=require('../restored-plan.json');
const zone=(id,materials=[])=>({...current.zones[0],id,materials});
const item=(id,target=null,acquired=null)=>({...M.createMaterial(id),target,acquired});
const leaf=(result,id)=>result.resources.find(r=>r.blockId==='minecraft:'+id)?.count||0;
const json=x=>JSON.parse(JSON.stringify(x));

test('legacy arrays/v3 wrappers migrate to empty palettes; v4 JSON round trip preserves quantities and all zone fields',()=>{
  const old=current.zones.map(({materials,...z})=>z);
  for(const value of [old,{title:'계획',version:3,zones:old}]){
    const migrated=S.normalizePlan(value);assert.equal(migrated.length,17);
    for(let i=0;i<17;i++){assert.deepEqual(migrated[i].materials,[]);const {materials,...z}=migrated[i];assert.deepEqual(z,old[i]);}
  }
  const plan=S.normalizePlan(current);plan[0].materials=[item('red_concrete',1729,64),item('glass',null,0)];
  const exported={version:4,zones:plan};assert.ok(S.samePlan(S.normalizePlan(json(exported)),plan));
  assert.equal(plan[0].materials[1].target,null);assert.equal(plan[0].materials[1].acquired,0);
  assert.throws(()=>S.normalizePlan({version:5,zones:old}));
});
test('rejects malformed/negative/fractional/overflow/duplicate materials without coercing unknown to zero',()=>{
  for(const value of [-1,0.5,'64',Infinity,NaN,1000000001])assert.throws(()=>M.normalizeMaterials([item('ice',value)]));
  for(const change of [{blockId:'javascript:alert(1)'},{color:'red'},{name:''}])assert.throws(()=>M.normalizeMaterials([{...item('ice'),...change}]));
  assert.throws(()=>M.normalizeMaterials([item('ice'),item('minecraft:ice')]));
  assert.throws(()=>M.normalizeMaterials([item('ice')].map(m=>({...m,target:undefined}))));
  assert.equal(M.normalizeMaterials([item('ice')])[0].target,null);
  assert.equal(M.canonicalId('  BLUE_CONCRETE '),'minecraft:blue_concrete');
});
test('exact block/stack/shulker arithmetic, boundaries, unknowns and zero',()=>{
  assert.equal(M.parseQuantity(''),null);assert.equal(M.parseQuantity('0'),0);
  assert.equal(M.parseQuantity('27','stacks'),1728);assert.equal(M.parseQuantity('2','shulkers'),3456);
  assert.equal(M.formatQuantity(1793,'shulkers'),'1셜커 + 1스택 + 1개');
  assert.equal(M.formatQuantity(65,'stacks'),'1스택 + 1개');
  assert.equal(M.formatQuantity(null),'미정');
  for(const value of ['-1','1.5','NaN','1e5','1,024','Infinity','99999999999999999'])assert.throws(()=>M.parseQuantity(value));
  assert.throws(()=>M.parseQuantity('1000000000','shulkers'));
});
test('aggregates all 17 zones including hidden zones; surplus offsets other zones; unknown markers survive',()=>{
  const zones=current.zones.map(z=>({...z,materials:[]}));
  zones[0].materials=[item('ice',10,20)];zones[1].materials=[item('ice',30,5)];zones[1].hidden=true;
  zones[16].materials=[item('ice',null,null),item('obsidian',0,0)];
  const row=M.aggregate(zones).find(r=>r.blockId==='minecraft:ice');
  assert.equal(row.target,40);assert.equal(row.acquired,25);assert.equal(row.shortage,15);
  assert.equal(row.zones.length,3);assert.equal(row.unknownTarget,1);assert.equal(row.unknownAcquired,1);
});
test('concrete combines demand across zones before rounding to eight; concrete and powder share intermediates',()=>{
  const rows=M.aggregate([zone('a',[item('red_concrete',1,0)]),zone('b',[item('red_concrete',6,0),item('red_concrete_powder',1,0)])]);
  const r=M.calculateResources(rows);assert.equal(leaf(r,'sand'),4);assert.equal(leaf(r,'gravel'),4);assert.equal(leaf(r,'red_dye'),1);
  assert.equal(r.steps.find(s=>s.blockId==='minecraft:red_concrete_powder').produced,8);
  assert.equal(r.smelts,0);
});
test('batch overflow, dyed/glazed shared intermediates, glass and clay smelting produce exact inputs and fuel',()=>{
  const a=M.calculateResources(M.aggregate([zone('a',[item('blue_concrete',9,0)])]));
  assert.equal(leaf(a,'sand'),8);assert.equal(leaf(a,'gravel'),8);assert.equal(leaf(a,'blue_dye'),2);
  assert.equal(a.steps.find(s=>s.blockId==='minecraft:blue_concrete_powder').extra,7);
  const rows=M.aggregate([zone('a',[item('red_terracotta',7,0),item('red_glazed_terracotta',2,0),item('blue_stained_glass',9,0)])]);
  const r=M.calculateResources(rows,{terracottaSource:'clay'});
  assert.equal(leaf(r,'clay_ball'),64);assert.equal(leaf(r,'red_dye'),2);assert.equal(leaf(r,'sand'),16);
  assert.equal(r.smelts,34);assert.equal(r.coal,5);
  const mine=M.calculateResources(rows);assert.equal(leaf(mine,'terracotta'),16);assert.equal(mine.smelts,18);
});
test('only deficits are manufactured; resource stocks are explicitly not subtracted',()=>{
  const r=M.calculateResources(M.aggregate([zone('a',[item('red_concrete',64,60),item('sand',null,500),item('obsidian',null,0)])]));
  assert.equal(leaf(r,'sand'),4);assert.equal(leaf(r,'red_dye'),1);assert.equal(leaf(r,'obsidian'),0);
});
test('16 dyes ×64 expands via declared routes with shared dye demand combined first',()=>{
  const rows=M.aggregate([zone('a',M.colors.map(([c])=>item(c+'_dye',64,0)))]);
  const plain=M.calculateResources(rows);assert.equal(plain.resources.length,16);assert.ok(plain.resources.every(r=>r.count===64));
  const r=M.calculateResources(rows,{expandDyes:true});
  for(const [id,n] of Object.entries({bone_meal:160,ink_sac:96,lapis_lazuli:128,cocoa_beans:64,cactus:128,dandelion:96,poppy:160,blue_orchid:64,allium:64,azure_bluet:64}))assert.equal(leaf(r,id),n,id);
  assert.equal(r.smelts,128);assert.equal(r.coal,16);
});
test('different blocks/fields merge automatically; same quantity conflicts with distinct material keys',()=>{
  const base=[zone('a',[item('ice',100,0),item('obsidian',64,0)])],local=json(base),remote=json(base);
  local[0].materials[0].target=200;remote[0].materials[0].acquired=30;remote[0].note='원래 메모 + 새 생각';
  let r=S.mergePlans(base,local,remote);assert.equal(r.conflicts.length,0);assert.equal(r.zones[0].materials[0].target,200);assert.equal(r.zones[0].materials[0].acquired,30);assert.equal(r.zones[0].note,remote[0].note);
  remote[0].materials[0].target=300;local[0].materials[1].target=128;remote[0].materials[1].target=256;
  r=S.mergePlans(base,local,remote);assert.equal(r.conflicts.length,2);assert.notEqual(r.conflicts[0].key,r.conflicts[1].key);
  const resolved=S.mergePlans(base,local,remote,new Map(r.conflicts.map(c=>[c.key,'remote'])));
  assert.equal(resolved.conflicts.length,0);assert.equal(resolved.zones[0].materials[0].target,300);assert.equal(resolved.zones[0].materials[0].acquired,30);
});
test('concurrent material additions merge; same ID additions conflict; delete/edit requires selection',()=>{
  const b=[zone('a',[])],l=json(b),r=json(b);l[0].materials.push(item('ice',10));r[0].materials.push(item('obsidian',20));
  assert.equal(S.mergePlans(b,l,r).zones[0].materials.length,2);
  r[0].materials=[item('ice',30)];assert.equal(S.mergePlans(b,l,r).conflicts.length,1);
  const base=[zone('a',[item('ice',10,0)])],local=[zone('a',[])],remote=json(base);remote[0].materials[0].acquired=2;
  const merge=S.mergePlans(base,local,remote);assert.equal(merge.conflicts[0].field,'material');
  const resolved=S.mergePlans(base,local,remote,new Map([[merge.conflicts[0].key,'remote']]));assert.equal(resolved.zones[0].materials[0].acquired,2);
  assert.equal(S.mergePlans(base,local,base).zones[0].materials.length,0);
});
test('null and zero conflict correctly; catalog order does not create dirty state',()=>{
  const b=[zone('a',[item('ice',1,0),item('obsidian',5,0)])],l=json(b),r=json(b);l[0].materials[0].target=null;r[0].materials[0].target=0;
  const result=S.mergePlans(b,l,r);assert.equal(result.conflicts.length,1);assert.equal(result.conflicts[0].local,null);assert.equal(result.conflicts[0].remote,0);
  assert.ok(S.samePlan(b,[zone('a',json(b[0].materials).reverse())]));
});
test('all 17 zones start with empty palettes and no pre-registered materials',()=>{
  assert.equal(current.version,4);assert.equal(current.zones.length,17);assert.equal(new Set(current.zones.map(z=>z.id)).size,17);
  assert.ok(current.zones.every(z=>Array.isArray(z.materials)&&z.materials.length===0));
});
