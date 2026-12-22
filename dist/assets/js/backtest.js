/* ===========================================================
 *  LotteryBacktest —— 前向回测引擎
 *
 *  关键原则（务必理解）：
 *  每一期只用「该期之前」的数据选号，绝不使用未来信息。
 *  这样回测结果才诚实地反映策略的真实表现。
 *
 *  同时提供「随机基准」作为对照组：
 *  如果某个策略无法显著跑赢纯随机，那它就只是心理安慰。
 * =========================================================== */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.LotteryBacktest = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  function getE() {
    return root.LotteryEngine || (typeof require === 'function' ? require('./engine.js') : null);
  }
  function getT() {
    return root.LotteryTrack || (typeof require === 'function' ? require('./track.js') : null);
  }

  /* ---------- 组合工具 ---------- */
  function combinations(pool, k) {
    const out = [];
    const n = pool.length;
    if (k > n) return out;
    const idx = [];
    for (let i = 0; i < k; i++) idx.push(i);
    while (true) {
      out.push(idx.map((i) => pool[i]));
      let p = k - 1;
      while (p >= 0 && idx[p] === n - k + p) p--;
      if (p < 0) break;
      idx[p]++;
      for (let j = p + 1; j < k; j++) idx[j] = idx[j - 1] + 1;
    }
    return out;
  }

  /** 从组合里按顺序取 k 个，返回所有组合的数组（用于随机基准） */
  function randomPicks(conf, count, rng, specialCount) {
    const out = [];
    const seen = new Set();
    let guard = 0;
    while (out.length < count && guard < count * 80) {
      const main = [];
      while (main.length < conf.mainCount) {
        const n = 1 + Math.floor(rng() * conf.mainMax);
        if (!main.includes(n)) main.push(n);
      }
      main.sort((a, b) => a - b);
      const special = [];
      const sc = specialCount === undefined ? conf.specialCount : specialCount;
      while (special.length < sc) {
        const n = 1 + Math.floor(rng() * conf.specialMax);
        if (!special.includes(n)) special.push(n);
      }
      special.sort((a, b) => a - b);
      const key = main.join(',') + '|' + special.join(',');
      if (!seen.has(key)) { seen.add(key); out.push({ main, special, score: 0 }); }
      guard++;
    }
    return out;
  }

  /**
   * 核心：前向回测
   *
   * @param {object} opt
   * @param {'SSQ'|'DLT'} opt.key
   * @param {Array} opt.draws 全部开奖，按时间倒序（[0] 最新）
   * @param {number} opt.rounds 回测期数（从最新往前推 N 期作为测试集）
   * @param {number} opt.window 选号时的统计窗口
   * @param {number} opt.tickets 每期买几注
   * @param {string[]} opt.strategies 策略列表，可含 'random'
   * @param {number} opt.seed 随机种子
   */
  function run(opt) {
    const E = getE();
    const T = getT();
    if (!E || !T) throw new Error('缺少 engine.js 或 track.js');

    const conf = E.CONF[opt.key];
    const draws = opt.draws; // 倒序
    const rounds = Math.min(opt.rounds, Math.max(0, draws.length - opt.window - 1));
    if (rounds <= 0) {
      return { error: '期数不足：需要「窗口期数 + 回测期数 + 1」≤ 总期数' };
    }

    const strategies = opt.strategies && opt.strategies.length ? opt.strategies : ['balance'];
    const result = {};

    strategies.forEach((sKey) => {
      result[sKey] = {
        key: sKey,
        name: sKey === 'random' ? '随机基准' : E.STRATEGIES[sKey].name,
        rounds: 0,
        tickets: 0,
        cost: 0,
        prize: 0,
        wonTickets: 0,
        byPrize: {},
        bestPrize: null,
        series: [], // 每期盈亏，用于画曲线
        samples: [],
      };
    });

    let seed = (opt.seed >>> 0) || 20261206;

    for (let r = 0; r < rounds; r++) {
      // 测试期：draws[r]（最新往前第 r 期）
      const testDraw = draws[r];
      // 训练数据：只取 testDraw 之后（时间更早）的期，即 draws[r+1 ...]
      const history = draws.slice(r + 1);
      if (history.length < opt.window) break;

      // 用历史数据统计（严格不含测试期本身）
      const stats = E.analyze(conf, history, opt.window);

      strategies.forEach((sKey) => {
        seed = (seed * 1103515245 + 12345) >>> 0;
        let picks;
        if (sKey === 'random') {
          picks = randomPicks(conf, opt.tickets, E.makeRng(seed));
        } else {
          picks = E.generateMany(stats, sKey, opt.tickets, seed);
        }

        const agg = result[sKey];
        agg.rounds++;

        let roundPrize = 0;
        let roundWon = 0;

        picks.forEach((p) => {
          const j = T.judge(opt.key, p, testDraw);
          agg.tickets++;
          agg.cost += conf.fee;
          if (j && j.won) {
            agg.wonTickets++;
            agg.prize += j.amount;
            roundPrize += j.amount;
            roundWon++;
            agg.byPrize[j.prize] = (agg.byPrize[j.prize] || 0) + 1;
            // 记录最高奖级
            const rank = T.PRIZE_TABLE[opt.key].findIndex((x) => x.name === j.prize);
            if (agg.bestPrize === null || rank < agg.bestPrize) agg.bestPrize = rank;
          }
        });

        const roundCost = picks.length * conf.fee;
        agg.series.push({
          issue: testDraw.issue,
          date: testDraw.date,
          cost: roundCost,
          prize: roundPrize,
          profit: roundPrize - roundCost,
          won: roundWon,
        });

        if (agg.samples.length < 5) {
          agg.samples.push({
            issue: testDraw.issue,
            picks: picks.slice(0, 3),
            roundPrize,
            roundWon,
          });
        }
      });
    }

    // 汇总
    Object.keys(result).forEach((k) => {
      const a = result[k];
      a.netProfit = a.prize - a.cost;
      a.roi = a.cost > 0 ? a.prize / a.cost : 0;
      a.returnRate = a.cost > 0 ? a.netProfit / a.cost : 0;
      a.hitRate = a.tickets > 0 ? a.wonTickets / a.tickets : 0;
      a.avgPrizePerTicket = a.tickets > 0 ? a.prize / a.tickets : 0;
      // 累计盈亏曲线
      let cum = 0;
      a.cumulative = a.series.map((s) => {
        cum += s.profit;
        return { issue: s.issue, date: s.date, value: cum };
      });
      // 理论期望：返奖率约 51%，即长期净回报约 -49%
      a.theoreticalNet = -a.cost * 0.49;
      a.bestPrizeName = a.bestPrize !== null ? T.PRIZE_TABLE[opt.key][a.bestPrize].name : '无';
    });

    return {
      key: opt.key,
      rounds,
      window: opt.window,
      tickets: opt.tickets,
      result,
      order: strategies,
    };
  }

  /* ---------- 单期对奖（供 track 使用，复用 track.js） ---------- */
  function judge(key, pick, draw) {
    const T = getT();
    return T.judge(key, pick, draw);
  }

  return { run, judge, combinations, randomPicks };
});
