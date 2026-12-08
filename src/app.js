import { ROLES } from './engine.js';
import { CHAMPIONS } from './champions.js';
import {
  DRAFT_ORDER, banTargets, depthTrajectory, fitsRoles, nextStep, picksThrough, teamDepth, teamPicks, unavailableChampions,
} from './series.js';

const KEY = 'fearless-depth-series-v2';
const sample = () => ({
  roster: {
    top: ['Ornn', 'Gnar', 'Aatrox', 'Jax', 'Rumble'],
    jungle: ['Vi', 'Sejuani', 'Xin Zhao', 'Wukong', 'Nocturne'],
    mid: ['Ahri', 'Orianna', 'Azir', 'Sylas', 'Rumble'],
    bot: ['Jinx', 'Kai\'Sa', 'Ezreal', 'Varus'],
    support: ['Nautilus', 'Rakan', 'Alistar', 'Braum'],
  },
  opponent: {
    top: ['Gnar', 'Camille', 'Ornn', 'Renekton'],
    jungle: ['Vi', 'Xin Zhao', 'Wukong', 'Sejuani'],
    mid: ['Orianna', 'Azir', 'Ahri', 'Syndra'],
    bot: ['Kai\'Sa', 'Jinx', 'Xayah', 'Varus'],
    support: ['Rakan', 'Nautilus', 'Lulu', 'Braum'],
  },
  series: { games: [{ blue: 'us', actions: [] }] },
  gameIndex: 0,
});

const validRoster = (roster) => roster && ROLES.every((role) => Array.isArray(roster[role]) &&
  roster[role].every((champion) => typeof champion === 'string'));

function validState(value) {
  return validRoster(value?.roster) && validRoster(value?.opponent) &&
    Array.isArray(value.series?.games) && value.series.games.length > 0 && value.series.games.length <= 5 &&
    value.series.games.every((game) => ['us', 'them'].includes(game.blue) && Array.isArray(game.actions) &&
      game.actions.length <= DRAFT_ORDER.length && game.actions.every((champion) => typeof champion === 'string')) &&
    Number.isInteger(value.gameIndex) && value.gameIndex >= 0 && value.gameIndex < value.series.games.length;
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (validState(saved)) return saved;
  } catch { /* corrupt or unavailable storage: start from the sample */ }
  return sample();
}

let state = load();
const $ = (id) => document.getElementById(id);
const title = (s) => s[0].toUpperCase() + s.slice(1);

function el(tag, text, props = {}) {
  const node = Object.assign(document.createElement(tag), props);
  if (text !== undefined) node.textContent = text;
  return node;
}

const findChampion = (text) =>
  CHAMPIONS.find((c) => c.toLowerCase() === text.trim().toLowerCase());

const currentGame = () => state.series.games[state.gameIndex];
const isLatestGame = () => state.gameIndex === state.series.games.length - 1;
const teamOnSide = (game, side) => side === 'blue' ? game.blue : game.blue === 'us' ? 'them' : 'us';

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode */ }
}

function chip(name, label, onRemove, gone = false) {
  const li = el('li');
  const button = el('button', `${name} ×`, { type: 'button', className: gone ? 'gone' : '' });
  button.setAttribute('aria-label', `${label} ${name}`);
  button.onclick = () => { onRemove(); render(); };
  li.append(button);
  return li;
}

const without = (list, item) => list.filter((x) => x !== item);

function addForm(rosterKey, role) {
  const form = el('form');
  form.className = 'pool-add-form';
  const input = el('input', undefined, { name: 'champion', placeholder: 'Champion name', required: true });
  input.setAttribute('list', 'champions');
  input.setAttribute('aria-label', `Add ${role} comfort pick`);
  form.append(input, el('button', 'Add', { type: 'submit' }));
  form.onsubmit = (event) => {
    event.preventDefault();
    const champ = findChampion(input.value);
    if (!champ) return reject(input);
    if (!state[rosterKey][role].includes(champ)) state[rosterKey][role].push(champ);
    render();
    document.querySelector(`[aria-label="Add ${role} comfort pick"]`).focus();
  };
  return form;
}

function reject(input, message = 'Pick a champion from the list') {
  input.setCustomValidity(message);
  input.reportValidity();
  input.oninput = () => input.setCustomValidity('');
}

