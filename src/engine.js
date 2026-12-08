// Draft depth under Fearless rules.
// A "roster" maps each role to the champions that player is comfortable on.

export const ROLES = ['top', 'jungle', 'mid', 'bot', 'support'];

const available = (roster, burned) =>
  ROLES.map((r) => (roster[r] ?? []).filter((c) => !burned.has(c)));

// Every non-empty subset of the five roles, as arrays of role indexes.
const SUBSETS = Array.from({ length: 31 }, (_, i) =>
  ROLES.map((_, r) => r).filter((r) => ((i + 1) >> r) & 1));

/**
 * Fewest champions an opponent must remove so that no five-champion comfort
 * composition exists.
 *
 * By Hall's marriage theorem a composition exists iff every set of roles S can
 * reach at least |S| distinct champions. Breaking it therefore costs
 * |N(S)| - |S| + 1 removals for the cheapest S. 0 means it is already broken.
 *
 * @returns {{count:number, roles:string[], champions:string[]}}
 *   count of bans, the bottleneck roles, and one set of bans that does it.
 */
export function breakPoint(roster, burned = new Set(), roles = ROLES) {
  const indexes = roles.map((role) => ROLES.indexOf(role)).filter((index) => index >= 0);
  const subsets = indexes.length
    ? Array.from({ length: (1 << indexes.length) - 1 }, (_, i) =>
      indexes.filter((_, bit) => ((i + 1) >> bit) & 1))
    : [];
  const pools = available(roster, burned);
  if (!subsets.length) return { count: 0, roles: [], champions: [] };
  let best = null;
  for (const subset of subsets) {
    const reach = new Set(subset.flatMap((r) => pools[r]));
    const count = Math.max(0, reach.size - subset.length + 1);
    if (!best || count < best.count ||
        (count === best.count && subset.length < best.subset.length)) {
      best = { count, subset, reach };
    }
  }
  return {
    count: best.count,
    roles: best.subset.map((r) => ROLES[r]),
    champions: [...best.reach].slice(0, best.count),
  };
}

/** Champions whose individual removal lowers the number of bans needed to break the draft. */
export function banThreats(roster, burned = new Set()) {
  const current = breakPoint(roster, burned).count;
  const champions = new Set(ROLES.flatMap((role) => roster[role] ?? []));
  return [...champions]
    .filter((champion) => !burned.has(champion))
    .map((champion) => {
      const next = breakPoint(roster, new Set([...burned, champion]));
      return { champion, count: next.count, roles: next.roles };
    })
    .filter(({ count }) => count < current)
    .sort((a, b) => a.count - b.count || a.champion.localeCompare(b.champion));
}

/** Roles where one new role-only comfort pick raises the number of bans needed to break the draft. */
export function practiceTargets(roster, burned = new Set()) {
  const current = breakPoint(roster, burned).count;
  return ROLES.flatMap((role) => {
    const expanded = { ...roster, [role]: [...(roster[role] ?? []), Symbol()] };
    const count = breakPoint(expanded, burned).count;
    return count > current ? [{ role, count }] : [];
  });
}

/** Every legal five-champion composition from the remaining comfort picks. */
export function* compositions(roster, burned = new Set()) {
  const pools = available(roster, burned);
  const picked = [];
  function* fill(r) {
    if (r === ROLES.length) {
      yield Object.fromEntries(ROLES.map((role, i) => [role, picked[i]]));
      return;
    }
    for (const champ of pools[r]) {
      if (picked.includes(champ)) continue;
      picked.push(champ);
      yield* fill(r + 1);
      picked.pop();
    }
  }
  yield* fill(0);
}

/**
 * Rank compositions for the current game by how much depth they leave for the
 * next one; ties go to the option that spends fewer flex picks. Returns several
 * options on purpose: the coach decides.
 */
export function planOptions(roster, burned = new Set(), limit = 3) {
  const pools = available(roster, burned);
  const reach = SUBSETS.map((subset) => new Set(subset.flatMap((r) => pools[r])));
  // How many role pools each champion belongs to (flex value).
  const flex = new Map();
  for (const c of pools.flatMap((pool) => [...new Set(pool)]))
    flex.set(c, (flex.get(c) ?? 0) + 1);

  const scored = [];
  for (const comp of compositions(roster, burned)) {
    const champs = Object.values(comp);
    // Same formula as breakPoint, without rebuilding the sets for every comp.
    let depth = Infinity;
    for (let i = 0; i < SUBSETS.length; i++) {
      let size = reach[i].size;
      for (const c of champs) if (reach[i].has(c)) size--;
      depth = Math.min(depth, Math.max(0, size - SUBSETS[i].length + 1));
    }
    const spent = champs.reduce((sum, c) => sum + flex.get(c), 0);
    scored.push({ comp, champs, depth, spent });
  }
  scored.sort((a, b) => b.depth - a.depth || a.spent - b.spent);

  // Skip near-duplicates so the options are real alternatives.
  const chosen = [];
  for (const s of scored) {
    if (chosen.every((o) => s.champs.filter((c) => o.champs.includes(c)).length <= 3)) {
      chosen.push(s);
      if (chosen.length === limit) break;
    }
  }
  return chosen.map(({ comp, champs }) =>
    ({ comp, next: breakPoint(roster, new Set([...burned, ...champs])) }));
}
