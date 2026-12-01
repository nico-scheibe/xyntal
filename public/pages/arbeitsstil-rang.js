// /arbeitsstil – Rangfolge je Block: Jede der vier Aussagen bekommt einen Rang von 1 (passt am
// meisten) bis 4 (passt am wenigsten), jede Zahl genau einmal. ranks[i] ist der Rang der Aussage i
// in der Reihenfolge, in der GET /profile/assessment sie liefert; -1 heißt: noch kein Rang.
// Dieselbe Logik wie in der App (qml/screens/profile/AssessmentFlow.qml, setRank).
// Reine Logik ohne DOM, vor arbeitsstil.js eingebunden. Test: node tests/arbeitsstil-rang.cjs
(() => {
  const SIZE = 4;
  const isRank = (n) => Number.isInteger(n) && n >= 1 && n <= SIZE;
  const emptyRanks = () => Array(SIZE).fill(-1);

  // Gibt Aussage `statement` den Rang `rank` und liefert die neue Rangliste. Derselbe Rang noch
  // einmal nimmt ihn wieder weg. Hat ihn schon eine andere Aussage, tauschen die beiden: Sie
  // bekommt den bisherigen Rang dieser Aussage (oder keinen).
  function setRank(ranks, statement, rank) {
    const next = ranks.slice();
    if (!Number.isInteger(statement) || statement < 0 || statement >= SIZE || !isRank(rank)) return next;
    if (next[statement] === rank) next[statement] = -1;
    else {
      const holder = next.indexOf(rank);
      if (holder >= 0) next[holder] = next[statement];
      next[statement] = rank;
    }
    return next;
  }

  // Ränge, die in diesem Block noch keine Aussage hat
  const missingRanks = (ranks) => [1, 2, 3, 4].filter((r) => !ranks.includes(r));
  const isComplete = (ranks) => Array.isArray(ranks) && ranks.length === SIZE && ranks.every(isRank) && new Set(ranks).size === SIZE;
  const hasAny = (ranks) => ranks.some((r) => r >= 1);

  // Ein Zwischenstand ist nur brauchbar, wenn jeder Block eine Liste aus vier Einträgen ist:
  // -1 oder ein Rang von 1 bis 4, kein Rang doppelt. Alte Entwürfe ({ most, least }) fallen durch.
  const isDraftBlock = (ranks) => {
    if (!Array.isArray(ranks) || ranks.length !== SIZE || !ranks.every((r) => r === -1 || isRank(r))) return false;
    const set = ranks.filter(isRank);
    return new Set(set).size === set.length;
  };
  const isDraft = (answers, count) => Array.isArray(answers) && answers.length === count && answers.every(isDraftBlock);

  // Body für POST /profile/assessment
  const toBody = (answers) => ({ answers: answers.map((ranks) => ({ ranks: ranks.slice() })) });

  window.XyntalArbeitsstil = { emptyRanks, setRank, missingRanks, isComplete, hasAny, isDraft, toBody };
})();