function renderPools(rosterKey, containerId, gone) {
  const roster = state[rosterKey];
  $(containerId).replaceChildren(...ROLES.map((role) => {
    const row = el('div', undefined, { className: 'role-row' });
    const list = el('ul', undefined, { className: 'chips' });
    list.append(...roster[role].map((champion) => chip(champion, `Remove ${champion} from ${title(role)}`,
      () => { roster[role] = without(roster[role], champion); }, gone.has(champion))));
    row.append(el('strong', title(role), { className: 'role-name' }), list, addForm(rosterKey, role));
    return row;
  }));
}

function renderSeriesBar() {
  const buttons = Array.from({ length: 5 }, (_, index) => {
    const button = el('button', `Game ${index + 1}`, { type: 'button', className: 'game-tab' });
    button.disabled = index >= state.series.games.length;
    button.setAttribute('aria-pressed', String(index === state.gameIndex));
    if (index === state.gameIndex) button.classList.add('selected');
    button.onclick = () => { state.gameIndex = index; render(); };
    return button;
  });
  $('series-bar').replaceChildren(...buttons);

  const select = $('blue-side');
  select.value = currentGame().blue;
  $('side-control').onchange = () => {
    currentGame().blue = select.value;
    render();
  };
}

function renderBoard(game, step) {
  const countByType = { blue: { ban: 0, pick: 0 }, red: { ban: 0, pick: 0 } };
  for (const entry of DRAFT_ORDER) countByType[entry.side][entry.type]++;

  $('draft-board').replaceChildren(...['blue', 'red'].map((side) => {
    const section = el('section', undefined, { className: `draft-column ${side}` });
    const label = teamOnSide(game, side) === 'us' ? 'Our team' : 'Opponent';
    section.append(el('h3', `${title(side)} side · ${label}`));
    const list = el('ol', undefined, { className: 'draft-steps' });
    list.append(...DRAFT_ORDER.flatMap((entry, index) => {
      if (entry.side !== side) return [];
      const stepNumber = countByType[side][entry.type] -
        DRAFT_ORDER.slice(index + 1).filter((later) => later.side === side && later.type === entry.type).length;
      const row = el('li', undefined, { className: 'draft-step' });
      const actionNumber = String(index + 1).padStart(2, '0');
      row.append(el('span', actionNumber, { className: 'step-order' }),
        el('span', `${title(entry.type)} ${stepNumber}`, { className: 'step-kind' }),
        el('span', game.actions[index] ?? '—', { className: 'step-champion' }));
      if (index === game.actions.length && step) {
        row.classList.add('current-step');
        row.setAttribute('aria-current', 'step');
      } else if (index < game.actions.length) row.classList.add('recorded-step');
      return [row];
    }));
    section.append(list);
    return section;
  }));
}

function depthCard(label, result) {
  const card = el('article', undefined, { className: 'depth-card' });
  card.append(el('h3', label));
  if (result.complete) {
    card.append(el('p', 'All five roles are filled for this draft.', { className: 'depth-count' }));
  } else {
    const amount = result.count === 0 ? '0 well-aimed bans' :
      `${result.count} well-aimed ban${result.count === 1 ? '' : 's'}`;
    card.append(el('p', amount, { className: 'depth-count' }));
    card.append(el('p', result.count === 0
      ? 'The remaining comfort draft is already broken.'
      : `Worst case: the remaining draft breaks on ${result.roles.map(title).join(' + ')}.`));
    if (result.champions.length)
      card.append(el('p', `Example bans: ${result.champions.join(', ')}.`, { className: 'hint' }));
  }
  return card;
}

function rosterChampions(roster) {
  return [...new Set(ROLES.flatMap((role) => roster[role]))];
}

