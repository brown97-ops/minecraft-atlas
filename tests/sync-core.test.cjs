const test = require('node:test');
const assert = require('node:assert/strict');
const {normalizePlan, samePlan, mergePlans} = require('../sync-core.js');
const initial = require('../restored-plan.json').zones;
const copy = () => structuredClone(initial);

test('preserves two editors changing different zones and different fields', () => {
  const mine = copy(), theirs = copy();
  mine[0].note = '빨간 꽃과 유리';
  theirs[0].name = '중앙 정원';
  theirs[1].note = '푸른 얼음';
  const result = mergePlans(initial, mine, theirs);
  assert.equal(result.conflicts.length, 0);
  assert.equal(result.zones[0].note, '빨간 꽃과 유리');
  assert.equal(result.zones[0].name, '중앙 정원');
  assert.equal(result.zones[1].note, '푸른 얼음');
});

test('requires an explicit choice for a conflicting note', () => {
  const mine = copy(), theirs = copy();
  mine[0].note = '내 설계';
  theirs[0].note = '친구 설계';
  const result = mergePlans(initial, mine, theirs);
  assert.equal(result.conflicts.length, 1);
  const decisions = new Map([[result.conflicts[0].key, 'remote']]);
  const resolved = mergePlans(initial, mine, theirs, decisions);
  assert.equal(resolved.conflicts.length, 0);
  assert.equal(resolved.zones[0].note, '친구 설계');
});

test('treats a map position as a single change', () => {
  const mine = copy(), theirs = copy();
  mine[0].x += 3;
  theirs[0].y += 4;
  const result = mergePlans(initial, mine, theirs);
  assert.equal(result.conflicts.length, 1);
  assert.equal(result.conflicts[0].field, 'position');
});

test('merges deletion of an unchanged zone, but protects a concurrent edit', () => {
  const mine = copy().slice(1), theirs = copy();
  assert.equal(mergePlans(initial, mine, theirs).zones.length, initial.length - 1);
  theirs[0].note = '삭제 전에 추가한 내용';
  const result = mergePlans(initial, mine, theirs);
  assert.equal(result.conflicts.length, 1);
  const resolved = mergePlans(initial, mine, theirs, new Map([[result.conflicts[0].key, 'remote']]));
  assert.equal(resolved.zones[0].note, '삭제 전에 추가한 내용');
});

test('concurrent additions survive and empty plans are supported', () => {
  const mine = copy(), theirs = copy();
  mine.push({...mine[0], id: 'mine'});
  theirs.push({...theirs[0], id: 'theirs'});
  assert.equal(mergePlans(initial, mine, theirs).zones.length, initial.length + 2);
  assert.deepEqual(mergePlans(initial, [], initial).zones, []);
  assert.equal(samePlan([], []), true);
});

test('normalizes old data, ignores extra fields, and rejects invalid plans', () => {
  const old = copy();
  delete old[0].hidden;
  old[0].token = 'should-not-be-exported';
  const normalized = normalizePlan(old);
  assert.equal(normalized[0].hidden, false);
  assert.equal('token' in normalized[0], false);
  assert.equal(samePlan(normalized, initial), true);
  assert.throws(() => normalizePlan([old[0], old[0]]));
  assert.throws(() => normalizePlan(null));
  assert.throws(() => normalizePlan([{...old[0], x: Infinity}]));
  assert.throws(() => normalizePlan([{...old[0], color: {}}]));
});
