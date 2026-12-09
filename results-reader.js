import { loadScoring, openFirestore } from './firestore-client.js';
import { blockCount, eventId } from './scoring.js?v=1';

export async function readDashboard(client) {
  client ??= await openFirestore();
  const scoring = await loadScoring(client);
  const { db, sdk } = client;
  const snapshot = await sdk.getDocs(sdk.collection(db, 'events', eventId, 'participants'));

  const participants = snapshot.docs.map(document => {
    const { dorsal, name, category, results: storedResults } = document.data();
    const results = storedResults ?? {};
    return { dorsal, name, category, results, total: scoring.total(results) };
  }).sort((left, right) => right.total - left.total ||
    left.dorsal.length - right.dorsal.length || left.dorsal.localeCompare(right.dorsal));

  return { participants, flashEnabled: scoring.flashEnabled };
}

export function summarizeResults({ participants, flashEnabled }) {
  const participantCount = participants.length;
  const blocks = Array.from({ length: blockCount }, (_, index) => ({
    number: index + 1,
    flash: 0,
    regular: 0
  }));
  let totalScore = 0;
  let bestScore = 0;

  for (const { results, total } of participants) {
    totalScore += total;
    bestScore = Math.max(bestScore, total);
    for (const block of blocks) {
      const outcome = results[block.number];
      if (outcome === 'flash' && flashEnabled) {
        block.flash += 1;
      } else if (outcome === 'regular' || outcome === 'flash') {
        block.regular += 1;
      }
    }
  }

  let completedCount = 0;
  for (const block of blocks) {
    block.completed = block.flash + block.regular;
    block.unrecorded = participantCount - block.completed;
    completedCount += block.completed;
  }

  return {
    participantCount,
    averageScore: participantCount ? totalScore / participantCount : null,
    bestScore: participantCount ? bestScore : null,
    completedCount,
    blocks
  };
}
