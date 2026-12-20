/* =============================================================
 * systems/records.js — persistent per-level speedrun records,
 * Data Core collection counts, and S/A/B/C rank calculation.
 * ============================================================= */
const Records = (() => {
  const KEY = 'steel-runner.records.v1';
  const RANK_SCORE = { S: 4, A: 3, B: 2, C: 1 };

  function loadAll() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {}
    return {};
  }

  function saveAll(map) {
    try {
      localStorage.setItem(KEY, JSON.stringify(map));
    } catch (e) {}
  }

  function computeRank({ time = 999, deaths = 0, cores = 0, maxCores = 0, parTime = 45 } = {}) {
    const par = Math.max(10, parTime || 45);
    if (deaths === 0 && (maxCores === 0 || cores >= maxCores) && time <= par * 1.15) return 'S';
    if (deaths <= 1 && (maxCores === 0 || cores >= Math.max(1, maxCores - 1)) && time <= par * 1.55) return 'A';
    if (deaths <= 3) return 'B';
    return 'C';
  }

  function formatTime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const mins = Math.floor(s / 60);
    const rem = s - mins * 60;
    const mStr = String(mins).padStart(2, '0');
    const sStr = rem.toFixed(1).padStart(4, '0');
    return mStr + ':' + sStr;
  }

  function save(levelNum, run) {
    const k = String(levelNum);
    const map = loadAll();
    const prev = map[k] || null;
    const rank = computeRank(run);
    const cleanTime = Math.round(Math.max(0, run.time || 0) * 10) / 10;
    const cores = Math.max(0, run.cores || 0);
    const maxCores = Math.max(0, run.maxCores || 0);
    const hitless = Boolean(run.hitless);

    const merged = {
      rank: prev && (RANK_SCORE[prev.rank] || 0) > (RANK_SCORE[rank] || 0) ? prev.rank : rank,
      bestTime: prev && typeof prev.bestTime === 'number' ? Math.min(prev.bestTime, cleanTime) : cleanTime,
      bestCores: prev && typeof prev.bestCores === 'number' ? Math.max(prev.bestCores, cores) : cores,
      maxCores: Math.max(prev ? (prev.maxCores || 0) : 0, maxCores),
      hitless: Boolean((prev && prev.hitless) || hitless),
    };
    map[k] = merged;
    saveAll(map);
    return { rank, record: merged };
  }

  function get(levelNum) {
    return loadAll()[String(levelNum)] || null;
  }

  function reset() {
    saveAll({});
  }

  return { computeRank, formatTime, save, get, all: loadAll, reset };
})();
window.Records = Records;