function renderTrajectory() {
  const ours = depthTrajectory(state.series, state.roster);
  const theirs = depthTrajectory(state.series, state.opponent);
  const cell = (point, previous) => {
    const td = el('td');
    td.append(el('span', String(point.depth.count), { className: 'trajectory-count' }));
    if (previous && point.depth.count !== previous.depth.count) {
      const change = point.depth.count - previous.depth.count;
      td.append(el('span', ` (${change > 0 ? '+' : '−'}${Math.abs(change)})`, { className: 'trajectory-change' }));
    }
    if (point.depth.count <= 1 && point.depth.roles.length)
      td.append(el('span', ` · ${point.depth.roles.map(title).join(' + ')}`, { className: 'trajectory-roles' }));
    return td;
  };
  $('trajectory-body').replaceChildren(...ours.map((point, index) => {
    const row = el('tr');
    row.append(el('th', point.label, { scope: 'row' }), cell(point, ours[index - 1]), cell(theirs[index], theirs[index - 1]));
    return row;
  }));
}

function banSummary(who, target, result) {
  const cast = result.landed + result.missed.length;
  if (!cast) return `${who} have not banned yet this series.`;
  const top = Math.max(...result.roles.map(({ bans }) => bans.length));
  const focus = result.roles.filter(({ bans }) => bans.length === top).map(({ role }) => title(role));
  const lead = `${who} landed ${result.landed} of ${cast} bans on ${target} comfort pools`;
  return top ? `${lead}; most on ${focus.join(' and ')} (${top}).` : `${lead}.`;
}

function renderBanTargets() {
  const onUs = banTargets(state.series, state.roster, 'them');
  const onThem = banTargets(state.series, state.opponent, 'us');
  $('ban-summary').replaceChildren(
    el('li', banSummary('The opponent', 'our', onUs)),
    el('li', banSummary('We', 'their', onThem)));
  const cell = (bans, most) => {
    const td = el('td');
    td.append(el('span', String(bans.length), { className: 'trajectory-count' }));
    if (bans.length) td.append(el('span', ` · ${bans.map((b) => `G${b.game} ${b.champion}`).join(', ')}`,
      { className: 'trajectory-roles' }));
    if (bans.length && bans.length === most) td.className = 'ban-focus';
    return td;
  };
  const most = (result) => Math.max(...result.roles.map(({ bans }) => bans.length));
  $('ban-targets-body').replaceChildren(...ROLES.map((role, index) => {
    const row = el('tr');
    row.append(el('th', title(role), { scope: 'row' }),
      cell(onUs.roles[index].bans, most(onUs)), cell(onThem.roles[index].bans, most(onThem)));
    return row;
  }));
}

function renderSuggestions(step, game, gone, ourPicks, theirPicks, ourDepth, theirDepth) {
  const list = $('suggestions');
  list.replaceChildren();
  if (!step || teamOnSide(game, step.side) !== 'us') {
    $('suggestion-title').textContent = step ? 'Opponent to act' : 'Draft complete';
    $('suggestion-copy').textContent = step ? 'The opponent acts now; review both depth readouts.' :
      'This draft is complete. Review remaining depth for the next game.';
    list.append(el('li', 'No suggestion to record on this step.'));
    return;
  }

  const banning = step.type === 'ban';
  const roster = banning ? state.opponent : state.roster;
  const picks = banning ? theirPicks : ourPicks;
  const baseline = banning ? theirDepth : ourDepth;
  $('suggestion-title').textContent = banning ? 'Opponent losses to consider' : 'Comfort picks to consider';
  $('suggestion-copy').textContent = banning
    ? 'Options whose loss causes the largest drop in the opponent’s remaining depth.'
    : 'Available comfort picks that leave our highest remaining depth. You choose.';

  let candidates = rosterChampions(roster).filter((champion) => !gone.has(champion));
  if (!banning && fitsRoles(roster, picks))
    candidates = candidates.filter((champion) => fitsRoles(roster, [...picks, champion]));
  const scored = candidates.map((champion) => {
    const result = teamDepth(roster, new Set([...gone, ...(banning ? [champion] : [])]),
      banning ? picks : [...picks, champion]);
    return { champion, result, count: result.complete ? 0 : result.count };
  });
  const target = banning
    ? Math.min(...scored.filter((item) => item.count < baseline.count).map((item) => item.count), Infinity)
    : Math.max(...scored.map((item) => item.count), -1);
  const choices = scored.filter((item) => banning
    ? item.count < baseline.count && item.count === target
    : item.count === target).sort((a, b) => a.champion.localeCompare(b.champion));

  if (!choices.length) {
    list.append(el('li', banning
      ? 'No available opponent pick lowers their depth further.'
      : 'No available comfort picks in this roster.'));
    return;
  }
  list.append(...choices.slice(0, 6).map(({ champion, result, count }) => {
    const item = el('li');
    const detail = banning
      ? `${champion} · depth falls to ${count} well-aimed bans`
      : `${champion} · leaves ${result.complete ? 'all five roles filled' :
        `${count} well-aimed ban${count === 1 ? '' : 's'}`}`;
    const button = el('button', detail, { type: 'button', className: 'suggestion-button' });
    button.onclick = () => recordChampion(champion);
    item.append(button);
    return item;
  }));
}

