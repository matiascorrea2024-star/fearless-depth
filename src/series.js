import { ROLES, breakPoint } from './engine.js';

export const DRAFT_ORDER = [
  ...['blue', 'red', 'blue', 'red', 'blue', 'red'].map((side) => ({ side, type: 'ban' })),
  ...['blue', 'red', 'red', 'blue', 'blue', 'red'].map((side) => ({ side, type: 'pick' })),
  ...['red', 'blue', 'red', 'blue'].map((side) => ({ side, type: 'ban' })),
  ...['red', 'blue', 'blue', 'red'].map((side) => ({ side, type: 'pick' })),
];

export function nextStep(game) {
  return DRAFT_ORDER[game?.actions?.length ?? 0] ?? null;
}

function teamActions(game, team, type) {
  const side = game.blue === team ? 'blue' : 'red';
  return game.actions.flatMap((champion, index) =>
    DRAFT_ORDER[index]?.type === type && DRAFT_ORDER[index].side === side ? [champion] : []);
}

export function teamPicks(game, team) {
  return teamActions(game, team, 'pick');
}

export function teamBans(game, team) {
  return teamActions(game, team, 'ban');
}

export function unavailableChampions(series, gameIndex) {
  const unavailable = new Set();
  series.games.slice(0, gameIndex + 1).forEach((game, index) => {
    game.actions.forEach((champion, actionIndex) => {
      const step = DRAFT_ORDER[actionIndex];
      if (step && (index === gameIndex || step.type === 'pick')) unavailable.add(champion);
    });
  });
  return unavailable;
}

function assignments(picks, roster, wildcardCount) {
  const found = [];
  const wildcardChoices = [];
  function chooseWildcards(index, chosen) {
    if (chosen.length === wildcardCount) {
      wildcardChoices.push(new Set(chosen));
      return;
    }
    for (let i = index; i < picks.length; i++) chooseWildcards(i + 1, [...chosen, i]);
  }
  chooseWildcards(0, []);

  for (const wildcards of wildcardChoices) {
    function assign(index, taken, result) {
      if (index === picks.length) {
        found.push({ ...result });
        return;
      }
      const champion = picks[index];
      const listed = ROLES.filter((role) => (roster[role] ?? []).includes(champion));
      const allowed = wildcards.has(index) || !listed.length ? ROLES : listed;
      for (const role of allowed) {
        if (taken.has(role)) continue;
        taken.add(role);
        result[role] = champion;
        assign(index + 1, taken, result);
        taken.delete(role);
        delete result[role];
      }
    }
    assign(0, new Set(), {});
  }
  return found;
}

// True when every pick can sit in its own listed role (off-pool picks fit anywhere).
export function fitsRoles(roster, picks) {
  return assignments(picks, roster, 0).length > 0;
}

export function teamDepth(roster, unavailable = new Set(), ownPicks = []) {
  if (ownPicks.length >= ROLES.length) return { complete: true };

  let possible = [];
  for (let wildcards = 0; wildcards <= ownPicks.length && !possible.length; wildcards++)
    possible = assignments(ownPicks, roster, wildcards);

  const burned = new Set([...unavailable, ...ownPicks]);
  let best = null;
  for (const assigned of possible) {
    const open = ROLES.filter((role) => !Object.hasOwn(assigned, role));
    const depth = breakPoint(roster, burned, open);
    if (!best || depth.count > best.count) best = { ...depth, assigned };
  }
  return best ?? { count: 0, roles: [], champions: [], assigned: {} };
}

// Every pick made in games 0..gameIndex: what Fearless removes from the next game.
export function picksThrough(series, gameIndex) {
  return new Set(series.games.slice(0, gameIndex + 1)
    .flatMap((game) => [...teamPicks(game, 'us'), ...teamPicks(game, 'them')]));
}

// Depth at the start of the series and after each completed game.
export function depthTrajectory(series, roster) {
  const points = [{ label: 'Series start', depth: teamDepth(roster) }];
  series.games.forEach((game, index) => {
    if (nextStep(game)) return;
    points.push({ label: `After game ${index + 1}`, depth: teamDepth(roster, picksThrough(series, index)) });
  });
  return points;
}

// Every ban one team has cast this series, grouped by the roles of the other roster's comfort pools it hit.
export function banTargets(series, roster, banningTeam) {
  const roles = ROLES.map((role) => ({ role, bans: [] }));
  const missed = [];
  let landed = 0;
  series.games.forEach((game, index) => {
    for (const champion of teamBans(game, banningTeam)) {
      const ban = { game: index + 1, champion };
      const hit = roles.filter(({ role }) => (roster[role] ?? []).includes(champion));
      hit.forEach(({ bans }) => bans.push(ban));
      if (hit.length) landed++;
      else missed.push(ban);
    }
  });
  return { roles, missed, landed };
}
