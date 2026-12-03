/* Palette data, exact quantity arithmetic and vanilla crafting recipes. No I/O. */
(function (root) {
  'use strict';
  const LIMIT = 1000000000, MAX_ITEMS = 256;
  const colors = [
    ['white','하얀색','#e9ecec'],['orange','주황색','#f07613'],['magenta','자홍색','#bd44b3'],
    ['light_blue','하늘색','#3aafd9'],['yellow','노란색','#f8c627'],['lime','연두색','#70b919'],
    ['pink','분홍색','#ed8dac'],['gray','회색','#3e4447'],['light_gray','회백색','#8e8e86'],
    ['cyan','청록색','#158991'],['purple','보라색','#792aac'],['blue','파란색','#35399d'],
    ['brown','갈색','#724728'],['green','초록색','#546d1b'],['red','빨간색','#a12722'],['black','검은색','#19191e']
  ];
  const terracottaColors=['#d1b2a1','#a15325','#95586c','#706c8a','#ba8524','#677535','#a14e4e','#392a24','#876b62','#575b5b','#764656','#4a3b5b','#4d3324','#4c522a','#8f3d2e','#251710'];
  const catalog = new Map();
  function add(id, name, color, extra={}) { catalog.set('minecraft:'+id,{blockId:'minecraft:'+id,name,color,...extra}); }
  for (const [id,name,color] of [
    ['ice','얼음','#91b9ed'],['packed_ice','꽁꽁 언 얼음','#80a8e0'],['blue_ice','푸른 얼음','#6497ef'],
    ['snow_block','눈 블록','#f0f9fa'],['obsidian','흑요석','#291d3d'],['crying_obsidian','우는 흑요석','#6327a3'],
    ['terracotta','테라코타','#985f45'],['glass','유리','#afdae0'],['sand','모래','#daca8c'],['gravel','자갈','#858080'],
    ['clay','점토 블록','#9da8b8'],['clay_ball','점토 덩이','#9da8b8'],['white_wool','하얀색 양털','#e9ecec'],
    ['quartz_block','석영 블록','#e8e3da'],['smooth_quartz','매끄러운 석영 블록','#f0ece6'],
    ['prismarine','프리즈머린','#5a9d91'],['dark_prismarine','짙은 프리즈머린','#31594b'],['sea_lantern','바다 랜턴','#b8d8c8'],
    ['end_stone','엔드 돌','#dcdfa4'],['purpur_block','퍼퍼 블록','#aa7daa'],['calcite','방해석','#dfdfd9'],
    ['sandstone','사암','#d5c58e'],['smooth_sandstone','매끄러운 사암','#dccc9d'],['red_sandstone','붉은 사암','#b65f21'],
    ['oak_log','참나무 원목','#70603b'],['spruce_log','가문비나무 원목','#493a22'],['oak_leaves','참나무 잎','#547a36'],
    ['moss_block','이끼 블록','#596d2f'],['copper_block','구리 블록','#b56e51'],['oxidized_copper','산화된 구리','#52a384'],
    ['iron_block','철 블록','#d9dedc'],['deepslate_tiles','심층암 타일','#363638'],['polished_blackstone','윤나는 흑암','#37313c'],
    ['blackstone','흑암','#2c2833'],['basalt','현무암','#535357'],['nether_bricks','네더 벽돌','#301a20'],
    ['netherrack','네더랙','#723232'],['magma_block','마그마 블록','#b65d29'],['glowstone','발광석','#c39a59'],
    ['soul_sand','영혼 모래','#514035'],['amethyst_block','자수정 블록','#8864bb'],['tuff','응회암','#6e7167'],
    ['bone_meal','뼛가루','#eeeadd'],['ink_sac','먹물 주머니','#292730'],['cocoa_beans','코코아 콩','#6c3821'],
    ['lapis_lazuli','청금석','#345ec4'],['cactus','선인장','#53752d'],['dandelion','민들레','#efc936'],
    ['poppy','양귀비','#c43532'],['blue_orchid','파란색 난초','#69bce3'],['allium','파꽃','#b377c5'],['azure_bluet','선애기별꽃','#e1ded6']
  ]) add(id,name,color);
  colors.forEach(([id,name,color],i)=>{
    for (const [suffix,label] of [['concrete','콘크리트'],['concrete_powder','콘크리트 가루'],['stained_glass','색유리'],['glazed_terracotta','유광 테라코타'],['dye','염료']]) add(id+'_'+suffix,name+' '+label,color);
    add(id+'_terracotta',name+' 테라코타',terracottaColors[i]);
  });
  function canonicalId(value) {
    const id=String(value).trim().toLowerCase();
    const full=id.includes(':')?id:'minecraft:'+id;
    if (!/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(full) || full.length>128) throw new Error('올바른 블록 ID를 입력해주세요. 예: minecraft:ice');
    return full;
  }
  function definition(id) { const blockId=canonicalId(id); return catalog.get(blockId)||{blockId,name:blockId,color:'#7d8a80'}; }
  function quantity(v) { return v===null || (Number.isSafeInteger(v)&&v>=0&&v<=LIMIT); }
  function normalizeMaterials(value) {
    if (value===undefined) return [];
    if (!Array.isArray(value)||value.length>MAX_ITEMS) throw new Error('구역의 재료는 256종까지 등록할 수 있어요.');
    const result=value.map(m=>{
      if (!m || typeof m.blockId!=='string' || typeof m.name!=='string' || m.name.length<1 || m.name.length>100 ||
          typeof m.color!=='string' || !/^#[0-9a-f]{6}$/i.test(m.color) || !quantity(m.target) || !quantity(m.acquired)) throw new Error('재료의 이름·색상·수량 형식이 올바르지 않아요.');
      return {blockId:canonicalId(m.blockId),name:m.name,color:m.color.toLowerCase(),target:m.target,acquired:m.acquired};
    });
    if (new Set(result.map(m=>m.blockId)).size!==result.length) throw new Error('한 구역에 같은 블록 ID가 중복돼요. 수량을 합쳐 한 줄로 입력해주세요.');
    return result;
  }
  function createMaterial(id) { return {...definition(id),target:null,acquired:null}; }
  function parseQuantity(text,unit='blocks') {
    if (text.trim()==='') return null;
    if (!/^\d+$/.test(text.trim())) throw new Error('수량은 0 이상의 정수로 입력해주세요.');
    const factor={blocks:1,stacks:64,shulkers:1728}[unit];
    const result=Number(text)*factor;
    if (!factor || !Number.isSafeInteger(result)||result>LIMIT) throw new Error('수량은 블록 기준 10억 개까지 입력할 수 있어요.');
    return result;
  }
  function formatQuantity(n,unit='blocks') {
    if(n===null) return '미정';
    const fmt=v=>v.toLocaleString('ko-KR');
    if(unit==='stacks') return `${fmt(Math.floor(n/64))}스택${n%64?' + '+fmt(n%64)+'개':''}`;
    if(unit==='shulkers') {
      const remain=n%1728;
      return `${fmt(Math.floor(n/1728))}셜커${remain?' + '+Math.floor(remain/64)+'스택'+(remain%64?' + '+remain%64+'개':''):''}`;
    }
    return fmt(n)+'개';
  }
  function aggregate(zones) {
    const map=new Map();
    for(const z of zones) for(const m of normalizeMaterials(z.materials)) {
      if(!map.has(m.blockId)) map.set(m.blockId,{blockId:m.blockId,name:m.name,color:m.color,target:0,acquired:0,unknownTarget:0,unknownAcquired:0,zones:[]});
      const a=map.get(m.blockId);
      if(m.target===null)a.unknownTarget++;else a.target+=m.target;
      if(m.acquired===null)a.unknownAcquired++;else a.acquired+=m.acquired;
      a.zones.push({id:z.id,name:z.name,hidden:!!z.hidden,...m});
    }
    return [...map.values()].map(a=>({...a,shortage:Math.max(0,a.target-a.acquired),surplus:Math.max(0,a.acquired-a.target)})).sort((a,b)=>a.name.localeCompare(b.name,'ko'));
  }
  const dyeIngredients={white:['bone_meal',1],orange:['red_dye',1,'yellow_dye',1,2],magenta:['allium',1],light_blue:['blue_orchid',1],yellow:['dandelion',1],lime:['green_dye',1,'white_dye',1,2],pink:['red_dye',1,'white_dye',1,2],gray:['black_dye',1,'white_dye',1,2],light_gray:['azure_bluet',1],cyan:['blue_dye',1,'green_dye',1,2],purple:['blue_dye',1,'red_dye',1,2],blue:['lapis_lazuli',1],brown:['cocoa_beans',1],green:['cactus',1],red:['poppy',1],black:['ink_sac',1]};
  const ingredients=(...pairs)=>pairs.map(([id,count])=>({blockId:'minecraft:'+id,count}));
  function recipe(id, options={}) {
    if(!id.startsWith('minecraft:')) return null;
    const key=id.slice(10);
    for(const [color] of colors) {
      const dye=color+'_dye';
      if(key===color+'_concrete') return {output:1,inputs:ingredients([color+'_concrete_powder',1]),process:'water'};
      if(key===color+'_concrete_powder') return {output:8,inputs:ingredients(['sand',4],['gravel',4],[dye,1])};
      if(key===color+'_terracotta') return {output:8,inputs:ingredients(['terracotta',8],[dye,1])};
      if(key===color+'_glazed_terracotta') return {output:1,inputs:ingredients([color+'_terracotta',1]),smelts:1};
      if(key===color+'_stained_glass') return {output:8,inputs:ingredients(['glass',8],[dye,1])};
      if(options.expandDyes && key===dye) {
        const a=dyeIngredients[color];
        return {output:a[4]||1,inputs:ingredients([a[0],a[1]],...(a.length>2?[[a[2],a[3]]]:[])),smelts:color==='green'?1:0};
      }
    }
    if(key==='glass')return {output:1,inputs:ingredients(['sand',1]),smelts:1};
    if(key==='terracotta'&&options.terracottaSource==='clay')return {output:1,inputs:ingredients(['clay_ball',4]),smelts:1};
    return null;
  }
  // Expand a DAG in dependency order, aggregating shared intermediates BEFORE batch rounding.
  function calculateResources(rows,options={}) {
    const demand=new Map(), leaves=new Map(), steps=[], visiting=new Set(), visited=new Set(), order=[];
    const metadata=new Map(rows.map(row=>[row.blockId,row]));
    const add=(map,id,n)=>map.set(id,(map.get(id)||0)+n);
    for(const row of rows)if(row.shortage>0)add(demand,row.blockId,row.shortage);
    function visit(id){if(visiting.has(id))throw new Error('제작법 순환');if(visited.has(id))return;visiting.add(id);const r=recipe(id,options);if(r)for(const i of r.inputs)visit(i.blockId);visiting.delete(id);visited.add(id);order.push(id);}
    for(const id of demand.keys())visit(id);
    let smelts=0;
    for(const id of order.reverse()){
      const needed=demand.get(id)||0;if(!needed)continue;
      const r=recipe(id,options);
      if(!r){add(leaves,id,needed);continue;}
      const batches=Math.ceil(needed/r.output),produced=batches*r.output;
      smelts+=batches*(r.smelts||0);
      steps.push({blockId:id,needed,batches,produced,extra:produced-needed,...r});
      for(const i of r.inputs)add(demand,i.blockId,batches*i.count);
    }
    return {resources:[...leaves].map(([blockId,count])=>{
      const known=definition(blockId),saved=metadata.get(blockId);
      return {...known,name:saved?.name||known.name,color:saved?.color||known.color,count};
    }).sort((a,b)=>a.name.localeCompare(b.name,'ko')),steps,smelts,coal:Math.ceil(smelts/8)};
  }
  const suggestions={
    rainbow:['red_concrete','orange_concrete','yellow_concrete','lime_concrete','cyan_concrete','blue_concrete','purple_concrete','pink_terracotta','magenta_glazed_terracotta'],
    ice:['ice','packed_ice','blue_ice','snow_block'],water:['prismarine','dark_prismarine','glass','sea_lantern'],
    research:['white_concrete','smooth_quartz','light_blue_stained_glass'],end:['end_stone','purpur_block','amethyst_block'],
    heaven:['smooth_quartz','white_concrete','calcite'],solar:['oxidized_copper','glass','moss_block'],
    oasis:['sandstone','smooth_sandstone','cyan_terracotta'],garden:['moss_block','oak_leaves','pink_terracotta'],
    sun:['terracotta','orange_terracotta','red_terracotta','yellow_glazed_terracotta'],forest:['oak_log','spruce_log','oak_leaves','moss_block'],
    steam:['copper_block','iron_block','deepslate_tiles'],hell:['netherrack','nether_bricks','magma_block','basalt'],
    dark:['obsidian','crying_obsidian','polished_blackstone'],cyber:['black_concrete','cyan_concrete','magenta_stained_glass'],
    factory:['iron_block','deepslate_tiles','cyan_stained_glass'],tundra:['snow_block','spruce_log','moss_block']
  };
  const api={LIMIT,MAX_ITEMS,colors,catalog,canonicalId,definition,normalizeMaterials,createMaterial,parseQuantity,formatQuantity,aggregate,recipe,calculateResources,suggestions};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AtlasMaterials=Object.freeze(api);
})(typeof globalThis!=='undefined'?globalThis:this);
