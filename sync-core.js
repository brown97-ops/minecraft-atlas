/* Shared plan validation and three-way merge. No credentials or network access. */
(function (root) {
  'use strict';
  const materials = typeof module !== 'undefined' && module.exports ? require('./materials-core.js') : root.AtlasMaterials;
  const fields = ['name', 'icon', 'color', 'status', 'note', 'hidden', 'position', 'materials'];
  const labels = {name: '테마 이름', icon: '아이콘', color: '대표 색', status: '계획 상태', note: '메모', hidden: '표시 여부', position: '배치', zone: '구역 추가·삭제'};
  const copy = value => value === undefined ? undefined : structuredClone(value);
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  function validZone(n) {
    return n && typeof n.id === 'string' && n.id.length > 0 && n.id.length <= 128 &&
      typeof n.name === 'string' && n.name.length <= 200 &&
      typeof n.icon === 'string' && n.icon.length <= 100 && typeof n.color === 'string' && /^#[0-9a-f]{6}$/i.test(n.color) &&
      Number.isFinite(n.x) && Number.isFinite(n.y) && n.x >= 5 && n.x <= 95 && n.y >= 5 && n.y <= 95 &&
      ['confirmed', 'candidate'].includes(n.status) && typeof n.note === 'string' && n.note.length <= 20000 &&
      (n.hidden === undefined || typeof n.hidden === 'boolean');
  }

  function normalizePlan(value) {
    if (!Array.isArray(value) && value?.version > 4) throw new Error('이 계획은 더 새로운 버전에서 만들어졌어요. 사이트를 새로고침해주세요.');
    const list = Array.isArray(value) ? value : value?.zones;
    if (!Array.isArray(list) || list.length > 100 || !list.every(validZone) || new Set(list.map(n => n.id)).size !== list.length) {
      throw new Error('계획 데이터 형식이 올바르지 않아요.');
    }
    return list.map(n => ({id: n.id, name: n.name, icon: n.icon, color: n.color, x: n.x, y: n.y,
      status: n.status, note: n.note, hidden: !!n.hidden, materials: materials.normalizeMaterials(n.materials)}));
  }

  function samePlan(a, b) {
    const sorted = list => normalizePlan(list).map(n => ({...n, materials: n.materials.sort((a,b) => a.blockId.localeCompare(b.blockId))})).sort((x, y) => x.id < y.id ? -1 : x.id > y.id ? 1 : 0);
    return equal(sorted(a), sorted(b));
  }

  function mergePlans(basePlan, localPlan, remotePlan, choices = new Map()) {
    const base = new Map(normalizePlan(basePlan).map(n => [n.id, n]));
    const local = new Map(normalizePlan(localPlan).map(n => [n.id, n]));
    const remote = new Map(normalizePlan(remotePlan).map(n => [n.id, n]));
    const conflicts = [], zones = [];
    // Keep shared list order, then append new local zones.
    const ids = new Set([...remote.keys(), ...local.keys(), ...base.keys()]);
    const value = (n, field) => field === 'position' ? {x: n.x, y: n.y} : n[field];
    function choose(id, field, mine, theirs, name) {
      const key = JSON.stringify([id, field]);
      if (choices.get(key) === 'local') return copy(mine);
      if (choices.get(key) === 'remote') return copy(theirs);
      conflicts.push({key, id, field, label: labels[field], name, local: copy(mine), remote: copy(theirs)});
      return copy(mine);
    }
    function mergeMaterials(zoneId, zoneName, bs, ls, rs) {
      const maps = [bs, ls, rs].map(list => new Map(list.map(m => [m.blockId, m])));
      const result = [];
      for (const blockId of new Set([...maps[2].keys(), ...maps[1].keys(), ...maps[0].keys()])) {
        const [b,l,r] = maps.map(map => map.get(blockId));
        const name = `${zoneName} · ${l?.name || r?.name || b?.name}`;
        function pick(field, mine, theirs) {
          const key = JSON.stringify([zoneId, 'materials', blockId, field]);
          if (choices.get(key) === 'local') return copy(mine);
          if (choices.get(key) === 'remote') return copy(theirs);
          const label = {material:'재료 추가·삭제',name:'블록 이름',color:'블록 색상',target:'목표 수량',acquired:'확보 수량'}[field];
          conflicts.push({key,id:zoneId,blockId,field:field==='material'?'material':'material.'+field,label,name,local:copy(mine),remote:copy(theirs)});
          return copy(mine);
        }
        let next;
        if (equal(l,r)) next=copy(l);
        else if (equal(l,b)) next=copy(r);
        else if (equal(r,b)) next=copy(l);
        else if (!l || !r) next=pick('material',l,r);
        else {
          next={blockId};
          for (const f of ['name','color','target','acquired']) {
            const bv=b?.[f],lv=l[f],rv=r[f];
            next[f]=equal(lv,rv)?copy(lv):equal(lv,bv)?copy(rv):equal(rv,bv)?copy(lv):pick(f,lv,rv);
          }
        }
        if(next)result.push(next);
      }
      return materials.normalizeMaterials(result);
    }
    for (const id of ids) {
      const b = base.get(id), l = local.get(id), r = remote.get(id);
      let result;
      if (equal(l, r)) result = copy(l);
      else if (equal(l, b)) result = copy(r);
      else if (equal(r, b)) result = copy(l);
      else if (!b || !l || !r) result = choose(id, 'zone', l, r, l?.name || r?.name || b?.name);
      else {
        result = {id};
        for (const field of fields) {
          if (field === 'materials') { result.materials = mergeMaterials(id, l.name, b.materials, l.materials, r.materials); continue; }
          const bv = value(b, field), lv = value(l, field), rv = value(r, field);
          const next = equal(lv, rv) ? lv : equal(lv, bv) ? rv : equal(rv, bv) ? lv : choose(id, field, lv, rv, l.name);
          if (field === 'position') Object.assign(result, next);
          else result[field] = copy(next);
        }
      }
      if (result) zones.push(result);
    }
    // Concurrent additions may exceed the limit even when both inputs are valid.
    if (zones.length > 100) throw new Error('합친 계획이 100개 구역을 넘어요. 새 구역을 줄인 뒤 다시 저장해주세요.');
    return {zones: normalizePlan(zones), conflicts};
  }

  const api = {validZone, normalizePlan, samePlan, mergePlans};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AtlasSyncCore = Object.freeze(api);
})(typeof globalThis !== 'undefined' ? globalThis : this);
