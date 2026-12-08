import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROLES } from '../src/engine.js';
import { DRAFT_ORDER, nextStep, teamPicks, unavailableChampions, teamDepth } from '../src/series.js';

test('draft order contains the tournament Fearless 20 steps', () => {
  assert.deepEqual(DRAFT_ORDER, [
    ...['blue', 'red', 'blue', 'red', 'blue', 'red'].map((side) => ({ side, type: 'ban' })),
    ...['blue', 'red', 'red', 'blue', 'blue', 'red'].map((side) => ({ side, type: 'pick' })),
    ...['red', 'blue', 'red', 'blue'].map((side) => ({ side, type: 'ban' })),
    ...['red', 'blue', 'blue', 'red'].map((side) => ({ side, type: 'pick' })),
  ]);
  assert.equal(DRAFT_ORDER.length, 20);
});

test('nextStep returns the action for the current draft position or null when done', () => {
  assert.deepEqual(nextStep({ actions: [] }), { side: 'blue', type: 'ban' });
  assert.deepEqual(nextStep({ actions: Array(6).fill('X') }), { side: 'blue', type: 'pick' });
  assert.equal(nextStep({ actions: Array(20).fill('X') }), null);
});

test('teamPicks follows the blue-side assignment and ignores bans', () => {
  const game = { blue: 'them', actions: ['Ban1', 'Ban2', 'Ban3', 'Ban4', 'Ban5', 'Ban6',
    'Pick1', 'Pick2', 'Pick3', 'Pick4', 'Pick5', 'Pick6'] };
  assert.deepEqual(teamPicks(game, 'them'), ['Pick1', 'Pick4', 'Pick5']);
  assert.deepEqual(teamPicks(game, 'us'), ['Pick2', 'Pick3', 'Pick6']);
});

test('unavailable champions include previous-game picks and all current actions, not old bans', () => {
  const series = { games: [
    { blue: 'us', actions: ['OldBan', 'OldBan2', 'OldBan3', 'OldBan4', 'OldBan5', 'OldBan6',
      'OldPick1', 'OldPick2', 'OldPick3', 'OldPick4'] },
    { blue: 'them', actions: ['NewBan', 'NewBan2', 'NewPick1'] },
    { blue: 'us', actions: ['FutureBan', 'FutureBan2', 'FutureBan3', 'FutureBan4', 'FutureBan5',
      'FutureBan6', 'FuturePick'] },
  ] };
  assert.deepEqual([...unavailableChampions(series, 1)].sort(),
    ['OldPick1', 'OldPick2', 'OldPick3', 'OldPick4', 'NewBan', 'NewBan2', 'NewPick1'].sort());
});

test('teamDepth assigns flex picks to the roles that preserve the most depth', () => {
  const roster = { top: ['Flex', 'Top'], jungle: ['Flex'], mid: ['Mid'], bot: ['Bot'], support: ['Support'] };
  const result = teamDepth(roster, new Set(), ['Flex']);
  assert.equal(result.assigned.jungle, 'Flex');
  assert.equal(result.count, 1);
  assert.deepEqual(result.roles, ['top']);
});

test('unlisted picks can fill any role, while incompatible same-role picks get an extra role', () => {
  const roster = { top: ['Top'], jungle: [], mid: [], bot: [], support: [] };
  const unlisted = teamDepth(roster, new Set(), ['Unknown']);
  assert.equal(Object.keys(unlisted.assigned).length, 1);
  assert.equal(unlisted.count, 0);

  const conflicting = teamDepth({ ...roster, top: ['Top', 'Top-alt'] }, new Set(), ['Top', 'Top-alt']);
  assert.equal(Object.keys(conflicting.assigned).length, 2);
  assert.equal(conflicting.count, 0);
});

test('all five own picks complete the draft', () => {
  const roster = Object.fromEntries(ROLES.map((role, i) => [role, [`C${i}`]]));
  assert.deepEqual(teamDepth(roster, new Set(), ['C0', 'C1', 'C2', 'C3', 'C4']), { complete: true });
});

