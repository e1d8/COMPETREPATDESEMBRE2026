import { ConfigurationError } from './firestore-client.js';
import { readDashboard, summarizeResults } from './results-reader.js';

const byId = id => document.getElementById(id);
const integer = new Intl.NumberFormat('ca-ES', { useGrouping: 'always' });
const decimal = new Intl.NumberFormat('ca-ES', { useGrouping: 'always', maximumFractionDigits: 1 });
const readTime = new Intl.DateTimeFormat('ca-ES', {
  timeZone: 'Europe/Madrid',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit'
});

const categories = new Map([
  ['general', 'General'],
  ['femeni', 'Femení'],
  ['masculi', 'Masculí']
]);
const outcomes = ['flash', 'regular', 'unrecorded'];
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

  ranked.forEach(({ dorsal, name, category, total }, index) => {
    const row = rankingTemplate.content.firstElementChild.cloneNode(true);
    row.querySelector('.rank-position').textContent = integer.format(index + 1);
    row.querySelector('.participant-name').textContent = name;
    row.querySelector('.participant-details').textContent = `#${dorsal} · ${category}`;
    row.querySelector('.rank-points').textContent = integer.format(total);
    rows.append(row);
  });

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

function renderScore(id, score, formatter) {
  const value = byId(id);
  if (score === null) {
    value.textContent = '—';
    return;
  }

  const unit = document.createElement('span');
  unit.className = 'metric-unit';
  unit.textContent = 'pts';
  value.replaceChildren(formatter.format(score), ' ', unit);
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
    row.querySelector('.block-total').textContent = `${integer.format(block.completed)} de ${participantsLabel} amb el bloc superat`;

    for (const outcome of outcomes) {
      row.querySelector(`.fill-${outcome}`).style.flexGrow = block[outcome];
      const count = row.querySelector(`[data-count="${outcome}"]`);
      count.firstElementChild.textContent = integer.format(block[outcome]);
      count.hidden = outcome === 'flash' && !flashEnabled;
    }
    rows.append(row);
  }

  byId('block-list').replaceChildren(rows);
}

async function loadResults() {
  dataStatus.dataset.state = 'loading';
  dataStatus.textContent = 'S’estan carregant els resultats…';

  try {
    const dashboard = await readDashboard();
    const fetchedAt = new Date();
    participants = dashboard.participants;
    const summary = summarizeResults(dashboard);

    byId('participant-count').textContent = integer.format(summary.participantCount);
    byId('completed-count').textContent = integer.format(summary.completedCount);
    renderScore('average-score', summary.averageScore, decimal);
    renderScore('best-score', summary.bestScore, integer);
    renderRanking(categoryFromUrl());
    renderBlocks(summary, dashboard.flashEnabled);

    const time = document.createElement('time');
    time.dateTime = fetchedAt.toISOString();
    time.textContent = readTime.format(fetchedAt);
    dataStatus.dataset.state = 'ready';
    dataStatus.replaceChildren('Dades consultades a les ', time);
    byId('result-navigation').hidden = false;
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
