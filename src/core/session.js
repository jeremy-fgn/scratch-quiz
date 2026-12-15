import { CATEGORY_IDS } from '../data/avatars.js';
import { shuffle } from './shuffle.js';

export const SESSION_MIX = {
  10: { classic: 5, demo: 4, tierlist: 1 },
  20: { classic: 10, demo: 8, tierlist: 2 },
  30: { classic: 15, demo: 13, tierlist: 2 },
  40: { classic: 20, demo: 17, tierlist: 3 },
};

function getMixForCount(targetCount) {
  if (SESSION_MIX[targetCount]) {
    return { ...SESSION_MIX[targetCount] };
  }
  const tierlist = Math.max(0, Math.min(3, Math.round(targetCount / 12)));
  const remaining = Math.max(0, targetCount - tierlist);
  const demo = Math.floor(remaining * 0.45);
  const classic = remaining - demo;
  return { classic, demo, tierlist };
}

function sampleBalanced(items, count, rng, excludeIds = new Set()) {
  if (count <= 0 || !Array.isArray(items) || items.length === 0) {
    return [];
  }

  const buckets = new Map();
  for (const cat of CATEGORY_IDS) {
    buckets.set(cat, []);
  }

  for (const item of items) {
    if (!item || excludeIds.has(item.id)) continue;
    const cat = item.category || 'other';
    if (!buckets.has(cat)) {
      buckets.set(cat, []);
    }
    buckets.get(cat).push(item);
  }

  for (const [cat, list] of buckets.entries()) {
    buckets.set(cat, shuffle(list, rng));
  }

  const categoryOrder = [
    ...shuffle(CATEGORY_IDS, rng),
    ...Array.from(buckets.keys()).filter((k) => !CATEGORY_IDS.includes(k)),
  ];

  const picked = [];
  while (picked.length < count) {
    let addedInRound = false;
    for (const cat of categoryOrder) {
      if (picked.length >= count) break;
      const bucket = buckets.get(cat);
      if (bucket && bucket.length > 0) {
        picked.push(bucket.shift());
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
  }

  return picked;
}

function spaceTierlists(questionItems, tierlistItems, rng) {
  if (tierlistItems.length === 0) return [...questionItems];
  if (questionItems.length === 0) return [...tierlistItems];

  const m = questionItems.length;
  const k = tierlistItems.length;
  const gaps = [];
  let prevGap = 0;

  for (let i = 0; i < k; i += 1) {
    const remainingTierlists = k - 1 - i;
    const minGap = Math.max(1, prevGap + 1);
    const maxGap = Math.max(minGap, m - remainingTierlists);
    const ideal = Math.round(((i + 1) * m) / (k + 1));
    const jitter = Math.floor(rng() * 3) - 1;
    const gap = Math.max(minGap, Math.min(maxGap, ideal + jitter));
    gaps.push(gap);
    prevGap = gap;
  }

  const combined = [];
  let tIdx = 0;
  for (let qIdx = 0; qIdx < m; qIdx += 1) {
    combined.push(questionItems[qIdx]);
    while (tIdx < k && gaps[tIdx] === qIdx + 1) {
      combined.push(tierlistItems[tIdx]);
      tIdx += 1;
    }
  }
  while (tIdx < k) {
    combined.push(tierlistItems[tIdx]);
    tIdx += 1;
  }

  return combined;
}

function createInitialCategoryStats() {
  const stats = {};
  for (const cat of CATEGORY_IDS) {
    stats[cat] = { total: 0, firstTryCorrect: 0 };
  }
  return stats;
}

export function createSession({
  targetCount,
  classicQuestions,
  demoQuestions = [],
  tierlists = [],
  availableDemoIds = new Set(),
  rng = Math.random,
}) {
  const mix = getMixForCount(targetCount);
  const demoIdSet = availableDemoIds instanceof Set
    ? availableDemoIds
    : new Set(availableDemoIds || []);

  const eligibleDemos = demoQuestions.filter((q) => (
    q && (demoIdSet.has(q.demoId) || demoIdSet.has(q.id))
  ));

  const tierCount = Math.min(mix.tierlist, tierlists.length);
  const pickedTierlists = shuffle(tierlists, rng)
    .slice(0, tierCount)
    .map((t) => ({ ...t, type: 'tierlist' }));

  const pickedDemos = sampleBalanced(eligibleDemos, mix.demo, rng)
    .map((q) => ({ ...q, type: 'demo' }));

  const neededClassic = Math.max(0, targetCount - pickedTierlists.length - pickedDemos.length);
  const pickedClassics = sampleBalanced(classicQuestions, neededClassic, rng)
    .map((q) => ({ ...q, type: 'classic' }));

  const usedDemoIds = new Set(pickedDemos.map((q) => q.id));
  const usedClassicIds = new Set(pickedClassics.map((q) => q.id));

  let questionItems = [...pickedClassics, ...pickedDemos];

  if (questionItems.length + pickedTierlists.length < targetCount) {
    const deficit = targetCount - (questionItems.length + pickedTierlists.length);
    const extraDemos = sampleBalanced(eligibleDemos, deficit, rng, usedDemoIds)
      .map((q) => ({ ...q, type: 'demo' }));
    questionItems = [...questionItems, ...extraDemos];
  }

  if (questionItems.length + pickedTierlists.length < targetCount) {
    const deficit = targetCount - (questionItems.length + pickedTierlists.length);
    const extraClassics = sampleBalanced(classicQuestions, deficit, rng, usedClassicIds)
      .map((q) => ({ ...q, type: 'classic' }));
    questionItems = [...questionItems, ...extraClassics];
  }

  const shuffledQuestions = shuffle(questionItems, rng);
  const deck = spaceTierlists(shuffledQuestions, pickedTierlists, rng);

  const queue = deck.map((item, idx) => ({
    uid: `${item.type}-${item.id ?? idx}-${idx}`,
    item,
    attempts: 0,
    everMissed: false,
    firstTry: null,
  }));

  const effectiveTarget = queue.length;
  let masteredCount = 0;
  let turnsCount = 0;
  let firstTryCorrect = 0;
  let totalScored = 0;
  const categoryStats = createInitialCategoryStats();
  const completedTierlists = [];

  return {
    getCurrent() {
      return queue.length > 0 ? queue[0] : null;
    },

    getProgress() {
      return {
        masteredCount,
        targetCount: effectiveTarget,
        turnsCount,
        remainingCount: queue.length,
      };
    },

    recordAnswer(isCorrect) {
      if (queue.length === 0) return null;

      const entry = queue.shift();
      const correct = Boolean(isCorrect);
      turnsCount += 1;
      entry.attempts += 1;

      const cat = entry.item?.category;
      if (cat && !categoryStats[cat]) {
        categoryStats[cat] = { total: 0, firstTryCorrect: 0 };
      }

      if (entry.firstTry === null) {
        entry.firstTry = correct;
        totalScored += 1;
        if (correct) {
          firstTryCorrect += 1;
        }
        if (cat) {
          categoryStats[cat].total += 1;
          if (correct) {
            categoryStats[cat].firstTryCorrect += 1;
          }
        }
      }

      if (correct) {
        masteredCount += 1;
        return { entry, mastered: true, requeued: false, insertIndex: -1 };
      }

      entry.everMissed = true;
      const offset = Math.min(queue.length, 2 + Math.floor(rng() * 2));
      queue.splice(offset, 0, entry);
      return { entry, mastered: false, requeued: true, insertIndex: offset };
    },

    recordTierlist(tierlistId, placements) {
      if (queue.length === 0) return null;

      const entry = queue.shift();
      turnsCount += 1;
      masteredCount += 1;
      completedTierlists.push({
        tierlist: entry.item,
        tierlistId: tierlistId ?? entry.item?.id,
        placements,
      });

      return { entry, mastered: true };
    },

    isComplete() {
      return queue.length === 0;
    },

    getSummary() {
      const accuracyPct = totalScored > 0
        ? Math.round((firstTryCorrect / totalScored) * 100)
        : 100;

      const statsSnapshot = {};
      for (const [cat, data] of Object.entries(categoryStats)) {
        statsSnapshot[cat] = { ...data };
      }

      return {
        targetCount: effectiveTarget,
        masteredCount,
        turnsCount,
        firstTryCorrect,
        totalScored,
        accuracyPct,
        categoryStats: statsSnapshot,
        completedTierlists: [...completedTierlists],
      };
    },
  };
}