function* subsets(items, size, start = 0, chosen = []) {
  if (chosen.length === size) { yield chosen; return; }
  for (let i = start; i < items.length; i++)
    yield* subsets(items, size, i + 1, [...chosen, items[i]]);
}

function assignments(picks, roster, wildcard = -1) {
  const result = [];
  function fill(index, taken, assigned) {
    if (index === picks.length) { result.push({ ...assigned }); return; }
    const champion = picks[index];
    const listed = ROLES.filter((role) => roster[role]?.includes(champion));
    const allowed = index === wildcard || !listed.length ? ROLES : listed;
    for (const role of allowed) {
      if (taken.has(role)) continue;
      taken.add(role);
      assigned[role] = champion;
      fill(index + 1, taken, assigned);
      taken.delete(role);
      delete assigned[role];
    }
  }
  fill(0, new Set(), {});
  return result;
}

function exhaustiveDepth(roster, unavailable, picks) {
  let possible = assignments(picks, roster);
  if (!possible.length) possible = picks.flatMap((_, i) => assignments(picks, roster, i));
  let best = -1;
  for (const assigned of possible) {
    const open = ROLES.filter((role) => !Object.hasOwn(assigned, role));
    if (!open.length) return 0;
    const burned = new Set([...unavailable, ...picks]);
    const champions = [...new Set(open.flatMap((role) => roster[role] ?? []))]
      .filter((champion) => !burned.has(champion));
    let depth = 0;
    while (depth <= champions.length) {
      let broken = false;
      for (const bans of subsets(champions, depth)) {
        const remaining = new Set(champions.filter((champion) => !bans.includes(champion)));
        const canFill = (index, used) => index === open.length ||
          (roster[open[index]] ?? []).some((champion) => remaining.has(champion) && !used.has(champion) &&
            canFill(index + 1, new Set([...used, champion])));
        if (!canFill(0, new Set())) { broken = true; break; }
      }
      if (broken) break;
      depth++;
    }
    best = Math.max(best, depth);
  }
  return best;
}

test('teamDepth matches exhaustive role assignment and ban search on small random rosters', () => {
  let seed = 19;
  const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const champs = 'ABCDEFGH'.split('');
  for (let i = 0; i < 80; i++) {
    const roster = Object.fromEntries(ROLES.map((role) => [role,
      [...new Set(Array.from({ length: rand(4) }, () => champs[rand(champs.length)]))]]));
    const picks = [...new Set(Array.from({ length: rand(3) }, () => champs[rand(champs.length)]))];
    const unavailable = new Set(champs.filter(() => rand(5) === 0));
    const expected = exhaustiveDepth(roster, unavailable, picks);
    const actual = teamDepth(roster, unavailable, picks);
    assert.equal(actual.count, expected, JSON.stringify({ roster, picks, unavailable: [...unavailable] }));
    assert.equal(Object.keys(actual.assigned).length, picks.length);
  }
});
test('a pick whose only role is taken does not fit', async () => {
  const { fitsRoles } = await import('../src/series.js');
  const roster = { top: ['Ornn', 'Gnar'], jungle: ['Vi'], mid: [], bot: [], support: [] };
  assert.equal(fitsRoles(roster, ['Ornn', 'Vi']), true);
  assert.equal(fitsRoles(roster, ['Ornn', 'Gnar']), false);
});

test('picksThrough collects both teams\' picks up to a game, never bans', async () => {
  const { picksThrough } = await import('../src/series.js');
  const game1 = { blue: 'us', actions: Array.from({ length: 20 }, (_, i) => `G1-${i}`) };
  const game2 = { blue: 'them', actions: Array.from({ length: 20 }, (_, i) => `G2-${i}`) };
  const series = { games: [game1, game2] };
  const pickIndexes = DRAFT_ORDER.flatMap((step, i) => (step.type === 'pick' ? [i] : []));
  assert.deepEqual([...picksThrough(series, -1)], []);
  assert.deepEqual(new Set(picksThrough(series, 0)), new Set(pickIndexes.map((i) => `G1-${i}`)));
  assert.equal(picksThrough(series, 1).size, 20);
  assert.equal(picksThrough(series, 1).has('G1-0'), false, 'bans reset each game');
});

