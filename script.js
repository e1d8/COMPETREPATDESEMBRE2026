import { ConfigurationError } from './firestore-client.js?v=2';
import { readDashboard, summarizeResults } from './results-reader.js?v=4';
import { rankParticipants } from './public-results.js?v=1';

const byId = id => document.getElementById(id);
const integer = new Intl.NumberFormat('ca-ES', { useGrouping: 'always' });
const publicationFormat = new Intl.DateTimeFormat('ca-ES', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Madrid'
});
const allowMotion = matchMedia('(prefers-reduced-motion: no-preference)');

const categories = new Map([
  ['general', 'General'],
  ['femeni', 'Femení'],
  ['masculi', 'Masculí']
]);
const outcomes = ['flash', 'regular'];
const categoryButtons = document.querySelectorAll('.category-buttons button');
const rankingTemplate = byId('ranking-row');
const blockTemplate = byId('block-row');
const dataStatus = byId('data-status');
const results = byId('results');
let participants = [];

function categoryFromUrl() {
  const category = new URLSearchParams(location.search).get('categoria');
  return categories.has(category) ? category : 'general';
}

function renderRanking(selection) {
  const category = categories.get(selection);
  const general = selection === 'general';
  const ranked = general ? participants : participants.filter(entry => entry.category === category);
  const rows = document.createDocumentFragment();

  for (const { name, total, position } of rankParticipants(ranked)) {
    const row = rankingTemplate.content.firstElementChild.cloneNode(true);
    row.querySelector('.rank-position').textContent = integer.format(position);
    row.querySelector('.participant-name').textContent = name;
    row.querySelector('.rank-points').textContent = integer.format(total);
    rows.append(row);
  }

  for (const button of categoryButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.category === selection));
  }
  byId('ranking-body').replaceChildren(rows);

  const table = byId('ranking-table');
  table.hidden = ranked.length === 0;
  table.setAttribute('aria-label', `Classificació · ${category}`);

  const status = byId('ranking-status');
  status.classList.toggle('sr-only', ranked.length > 0);
  if (ranked.length) {
    const label = ranked.length === 1 ? 'participant' : 'participants';
    status.textContent = `${category}. ${integer.format(ranked.length)} ${label}.`;
  } else {
    status.textContent = general ? 'Encara no hi ha participants.' : 'Encara no hi ha participants en esta categoria.';
  }
}

for (const button of categoryButtons) {
  button.addEventListener('click', () => {
    const { category } = button.dataset;
    const url = new URL(location.href);
    if (category === 'general') url.searchParams.delete('categoria');
    else url.searchParams.set('categoria', category);
    history.replaceState(history.state, '', url);
    renderRanking(category);
  });
}

function renderCount(element, count) {
  const formatted = integer.format(count);
  if (!allowMotion.matches || count === 0) {
    element.textContent = formatted;
    return;
  }

  const duration = 650;
  let startedAt;
  element.textContent = integer.format(0);

  function advance(timestamp) {
    startedAt ??= timestamp;
    const progress = (timestamp - startedAt) / duration;
    if (progress >= 1 || !allowMotion.matches) {
      element.textContent = formatted;
      return;
    }

    const eased = 1 - (1 - progress) ** 3;
    element.textContent = integer.format(Math.floor(count * eased));
    requestAnimationFrame(advance);
  }

  requestAnimationFrame(advance);
}

function renderAverageScore(score) {
  const value = byId('average-score');
  if (score === null) {
    value.textContent = '—';
    return;
  }

  const number = document.createElement('span');
  const unit = document.createElement('span');
  unit.className = 'metric-unit';
  unit.textContent = 'pts';
  value.replaceChildren(number, ' ', unit);
  renderCount(number, Math.floor(score));
}

function animateBlockBars(list) {
  if (!allowMotion.matches || !('IntersectionObserver' in window)) return;

  const visibleShare = .35;
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.intersectionRatio < visibleShare) continue;
      entry.target.classList.replace('bar-pending', 'bar-revealed');
      observer.unobserve(entry.target);
    }
  }, { threshold: visibleShare });

  for (const bar of list.querySelectorAll('.block-bar')) {
    if (bar.querySelector('.block-fill').hidden) continue;
    bar.classList.add('bar-pending');
    observer.observe(bar);
  }
}

function renderBlocks({ blocks, participantCount }, flashEnabled) {
  byId('block-legend').hidden = participantCount === 0;
  byId('flash-legend').hidden = !flashEnabled;
  byId('blocks-empty').hidden = participantCount > 0;
  if (!participantCount) return;

  const rows = document.createDocumentFragment();
  const participantsLabel = integer.format(participantCount);

  for (const block of blocks) {
    const row = blockTemplate.content.firstElementChild.cloneNode(true);
    row.querySelector('.block-name').textContent = `Bloc ${block.number}`;
    row.querySelector('.block-fraction').textContent = `${integer.format(block.completed)}/${participantsLabel}`;

    const fill = row.querySelector('.block-fill');
    fill.style.inlineSize = `${(block.completed / participantCount) * 100}%`;
    fill.hidden = block.completed === 0;
    for (const outcome of outcomes) {
      row.querySelector(`.fill-${outcome}`).style.flexGrow = block[outcome];
    }
    for (const count of row.querySelectorAll('[data-count]')) {
      const outcome = count.dataset.count;
      count.querySelector('strong').textContent = integer.format(block[outcome]);
      count.hidden = outcome === 'flash' && !flashEnabled;
    }
    rows.append(row);
  }

  const list = byId('block-list');
  list.replaceChildren(rows);
  animateBlockBars(list);
}

async function loadResults() {
  dataStatus.dataset.state = 'loading';
  dataStatus.textContent = 'S’estan carregant els resultats…';

  try {
    const dashboard = await readDashboard();
    if (!dashboard) {
      dataStatus.dataset.state = 'empty';
      dataStatus.textContent = 'La classificació encara no està disponible. Recarrega la pàgina més tard.';
      return;
    }
    participants = dashboard.participants;
    const publicationTime = byId('publication-time');
    publicationTime.dateTime = dashboard.publishedAt.toISOString();
    publicationTime.textContent = publicationFormat.format(dashboard.publishedAt);
    const summary = summarizeResults(dashboard);

    renderCount(byId('participant-count'), summary.participantCount);
    renderAverageScore(summary.averageScore);
    renderRanking(categoryFromUrl());
    renderBlocks(summary, dashboard.flashEnabled);

    dataStatus.hidden = true;
    results.hidden = false;

    const section = byId(location.hash.slice(1));
    if (results.contains(section)) section.scrollIntoView();
  } catch (error) {
    dataStatus.dataset.state = 'error';
    dataStatus.textContent = error instanceof ConfigurationError
      ? `${error.message} Recarrega la pàgina per tornar-ho a provar.`
      : 'No s’han pogut carregar els resultats. Comprova la connexió i recarrega la pàgina.';
  }
}

loadResults();
