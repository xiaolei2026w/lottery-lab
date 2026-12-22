/* ===========================================================
 *  LotteryWheel —— 组合覆盖设计（缩水 / Wheeling System）
 *
 *  这是本站唯一有严肃数学基础的选号优化：
 *
 *  问题：我从 v 个号码里选，全包要 C(v,k) 注（很贵）。
 *        能否用最少的注数，保证「只要开奖号码里有 t 个
 *        落在我选的 v 个里，我就至少有一注命中这 t 个」？
 *
 *  这就是组合数学里的 covering design C(v, k, t) 问题。
 *  用贪心集合覆盖算法近似求解（精确最优解是 NP-hard）。
 *
 *  重要：它不提高中奖概率，只是在你已决定花多少钱的前提下，
 *        把「保底能中什么」做到最优。
 * =========================================================== */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.LotteryWheel = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  function getE() {
    return root.LotteryEngine || (typeof require === 'function' ? require('./engine.js') : null);
  }

  /* ---------- 组合数 ---------- */
  function comb(n, k) {
    if (k < 0 || k > n) return 0;
    if (k === 0 || k === n) return 1;
    k = Math.min(k, n - k);
    let r = 1;
    for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
    return Math.round(r);
  }

  /** 生成组合（按索引，返回索引数组） */
  function combIdx(n, k) {
    const out = [];
    if (k > n) return out;
    const idx = [];
    for (let i = 0; i < k; i++) idx.push(i);
    while (true) {
      out.push(idx.slice());
      let p = k - 1;
      while (p >= 0 && idx[p] === n - k + p) p--;
      if (p < 0) break;
      idx[p]++;
      for (let j = p + 1; j < k; j++) idx[j] = idx[j - 1] + 1;
    }
    return out;
  }

  /* ---------- 保证等级 → 奖级 ---------- */
  // 说明：这里只保证「主号命中数」，副号（蓝球/后区）另算。
  const GUARANTEE = {
    SSQ: {
      5: { prize: '四等奖', note: '红球中 5 个：蓝球不中为四等奖，蓝球中为三等奖' },
      4: { prize: '五等奖', note: '红球中 4 个：蓝球不中为五等奖，蓝球中为四等奖' },
      3: { prize: '无固定奖级', note: '红球中 3 个：仅蓝球同时命中才是五等奖' },
    },
    DLT: {
      5: { prize: '三等奖', note: '前区全中：后区不中为三等奖' },
      4: { prize: '七等奖', note: '前区中 4 个：后区不中为七等奖，后区中 1 个为五等奖' },
      3: { prize: '九等奖', note: '前区中 3 个：后区不中为九等奖' },
    },
  };

  /**
   * 贪心求解覆盖设计
   *
   * @param {number} v 号码池大小
   * @param {number} k 每注号码个数
   * @param {number} t 保证命中的个数
   * @param {number} maxBlocks 最多生成多少注（防止爆炸）
   * @returns {{blocks:number[][], covered:number, total:number, rate:number, exhausted:boolean}}
   */
  function cover(v, k, t, maxBlocks) {
    if (t > k || k > v) throw new Error('参数不合法：需要 t ≤ k ≤ v');
    const limit = maxBlocks || 400;

    // 所有目标：C(v, t) 个 t 元子集
    const targets = combIdx(v, t);
    const total = targets.length;

    // 目标 → id
    const tmap = new Map();
    targets.forEach((c, i) => tmap.set(c.join(','), i));

    // 候选注：C(v, k) 个 k 元子集；预计算每注覆盖的目标 id 列表
    const cands = combIdx(v, k);
    const coveredBy = cands.map((blk) => {
      const subs = combIdx(k, t);
      const ids = [];
      for (const sub of subs) {
        const key = sub.map((i) => blk[i]).join(',');
        const id = tmap.get(key);
        if (id !== undefined) ids.push(id);
      }
      return ids;
    });

    const hit = new Uint8Array(total);
    let remaining = total;
    const blocks = [];

    while (remaining > 0 && blocks.length < limit) {
      let best = -1;
      let bestGain = -1;
      for (let c = 0; c < cands.length; c++) {
        if (blocks.some((b) => b.cand === c)) continue;
        const ids = coveredBy[c];
        let gain = 0;
        for (let i = 0; i < ids.length; i++) if (!hit[ids[i]]) gain++;
        if (gain > bestGain) { bestGain = gain; best = c; }
        if (gain === ids.length && gain === 0) continue;
      }
      if (best < 0 || bestGain <= 0) break;

      blocks.push({ cand: best, gain: bestGain });
      for (const id of coveredBy[best]) {
        if (!hit[id]) { hit[id] = 1; remaining--; }
      }
    }

    const covered = total - remaining;
    return {
      blocks: blocks.map((b) => cands[b.cand].map((i) => i + 1)), // 转为 1-based 号码
      covered,
      total,
      rate: total > 0 ? covered / total : 0,
      exhausted: remaining === 0,
      fullCount: cands.length,
      candidateCount: cands.length,
    };
  }

  /**
   * 把「号码池索引」映射成实际号码，并补上副号
   *
   * @param {object} opt
   * @param {'SSQ'|'DLT'} opt.key
   * @param {number[]} opt.pool 用户选的主号池（升序，长度 v）
   * @param {number} opt.t 保证等级
   * @param {number[]} opt.special 副号（蓝球 / 后区），会附加到每一注
   * @param {number} opt.maxBlocks 上限
   */
  function build(opt) {
    const E = getE();
    const conf = E.CONF[opt.key];
    const pool = opt.pool.slice().sort((a, b) => a - b);
    const v = pool.length;
    const k = conf.mainCount;
    const t = opt.t;

    if (v < k) throw new Error(`号码池至少需要 ${k} 个号码`);
    if (t > k) throw new Error(`保证等级不能超过 ${k}`);

    const res = cover(v, k, t, opt.maxBlocks);
    const special = (opt.special || []).slice().sort((a, b) => a - b);

    const tickets = res.blocks.map((idxArr) => ({
      main: idxArr.map((i) => pool[i - 1]).sort((a, b) => a - b),
      special: special.slice(),
      score: 0,
    }));

    const g = (GUARANTEE[opt.key] || {})[t] || { prize: '-', note: '' };

    return {
      key: opt.key,
      pool,
      v,
      k,
      t,
      special,
      tickets,
      covered: res.covered,
      totalTargets: res.total,
      coverRate: res.rate,
      exhausted: res.exhausted,
      fullCount: res.fullCount,
      fullCost: res.fullCount * conf.fee,
      cost: tickets.length * conf.fee,
      saveRatio: res.fullCount > 0 ? 1 - tickets.length / res.fullCount : 0,
      guaranteePrize: g.prize,
      guaranteeNote: g.note,
      // 校验：随机抽一个 t 子集，确认被覆盖（用于自检）
      verified: verify(tickets, t, pool),
    };
  }

  /** 自检：号码池内每个 t 元子集是否都至少被一注包含 */
  function verify(tickets, t, pool) {
    const targetSets = combIdx(pool.length, t).map((c) => c.map((i) => pool[i]).join(','));
    const coveredSet = new Set();
    for (const tk of tickets) {
      const subs = combIdx(tk.main.length, t);
      for (const sub of subs) coveredSet.add(sub.map((i) => tk.main[i]).join(','));
    }
    let ok = 0;
    for (const s of targetSets) if (coveredSet.has(s)) ok++;
    return { checked: targetSets.length, covered: ok, all: ok === targetSets.length };
  }

  return { comb, combIdx, cover, build, verify, GUARANTEE };
});
