import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROLES, banThreats, breakPoint, compositions, planOptions, practiceTargets } from '../src/engine.js';

const hasComp = (roster, burned) => !compositions(roster, burned).next().done;

function* choose(list, k, start = 0, acc = []) {
  if (acc.length === k) { yield acc; return; }
  for (let i = start; i < list.length; i++) yield* choose(list, k, i + 1, [...acc, list[i]]);
}

function bruteForce(roster) {
  const all = [...new Set(ROLES.flatMap((r) => roster[r]))];
  for (let k = 0; k <= all.length; k++)
    for (const bans of choose(all, k))
      if (!hasComp(roster, new Set(bans))) return k;
}

let seed = 7;
const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;

test('breakPoint matches exhaustive search on 400 random rosters', () => {
  const champs = 'ABCDEFGHIJ'.split('');
  for (let i = 0; i < 400; i++) {
    const roster = Object.fromEntries(ROLES.map((r) =>
      [r, [...new Set(Array.from({ length: rand(5) }, () => champs[rand(champs.length)]))]]));
    const result = breakPoint(roster);
    assert.equal(result.count, bruteForce(roster), JSON.stringify(roster));
    assert.equal(result.champions.length, result.count);
    assert.equal(hasComp(roster, new Set(result.champions)), false);
  }
});

test('flex picks shared by two roles are only counted once', () => {
  const roster = { top: ['X', 'Y'], jungle: ['X', 'Y'], mid: ['M1', 'M2', 'M3'],
    bot: ['B1', 'B2', 'B3'], support: ['S1', 'S2', 'S3'] };
  const r = breakPoint(roster);
  assert.equal(r.count, 1);
  assert.deepEqual(r.roles, ['top', 'jungle']);
});

test('breakPoint can measure only the open roles', () => {
  const roster = { top: ['T1'], jungle: ['J1', 'J2'], mid: [], bot: [], support: [] };
  assert.deepEqual(breakPoint(roster, new Set(), ['top', 'jungle']), {
    count: 1,
    roles: ['top'],
    champions: ['T1'],
  });
  assert.deepEqual(breakPoint(roster, new Set(), []), {
    count: 0,
    roles: [],
    champions: [],
  });
});

test('ban threats include flex picks that lower the breakpoint, sorted by count and name', () => {
  const roster = { top: ['X', 'Y'], jungle: ['X', 'Y'], mid: ['M1', 'M2', 'M3'],
    bot: ['B1', 'B2', 'B3'], support: ['S1', 'S2', 'S3'] };
  assert.deepEqual(banThreats(roster, new Set(['M1'])), [
    { champion: 'X', count: 0, roles: ['top', 'jungle'] },
    { champion: 'Y', count: 0, roles: ['top', 'jungle'] },
  ]);
});

test('ban threats are empty when no single ban lowers the breakpoint', () => {
  const roster = Object.fromEntries(ROLES.map((role) => [role, []]));
  assert.deepEqual(banThreats(roster), []);
});

test('practice targets count a new pick in one flex role only', () => {
  const roster = { top: ['X', 'Y'], jungle: ['X', 'Y'], mid: ['M1', 'M2', 'M3'],
    bot: ['B1', 'B2', 'B3'], support: ['S1', 'S2', 'S3'] };
  assert.deepEqual(practiceTargets(roster), [
    { role: 'top', count: 2 },
    { role: 'jungle', count: 2 },
  ]);
});

test('practice targets are empty when a new pick cannot add a game', () => {
  const roster = Object.fromEntries(ROLES.map((role) => [role, []]));
  assert.deepEqual(practiceTargets(roster), []);
});

test('plan options are legal, distinct and ordered by remaining depth', () => {
  const roster = Object.fromEntries(ROLES.map((r) => [r, [1, 2, 3, 4].map((n) => r + n)]));
  const burned = new Set(['top1']);
  const options = planOptions(roster, burned);
  assert.equal(options.length, 3);
  for (const o of options) assert.ok(!Object.values(o.comp).includes('top1'));
  assert.ok(options[0].next.count >= options[2].next.count);
});

test('the first option leaves the deepest possible next game', () => {
  const champs = 'ABCDEFGHIJKL'.split('');
  for (let i = 0; i < 60; i++) {
    const roster = Object.fromEntries(ROLES.map((r) =>
      [r, [...new Set(Array.from({ length: 2 + rand(3) }, () => champs[rand(champs.length)]))]]));
    const depths = [...compositions(roster)].map((c) => breakPoint(roster, new Set(Object.values(c))).count);
    if (depths.length) assert.equal(planOptions(roster)[0].next.count, Math.max(...depths));
  }
});
