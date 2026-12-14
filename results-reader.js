import { readPublicResults } from './public-results.js?v=1';
import { blockCount } from './scoring.js?v=1';

let dashboard;

export async function readDashboard(client) {
  if (client) return readPublicResults(client);
  dashboard ??= import('./firestore-client.js?v=2')
    .then(({ openFirestore }) => openFirestore())
    .then(readPublicResults);
  return dashboard;
}

export function summarizeResults({ participants, flashEnabled }) {
  const participantCount = participants.length;
  const blocks = Array.from({ length: blockCount }, (_, index) => ({
    number: index + 1,
    flash: 0,
    regular: 0
  }));
  let totalScore = 0;

  for (const { results, total } of participants) {
    totalScore += total;
    for (const block of blocks) {
      const outcome = results[block.number];
      if (outcome === 'flash' && flashEnabled) {
        block.flash += 1;
      } else if (outcome === 'regular' || outcome === 'flash') {
        block.regular += 1;
      }
    }
  }

  for (const block of blocks) {
    block.completed = block.flash + block.regular;
  }

  return {
    participantCount,
    averageScore: participantCount ? totalScore / participantCount : null,
    blocks
  };
}
