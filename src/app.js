import { ROLES, banThreats, breakPoint, planOptions, practiceTargets } from './engine.js';
import { CHAMPIONS } from './champions.js';

const KEY = 'fearless-depth-v1';
const sample = () => ({
  roster: {
    top: ['Ornn', 'Gnar', 'Aatrox', 'Jax', 'Rumble'],
    jungle: ['Vi', 'Sejuani', 'Xin Zhao', 'Wukong', 'Nocturne'],
    mid: ['Ahri', 'Orianna', 'Azir', 'Sylas', 'Rumble'],
    bot: ['Jinx', 'Kai\'Sa', 'Ezreal', 'Varus'],
    support: ['Nautilus', 'Rakan', 'Alistar', 'Braum'],
  },
  burned: [],
  bans: [],
});

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved?.roster && Array.isArray(saved.burned) && Array.isArray(saved.bans)) return saved;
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

function chip(name, label, onRemove, gone = false) {
  const li = el('li');
  const button = el('button', `${name} ×`, { type: 'button', className: gone ? 'gone' : '' });
  button.setAttribute('aria-label', `${label} ${name}`);
  button.onclick = () => { onRemove(); render(); };
  li.append(button);
  return li;
}

const without = (list, item) => list.filter((x) => x !== item);

function addForm(role) {
  const form = el('form');
  const input = el('input', undefined, { name: 'champion', placeholder: 'Add champion', required: true });
  input.setAttribute('list', 'champions');
  input.setAttribute('aria-label', `Add champion to ${role}`);
  form.append(input);
  form.onsubmit = (event) => {
    event.preventDefault();
    const champ = findChampion(input.value);
    if (!champ) return reject(input);
    if (!state.roster[role].includes(champ)) state.roster[role].push(champ);
    render();
    document.querySelector(`[aria-label="Add champion to ${role}"]`).focus();
  };
  return form;
}

function reject(input, message = 'Pick a champion from the list') {
  input.setCustomValidity(message);
  input.reportValidity();
  input.oninput = () => input.setCustomValidity('');
}

function renderOptions(gone) {
  const options = planOptions(state.roster, gone);
  $('options').replaceChildren(...options.map((o) => {
    const li = el('li');
    li.append(el('div', ROLES.map((r) => `${title(r)}: ${o.comp[r]}`).join(' · ')));
    li.append(el('div', o.next.count === 0
      ? 'Next game: no full comfort composition left.'
      : `Next game: breaks after ${o.next.count} ban(s) on ${o.next.roles.join(' + ')}.`,
    { className: 'hint' }));
    const use = el('button', 'We played this', { type: 'button' });
    use.onclick = () => {
      state.burned = [...new Set([...state.burned, ...Object.values(o.comp)])];
      state.bans = [];
      render();
    };
    li.append(use);
    return li;
  }));
  if (!options.length) $('options').append(el('p', 'Add champions to the highlighted roles.'));
}

function renderWeakPoints(gone) {
  const bans = (n) => (n === 0 ? 'the comfort draft is broken' : `${n} well-aimed ban${n === 1 ? '' : 's'} would break it`);
  const threats = banThreats(state.roster, gone);
  const lines = threats.slice(0, 5).map(({ champion, count, roles }) => el('li',
    `Lose ${champion} and ${bans(count)} (${roles.map(title).join(' + ')}).`));
  if (threats.length > 5) lines.push(el('li', `…and ${threats.length - 5} more champions like these.`));
  if (!lines.length) lines.push(el('li', 'No single loss makes the draft more fragile.'));
  $('ban-threats').replaceChildren(...lines);

  const targets = practiceTargets(state.roster, gone);
  $('practice-targets').replaceChildren(...(targets.length
    ? targets.map(({ role, count }) => el('li',
      `One new comfort pick for ${title(role)}: breaking the draft would then take ${count} well-aimed ban${count === 1 ? '' : 's'}.`))
    : [el('li', 'No single new champion makes the draft harder to break.')]
  ));
}

function render() {
  const gone = new Set([...state.burned, ...state.bans]);
  const now = breakPoint(state.roster, gone);
  const roles = now.roles.map(title).join(' + ');
  $('verdict').textContent = now.count === 0
    ? `Out of comfort: ${roles} cannot all be covered.`
    : `${now.count} well-aimed ban(s) break your comfort draft. Weakest: ${roles} ` +
      `(for example ${now.champions.join(', ')}).`;

  for (const kind of ['burned', 'bans']) {
    $(kind).replaceChildren(...state[kind].map((c) =>
      chip(c, 'Make available again', () => { state[kind] = without(state[kind], c); })));
  }

  $('pools').replaceChildren(...ROLES.map((role) => {
    const row = el('div', undefined, { className: 'role' });
    const left = state.roster[role].filter((c) => !gone.has(c)).length;
    const list = el('ul', undefined, { className: 'chips' });
    list.append(...state.roster[role].map((c) => chip(c, `Remove from ${role}`,
      () => { state.roster[role] = without(state.roster[role], c); }, gone.has(c))));
    row.append(el('strong', `${title(role)} (${left})`,
      { className: now.roles.includes(role) ? 'weak' : '' }), list, addForm(role));
    return row;
  }));

  renderWeakPoints(gone);
  renderOptions(gone);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode */ }
}

$('champions').append(...CHAMPIONS.map((c) => el('option', undefined, { value: c })));
$('burn').onsubmit = (event) => {
  event.preventDefault();
  const input = event.target.elements.champion;
  const champ = findChampion(input.value);
  if (!champ) return reject(input);
  const kind = event.submitter?.value ?? 'burned';
  if ([...state.burned, ...state.bans].includes(champ)) return reject(input, `${champ} is already unavailable`);
  state[kind].push(champ);
  input.value = '';
  render();
};
$('reset-series').onclick = () => { state.burned = []; state.bans = []; render(); };
$('reset-all').onclick = () => { state = sample(); render(); };
render();