function recordChampion(value) {
  const game = currentGame();
  const step = nextStep(game);
  const champion = findChampion(value);
  if (!champion) {
    $('feedback').textContent = 'Choose a champion from the list.';
    return false;
  }
  if (!step) return false;
  const gone = unavailableChampions(state.series, state.gameIndex);
  if (gone.has(champion)) {
    $('feedback').textContent = `${champion} is unavailable: it was picked earlier or already used this game.`;
    return false;
  }
  game.actions.push(champion);
  $('champion-input').value = '';
  $('feedback').textContent = '';
  render();
  $('champion-input')?.focus();
  return true;
}

function render() {
  const game = currentGame();
  const step = nextStep(game);
  const gone = unavailableChampions(state.series, state.gameIndex);
  const ourPicks = teamPicks(game, 'us');
  const theirPicks = teamPicks(game, 'them');
  const ourCurrentDepth = teamDepth(state.roster, gone, ourPicks);
  const theirCurrentDepth = teamDepth(state.opponent, gone, theirPicks);
  const finished = !step;
  const nextGameGone = finished ? picksThrough(state.series, state.gameIndex) : gone;
  const ourDepth = finished ? teamDepth(state.roster, nextGameGone) : ourCurrentDepth;
  const theirDepth = finished ? teamDepth(state.opponent, nextGameGone) : theirCurrentDepth;

  renderSeriesBar();
  $('draft-status').textContent = step
    ? `Step ${game.actions.length + 1} of ${DRAFT_ORDER.length} · ${title(step.side)} ${step.type}`
    : 'All 20 draft steps are complete.';
  $('draft-status').className = step ? `turn-${step.side}` : 'turn-complete';
  $('action-label').textContent = step ? `Record the ${step.type}` : 'Draft complete';
  $('record-form').hidden = !step;
  $('undo-action').hidden = !isLatestGame() || game.actions.length === 0;
  $('undo-action').onclick = () => { game.actions.pop(); $('feedback').textContent = ''; render(); };
  $('next-game').hidden = !(finished && isLatestGame() && state.series.games.length < 5);
  $('next-game').onclick = () => {
    if (!nextStep(currentGame()) && state.series.games.length < 5) {
      state.series.games.push({ blue: 'us', actions: [] });
      state.gameIndex = state.series.games.length - 1;
      render();
    }
  };
  $('record-form').onsubmit = (event) => {
    event.preventDefault();
    recordChampion($('champion-input').value);
  };
  renderBoard(game, step);

  const label = finished ? 'Remaining depth after this game' : 'Live depth for this draft';
  $('depth-caption').textContent = `${label} · measured in well-aimed bans, never games`;
  $('depth-readouts').replaceChildren(
    depthCard('Our team', ourDepth), depthCard('Opponent', theirDepth));

  const burned = [...picksThrough(state.series, state.gameIndex - 1)];
  $('burned-picks').replaceChildren(...(burned.length
    ? burned.map((champion) => el('li', champion, { className: 'burned-chip' }))
    : [el('li', 'No champions burned yet.')]));
  renderTrajectory();
  renderBanTargets();

  renderSuggestions(step, game, gone, ourPicks, theirPicks, ourCurrentDepth, theirCurrentDepth);
  renderPools('roster', 'our-pools', gone);
  renderPools('opponent', 'opponent-pools', gone);
  persist();
}

$('champions').append(...CHAMPIONS.map((c) => el('option', undefined, { value: c })));
$('new-series').onclick = () => {
  state.series = { games: [{ blue: 'us', actions: [] }] };
  state.gameIndex = 0;
  $('feedback').textContent = '';
  render();
};
$('champion-input').oninput = () => { $('feedback').textContent = ''; };
render();