test('depthTrajectory adds a point per finished game and depth falls as picks burn', async () => {
  const { depthTrajectory } = await import('../src/series.js');
  const roster = { top: ['A', 'B', 'C'], jungle: ['D', 'E'], mid: ['F', 'G'], bot: ['H', 'I'], support: ['J', 'K'] };
  // Game 1: we are blue and play A, D, F, H, J; the opponent's picks are off our pools.
  const actions = Array(20).fill(null);
  const ours = ['A', 'D', 'F', 'H', 'J'];
  const theirs = ['X1', 'X2', 'X3', 'X4', 'X5'];
  DRAFT_ORDER.forEach((step, i) => {
    if (step.type === 'ban') actions[i] = `ban${i}`;
    else actions[i] = (step.side === 'blue' ? ours : theirs).shift();
  });
  const finished = { blue: 'us', actions };
  const inProgress = { blue: 'them', actions: ['ban-a'] };

  const start = depthTrajectory({ games: [{ blue: 'us', actions: [] }] }, roster);
  assert.deepEqual(start.map((p) => p.label), ['Series start']);
  assert.equal(start[0].depth.count, 2);

  const points = depthTrajectory({ games: [finished, inProgress] }, roster);
  assert.deepEqual(points.map((p) => p.label), ['Series start', 'After game 1']);
  assert.equal(points[1].depth.count, 1, 'each two-deep role is down to one champion');
  assert.ok(points[1].depth.count < points[0].depth.count);
});

test('teamBans follows the blue-side assignment and ignores picks', async () => {
  const { teamBans } = await import('../src/series.js');
  const game = { blue: 'us', actions: Array.from({ length: 20 }, (_, i) => `S${i}`) };
  assert.deepEqual(teamBans(game, 'us'), ['S0', 'S2', 'S4', 'S13', 'S15']);
  assert.deepEqual(teamBans(game, 'them'), ['S1', 'S3', 'S5', 'S12', 'S14']);
  assert.deepEqual(teamBans({ blue: 'them', actions: ['S0', 'S1'] }, 'them'), ['S0']);
});

test('banTargets groups one team\'s bans by the comfort-pool roles they hit, game by game', async () => {
  const { banTargets } = await import('../src/series.js');
  const roster = { top: ['A', 'B'], jungle: ['C'], mid: ['D'], bot: ['E'], support: ['F', 'A'] };
  // Game 1: we are blue, so the opponent bans on red steps 1, 3 and 5.
  const game1 = { blue: 'us', actions: ['x0', 'A', 'x2', 'D', 'x4', 'Z'] };
  // Game 2: the opponent is blue and bans first.
  const game2 = { blue: 'them', actions: ['C', 'A'] };
  const result = banTargets({ games: [game1, game2] }, roster, 'them');
  assert.deepEqual(result.roles.map((r) => r.role), ROLES);
  const byRole = Object.fromEntries(result.roles.map((r) => [r.role, r.bans]));
  assert.deepEqual(byRole.top, [{ game: 1, champion: 'A' }]);
  assert.deepEqual(byRole.jungle, [{ game: 2, champion: 'C' }]);
  assert.deepEqual(byRole.mid, [{ game: 1, champion: 'D' }]);
  assert.deepEqual(byRole.bot, []);
  assert.deepEqual(byRole.support, [{ game: 1, champion: 'A' }], 'a flex champion counts for every role it is in');
  assert.deepEqual(result.missed, [{ game: 1, champion: 'Z' }]);
  assert.equal(result.landed, 3, 'A, D and C landed on the pool; the flex ban on A counts once');
});
