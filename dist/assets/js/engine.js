/* ===========================================================
 *  LotteryEngine —— 走势统计与选号评分引擎
 *  纯前端实现，无依赖，浏览器 / Node 均可运行
 * =========================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.LotteryEngine = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  /* ---------- 玩法配置 ---------- */
  const CONF = {
    SSQ: {
      key: 'SSQ',
      name: '双色球',
      mainName: '红球',
      specialName: '蓝球',
      mainMax: 33, mainCount: 6,
      specialMax: 16, specialCount: 1,
      zones: [[1, 11], [12, 22], [23, 33]],
      bigLine: 17, // 1-16 小，17-33 大
      fee: 2,
    },
    DLT: {
      key: 'DLT',
      name: '大乐透',
      mainName: '前区',
      specialName: '后区',
      mainMax: 35, mainCount: 5,
      specialMax: 12, specialCount: 2,
      zones: [[1, 12], [13, 24], [25, 35]],
      bigLine: 18,
      fee: 2,
    },
  };

  const STRATEGIES = {
    balance: { name: '均衡型', desc: '冷热兼顾，兼顾遗漏与区间分布，最贴近历史整体形态' },
    hot:     { name: '热号型', desc: '侧重近期高频号码，追随当前走势惯性' },
    cold:    { name: '冷号型', desc: '侧重长期未出的号码，押注回补' },
    omission:{ name: '遗漏型', desc: '以当前遗漏期数为主权重，越久未出权重越高' },
  };

  /* ---------- 工具 ---------- */
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const mean = (a) => (a.length ? sum(a) / a.length : 0);
  const std = (a) => {
    if (a.length < 2) return 0;
    const m = mean(a);
    return Math.sqrt(sum(a.map((v) => (v - m) ** 2)) / (a.length - 1));
  };

  // 可复现随机数（Mulberry32）
  function makeRng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- 基础统计 ---------- */
  function mainOf(conf, d) { return conf.key === 'SSQ' ? d.red : d.front; }
  function specialOf(conf, d) { return conf.key === 'SSQ' ? [d.blue] : d.back; }

  /**
   * 计算单个号池的统计
   * @param {number} max 号码上限
   * @param {Array<Array<number>>} history 按期倒序（[0] 为最新期）的号码数组
   */
  function poolStats(max, history, dates) {
    const counts = new Array(max + 1).fill(0);
    const lastIdx = new Array(max + 1).fill(-1);
    history.forEach((arr, i) => {
      arr.forEach((n) => {
        counts[n]++;
        if (lastIdx[n] === -1) lastIdx[n] = i; // 倒序遍历，首次命中即最近出现
      });
    });
    const total = history.length;
    const avg = total ? mean(counts.slice(1)) : 0;
    const list = [];
    for (let n = 1; n <= max; n++) {
      const c = counts[n];
      const omission = lastIdx[n] === -1 ? total : lastIdx[n];
      let level = 'warm';
      if (c >= avg * 1.25) level = 'hot';
      else if (c <= avg * 0.75) level = 'cold';
      list.push({
        num: n,
        count: c,
        pct: total ? c / total : 0,
        omission,
        lastDate: lastIdx[n] === -1 || !dates ? null : dates[lastIdx[n]] || null,
        level,
      });
    }
    return {
      list,
      maxCount: Math.max(1, ...counts.slice(1)),
      maxOmission: Math.max(1, ...list.map((x) => x.omission)),
      avgCount: avg,
    };
  }

  /** 综合走势分析 */
  function analyze(conf, draws, windowSize) {
    const win = Math.min(windowSize || draws.length, draws.length);
    const recent = draws.slice(0, win); // 最新在前
    const mainHist = recent.map((d) => mainOf(conf, d));
    const specHist = recent.map((d) => specialOf(conf, d));
    const dateHist = recent.map((d) => d.date);

    const main = poolStats(conf.mainMax, mainHist, dateHist);
    const special = poolStats(conf.specialMax, specHist, dateHist);

    // 和值序列（按期，最新在前）
    const sumSeries = recent.map((d, i) => ({
      issue: d.issue,
      date: d.date,
      value: sum(mainOf(conf, d)),
    }));
    const sumValues = sumSeries.map((x) => x.value);

    // 奇偶 / 大小 / 区间 分布
    const oddEven = { odd: 0, even: 0 };
    const bigSmall = { big: 0, small: 0 };
    const zones = conf.zones.map(() => 0);
    let consecutiveDraws = 0;

    mainHist.forEach((arr) => {
      arr.forEach((n) => {
        n % 2 === 1 ? oddEven.odd++ : oddEven.even++;
        n >= conf.bigLine ? bigSmall.big++ : bigSmall.small++;
        conf.zones.forEach(([a, b], zi) => { if (n >= a && n <= b) zones[zi]++; });
      });
      const s = arr.slice().sort((x, y) => x - y);
      for (let i = 1; i < s.length; i++) {
        if (s[i] - s[i - 1] === 1) { consecutiveDraws++; break; }
      }
    });

    // 每期和值的奇偶比分布（例如 4:2 出现多少次）
    const ratioMap = {};
    mainHist.forEach((arr) => {
      const odd = arr.filter((n) => n % 2 === 1).length;
      const key = `${odd}:${arr.length - odd}`;
      ratioMap[key] = (ratioMap[key] || 0) + 1;
    });

    /* ---------- 扩充维度 ---------- */
    const extra = computeExtraDims(conf, recent);

    return {
      conf,
      window: win,
      total: draws.length,
      main,
      special,
      sumSeries,
      sumStats: {
        avg: +mean(sumValues).toFixed(1),
        std: +std(sumValues).toFixed(1),
        max: Math.max(...sumValues),
        min: Math.min(...sumValues),
        theoretical: (conf.mainMax + 1) / 2 * conf.mainCount,
      },
      oddEven,
      bigSmall,
      zones,
      consecutiveDraws,
      ratioMap,
      extra,
      latest: draws[0],
    };
  }

  /**
   * 扩充统计维度：AC 值、跨度、重号率、尾数分布、连号长度分布、区间比
   * @param {object} conf
   * @param {Array} recent 按时间倒序的开奖记录
   */
  function computeExtraDims(conf, recent) {
    const mainHist = recent.map((d) => mainOf(conf, d).slice().sort((a, b) => a - b));
    const n = mainHist.length;

    /* 1) 跨度 = 最大号 - 最小号 */
    const spans = mainHist.map((a) => a[a.length - 1] - a[0]);

    /* 2) AC 值（Arithmetic Complexity）
     * 统计所有两两差值的「不同个数」减去 (k-1)。
     * 衡量号码离散程度，值越大越分散。理论最大 = k(k-1)/2 - (k-1)
     */
    const acValues = mainHist.map((a) => {
      const diffs = new Set();
      for (let i = 0; i < a.length; i++)
        for (let j = i + 1; j < a.length; j++) diffs.add(a[j] - a[i]);
      return diffs.size - (a.length - 1);
    });

    /* 3) 重号率 = 与上期重复的号码个数 */
    const repeats = [];
    for (let i = 0; i < mainHist.length - 1; i++) {
      const prev = new Set(mainHist[i + 1]);
      repeats.push(mainHist[i].filter((x) => prev.has(x)).length);
    }

    /* 4) 尾数分布（0-9） */
    const tails = new Array(10).fill(0);
    mainHist.forEach((a) => a.forEach((x) => { tails[x % 10]++; }));

    /* 5) 连号长度分布：统计每期最长连号长度 */
    const consecLenMap = {};
    mainHist.forEach((a) => {
      let best = 1, cur = 1;
      for (let i = 1; i < a.length; i++) {
        if (a[i] - a[i - 1] === 1) { cur++; best = Math.max(best, cur); }
        else cur = 1;
      }
      consecLenMap[best] = (consecLenMap[best] || 0) + 1;
    });

    /* 6) 区间比分布（如 2:2:2 出现多少次） */
    const zoneRatioMap = {};
    mainHist.forEach((a) => {
      const z = conf.zones.map(([lo, hi]) => a.filter((x) => x >= lo && x <= hi).length);
      const key = z.join(':');
      zoneRatioMap[key] = (zoneRatioMap[key] || 0) + 1;
    });

    /* 7) 大小比分布 */
    const bigSmallMap = {};
    mainHist.forEach((a) => {
      const big = a.filter((x) => x >= conf.bigLine).length;
      const key = `${big}:${a.length - big}`;
      bigSmallMap[key] = (bigSmallMap[key] || 0) + 1;
    });

    const stat = (arr) => ({
      avg: +mean(arr).toFixed(2),
      max: arr.length ? Math.max(...arr) : 0,
      min: arr.length ? Math.min(...arr) : 0,
      std: +std(arr).toFixed(2),
    });

    return {
      span: { ...stat(spans), series: spans },
      ac: {
        ...stat(acValues),
        maxPossible: (conf.mainCount * (conf.mainCount - 1)) / 2 - (conf.mainCount - 1),
        series: acValues,
      },
      repeat: {
        ...stat(repeats),
        zeroRate: repeats.length ? repeats.filter((x) => x === 0).length / repeats.length : 0,
        atLeastOneRate: repeats.length ? repeats.filter((x) => x > 0).length / repeats.length : 0,
      },
      tails,
      maxTail: Math.max(...tails),
      consecLenMap,
      zoneRatioMap,
      bigSmallMap,
      window: n,
    };
  }

  /* ---------- 选号评分 ---------- */
  const WEIGHTS = {
    balance:  { freq: 0.40, omit: 0.35, flat: 0.25 },
    hot:      { freq: 0.75, omit: 0.15, flat: 0.10 },
    cold:     { freq: -0.60, omit: 0.30, flat: 0.10 }, // 负权重 = 反向使用频次
    omission: { freq: 0.20, omit: 0.70, flat: 0.10 },
  };

  function buildWeights(pool, strategy, rng) {
    const w = WEIGHTS[strategy] || WEIGHTS.balance;
    const out = [];
    for (let n = 1; n <= pool.list.length; n++) {
      const item = pool.list[n - 1];
      const freqNorm = item.count / pool.maxCount;                 // 0~1
      const omitNorm = item.omission / pool.maxOmission;           // 0~1
      let score = w.freq * freqNorm + w.omit * omitNorm + w.flat * 0.5;
      if (w.freq < 0) score = w.freq * freqNorm + w.omit * omitNorm + w.flat * 0.5 + 0.6;
      // 扰动，避免每批结果完全一致
      score *= 0.8 + 0.4 * rng();
      out.push({ num: n, score: Math.max(0.001, score) });
    }
    return out;
  }

  /** 加权不放回抽样 */
  function weightedSample(items, k, rng) {
    const pool = items.slice();
    const picked = [];
    for (let i = 0; i < k && pool.length; i++) {
      let total = 0;
      for (const it of pool) total += it.score;
      let r = rng() * total;
      let idx = 0;
      for (let j = 0; j < pool.length; j++) {
        r -= pool[j].score;
        if (r <= 0) { idx = j; break; }
        idx = j;
      }
      picked.push(pool[idx].num);
      pool.splice(idx, 1);
    }
    return picked.sort((a, b) => a - b);
  }

  /** 形态校验：和值、奇偶比是否落在历史常见区间 */
  function acceptMain(nums, st) {
    const s = sum(nums);
    const lo = st.sumStats.avg - st.sumStats.std * 1.3;
    const hi = st.sumStats.avg + st.sumStats.std * 1.3;
    if (s < lo || s > hi) return false;
    const odd = nums.filter((n) => n % 2 === 1).length;
    const even = nums.length - odd;
    if (Math.abs(odd - even) > 2) return false;
    // 不能全部集中在同一区间
    const z = st.conf.zones.map(([a, b]) => nums.filter((n) => n >= a && n <= b).length);
    if (z.filter((x) => x > 0).length < 2) return false;
    return true;
  }

  /**
   * 生成一注号码
   * @returns {{main:number[], special:number[], score:number}}
   */
  function generateOne(stats, strategy, seed) {
    const rng = makeRng(seed);
    const mainW = buildWeights(stats.main, strategy, rng);
    const specW = buildWeights(stats.special, strategy, rng);
    const conf = stats.conf;

    let main = null;
    for (let attempt = 0; attempt < 300; attempt++) {
      const cand = weightedSample(mainW, conf.mainCount, rng);
      if (acceptMain(cand, stats)) { main = cand; break; }
      if (attempt === 299) main = cand; // 兜底
    }
    const special = weightedSample(specW, conf.specialCount, rng);

    // 综合置信度：所选号码的平均得分归一化（0~100，仅用于排序参考）
    const scoreOf = (num, w) => (w.find((x) => x.num === num) || { score: 0 }).score;
    const maxW = Math.max(...mainW.map((x) => x.score), 0.001);
    const mainScore = mean(main.map((n) => scoreOf(n, mainW))) / maxW;
    const conf100 = Math.round(Math.min(99, 45 + mainScore * 55));

    return { main, special, score: conf100 };
  }

  /** 生成多注（去重） */
  function generateMany(stats, strategy, count, seed) {
    const out = [];
    const seen = new Set();
    let s = (seed >>> 0) || Date.now();
    let guard = 0;
    while (out.length < count && guard < count * 60) {
      const one = generateOne(stats, strategy, s);
      const key = one.main.join(',') + '|' + one.special.join(',');
      if (!seen.has(key)) { seen.add(key); out.push(one); }
      s = (s * 1103515245 + 12345) >>> 0;
      guard++;
    }
    return out;
  }

  /* ===========================================================
   *  热门号码规避评分（Popularity / 冷门度）
   *
   *  这是唯一能真正提高「期望回报」的思路，机制是：
   *  很多人选生日号、幸运号，导致某些号码被大量重复投注。
   *  一旦开出这些号码，中奖人数暴增，奖金被摊薄。
   *  所以你选冷门号码 → 中奖概率不变，但中奖时分到的钱更多。
   *
   *  注意：这提高的是「中奖时的期望奖金」，不是「中奖概率」。
   * =========================================================== */

  // 大众偏爱的号码权重（基于公开的选号习惯研究，属于启发式估计）
  const POP_WEIGHT = (() => {
    const w = new Array(36).fill(0);
    // 1-12：月份，被偏爱最严重
    for (let i = 1; i <= 12; i++) w[i] += 3.0;
    // 13-31：日期，次之
    for (let i = 13; i <= 31; i++) w[i] += 1.8;
    // 32-35：超出日期范围，几乎没人选
    for (let i = 32; i <= 35; i++) w[i] += 0.15;
    // 幸运数字 / 文化偏好
    [6, 8, 9, 18, 28].forEach((n) => { if (n <= 35) w[n] += 1.4; });
    [7, 16, 22].forEach((n) => { if (n <= 35) w[n] += 0.8; });
    // 不吉利数字，选的人少
    [4, 13, 14, 24].forEach((n) => { if (n <= 35) w[n] -= 0.9; });
    // 号码越大越冷门（整体趋势）
    for (let i = 1; i <= 35; i++) w[i] += (i / 35) * 0.5;
    return w.map((x) => Math.max(0.05, x));
  })();

  /**
   * 计算一注号码的「热门度」（0~100，越高 = 越多人可能选 = 越容易被摊薄）
   * @param {number[]} main 主号
   * @param {number[]} special 副号
   * @param {object} conf 玩法配置
   */
  function popularity(main, special, conf) {
    if (!main || !main.length) return { hot: 0, cold: 100, factors: [] };
    const factors = [];
    let score = 0;

    // 1) 号码本身的偏好权重（归一化到 0~1）
    const maxW = 4.0;
    const wSum = main.reduce((a, n) => a + (POP_WEIGHT[n] || 0.1), 0);
    const avgW = wSum / main.length / maxW; // 0~1
    score += avgW * 45;
    if (avgW > 0.55) factors.push('大量生日号区间号码');

    // 2) 全部落在 1-31（生日号组合）—— 最典型的撞车场景
    if (main.every((n) => n <= 31)) {
      score += 16;
      factors.push('全部在 1-31 生日号范围');
    }
    // 3) 全部落在 1-12
    if (main.every((n) => n <= 12)) {
      score += 12;
      factors.push('全部在 1-12 月份范围');
    }

    // 4) 连号（相邻差 1）
    const s = main.slice().sort((a, b) => a - b);
    let consec = 0;
    for (let i = 1; i < s.length; i++) if (s[i] - s[i - 1] === 1) consec++;
    if (consec >= 2) { score += 10; factors.push('含多处连号'); }
    else if (consec === 1) { score += 4; factors.push('含连号'); }

    // 5) 等差数列（如 2,4,6,8 / 5,10,15）
    if (s.length >= 3) {
      const d = s[1] - s[0];
      if (d > 0 && s.every((n, i) => i === 0 || n - s[i - 1] === d)) {
        score += 12;
        factors.push('整注为等差数列');
      }
    }

    // 6) 同尾数过多
    const tails = {};
    s.forEach((n) => { const t = n % 10; tails[t] = (tails[t] || 0) + 1; });
    const maxTail = Math.max(...Object.values(tails));
    if (maxTail >= 3) { score += 10; factors.push(`${maxTail} 个号码同尾数`); }
    else if (maxTail === 2) score += 3;

    // 7) 集中在单一区间
    const zones = conf.zones.map(([a, b]) => main.filter((n) => n >= a && n <= b).length);
    if (zones.some((z) => z === main.length)) { score += 8; factors.push('全部集中在一个区间'); }

    // 8) 副号也是热门号
    if (special && special.length) {
      const spW = special.reduce((a, n) => a + (POP_WEIGHT[n] || 0.1), 0) / special.length / maxW;
      score += spW * 10;
    }

    score = Math.max(0, Math.min(100, score));
    return {
      hot: Math.round(score),
      cold: Math.round(100 - score),
      factors,
      level: score >= 65 ? 'very-hot' : score >= 45 ? 'hot' : score >= 25 ? 'normal' : 'cold',
    };
  }

  /** 给一批号码批量打分 */
  function scorePopularity(picks, conf) {
    return picks.map((p) => ({ ...p, pop: popularity(p.main, p.special, conf) }));
  }

  return {
    CONF, STRATEGIES, analyze, generateOne, generateMany,
    poolStats, mainOf, specialOf, sum, mean, std, makeRng,
    popularity, scorePopularity, POP_WEIGHT,
  };
});
