/* ===========================================================
 *  LotteryTrack —— 选号记录与回测校验
 *  纯前端，数据保存在浏览器 localStorage，不上传任何服务器
 *  浏览器 / Node 均可运行（Node 下用于测试）
 * =========================================================== */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.LotteryTrack = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';

  const STORAGE_KEY = 'lottery_track_v1';
  // 定选（真实购买）记录：用户从生成结果里挑出真正要买的注，按期存档
  const FINAL_KEY = 'lottery_final_v1';
  const MAX_RECORDS = 500;

  /* ---------- 奖级规则 ---------- */

  // 双色球：按「红球命中数 + 蓝球是否命中」定级
  const SSQ_PRIZE = [
    { name: '一等奖', amount: 5000000, test: (r, b) => r === 6 && b === 1 },
    { name: '二等奖', amount: 150000, test: (r, b) => r === 6 && b === 0 },
    { name: '三等奖', amount: 3000, test: (r, b) => r === 5 && b === 1 },
    { name: '四等奖', amount: 200, test: (r, b) => (r === 5 && b === 0) || (r === 4 && b === 1) },
    { name: '五等奖', amount: 10, test: (r, b) => (r === 4 && b === 0) || (r === 3 && b === 1) },
    { name: '六等奖', amount: 5, test: (r, b) => b === 1 && r <= 2 },
  ];

  // 大乐透：按「前区命中数 + 后区命中数」定级（2019 年起的九级制）
  const DLT_PRIZE = [
    { name: '一等奖', amount: 10000000, test: (f, b) => f === 5 && b === 2 },
    { name: '二等奖', amount: 150000, test: (f, b) => f === 5 && b === 1 },
    { name: '三等奖', amount: 10000, test: (f, b) => f === 5 && b === 0 },
    { name: '四等奖', amount: 3000, test: (f, b) => f === 4 && b === 2 },
    { name: '五等奖', amount: 300, test: (f, b) => f === 4 && b === 1 },
    { name: '六等奖', amount: 200, test: (f, b) => f === 3 && b === 2 },
    { name: '七等奖', amount: 100, test: (f, b) => f === 4 && b === 0 },
    { name: '八等奖', amount: 15, test: (f, b) => (f === 3 && b === 1) || (f === 2 && b === 2) },
    { name: '九等奖', amount: 5, test: (f, b) => (f === 3 && b === 0) || (f === 2 && b === 1) || (f === 1 && b === 2) || (f === 0 && b === 2) },
  ];

  const PRIZE_TABLE = { SSQ: SSQ_PRIZE, DLT: DLT_PRIZE };
  const FEE = { SSQ: 2, DLT: 2 };

  /* ---------- 工具 ---------- */
  const intersect = (a, b) => {
    const sb = new Set(b);
    return a.filter((n) => sb.has(n));
  };

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /* ---------- 存储 ---------- */
  function hasStorage() {
    try {
      return !!(root.localStorage && root.localStorage.setItem);
    } catch (e) {
      return false;
    }
  }

  function loadAll() {
    if (!hasStorage()) return [];
    try {
      const raw = root.localStorage.getItem(STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveAll(list) {
    if (!hasStorage()) return false;
    try {
      root.localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_RECORDS)));
      return true;
    } catch (e) {
      return false;
    }
  }

  /**
   * 保存一批选号
   * 同一玩法 + 同一目标期（afterIssue 相同）只保留最新一批，
   * 避免用户反复点「生成号码」攒出一堆未开奖记录。
   * @param {object} p
   * @param {'SSQ'|'DLT'} p.key 玩法
   * @param {string} p.afterIssue 生成时数据里的最新期号（用于确定目标期）
   * @param {string} p.strategy 策略 key
   * @param {number} p.window 统计窗口
   * @param {Array} p.picks [{main:[], special:[], score}]
   */
  function saveBatch(p) {
    let list = loadAll();
    const picks = (p.picks || []).map((x) => ({
      main: x.main.slice().sort((a, b) => a - b),
      special: x.special.slice().sort((a, b) => a - b),
      score: x.score,
    }));

    // 同玩法 + 同目标期的旧记录：保留其一并更新内容（保持原位置）
    const idx = list.findIndex((r) => r.key === p.key && r.afterIssue === p.afterIssue);
    if (idx >= 0) {
      list[idx] = {
        ...list[idx],
        createdAt: new Date().toISOString(),
        strategy: p.strategy || 'balance',
        window: p.window || 0,
        picks,
        updated: true,
      };
      saveAll(list);
      return list[idx];
    }

    const rec = {
      id: uid(),
      key: p.key,
      afterIssue: p.afterIssue,
      createdAt: new Date().toISOString(),
      strategy: p.strategy || 'balance',
      window: p.window || 0,
      picks,
    };
    list.unshift(rec);
    saveAll(list);
    return rec;
  }

  function removeBatch(id) {
    const list = loadAll().filter((r) => r.id !== id);
    saveAll(list);
    return list;
  }

  function clearAll() {
    saveAll([]);
  }

  /* ===========================================================
   *  定选（真实购买）记录
   *  用户从选号器生成结果里勾选「真正要买的」注，按期保存。
   *  同一玩法 + 同一目标期只保留最新一批（可反复修改后重存）。
   * =========================================================== */

  function loadFinal() {
    if (!hasStorage()) return [];
    try {
      const raw = root.localStorage.getItem(FINAL_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveFinalList(list) {
    if (!hasStorage()) return false;
    try {
      root.localStorage.setItem(FINAL_KEY, JSON.stringify(list.slice(0, MAX_RECORDS)));
      return true;
    } catch (e) {
      return false;
    }
  }

  /**
   * 保存/更新一期的定选号码
   * @param {object} p
   * @param {'SSQ'|'DLT'} p.key 玩法
   * @param {string} p.afterIssue 定选时数据里的最新期号（目标期 = 它的下一期）
   * @param {Array} p.picks [{main:[], special:[], score}] 用户勾选的注
   * @param {string} [p.note] 备注
   */
  function saveFinal(p) {
    const list = loadFinal();
    const picks = (p.picks || []).map((x) => ({
      main: (x.main || []).slice().sort((a, b) => a - b),
      special: (x.special || []).slice().sort((a, b) => a - b),
      score: x.score || 0,
    }));
    if (!picks.length) return null;

    const idx = list.findIndex((r) => r.key === p.key && r.afterIssue === p.afterIssue);
    if (idx >= 0) {
      list[idx] = {
        ...list[idx],
        updatedAt: new Date().toISOString(),
        picks,
        note: p.note || list[idx].note || '',
        updated: true,
      };
      saveFinalList(list);
      return list[idx];
    }

    const rec = {
      id: uid(),
      key: p.key,
      afterIssue: p.afterIssue,
      createdAt: new Date().toISOString(),
      picks,
      note: p.note || '',
    };
    list.unshift(rec);
    saveFinalList(list);
    return rec;
  }

  function removeFinal(id) {
    const list = loadFinal().filter((r) => r.id !== id);
    saveFinalList(list);
    return list;
  }

  function clearFinal() {
    saveFinalList([]);
  }

  /** 结算一条定选记录（按目标期开奖结果） */
  function settleFinal(rec, data) {
    const draws = (data && data[rec.key]) || [];
    const draw = findNextDraw(draws, rec.afterIssue);
    const fee = FEE[rec.key] || 2;

    if (!draw) {
      return {
        rec,
        pending: true,
        targetIssue: null,
        draw: null,
        cost: rec.picks.length * fee,
        rows: rec.picks.map((p) => ({ pick: p, judge: null })),
        wonCount: 0,
        totalPrize: 0,
      };
    }

    const rows = rec.picks.map((p) => ({ pick: p, judge: judge(rec.key, p, draw) }));
    const wonCount = rows.filter((r) => r.judge && r.judge.won).length;
    const totalPrize = rows.reduce((a, r) => a + (r.judge ? r.judge.amount : 0), 0);

    return {
      rec,
      pending: false,
      targetIssue: draw.issue,
      draw,
      cost: rec.picks.length * fee,
      rows,
      wonCount,
      totalPrize,
    };
  }

  /** 批量结算定选记录，按目标期倒序（最新在前） */
  function settleFinalAll(data, key) {
    let list = loadFinal();
    if (key) list = list.filter((r) => r.key === key);
    const settled = list.map((r) => settleFinal(r, data));
    // 已开奖的按目标期号倒序在前，待开奖的放最后
    settled.sort((a, b) => {
      if (a.pending !== b.pending) return a.pending ? 1 : -1;
      if (a.pending) return (b.rec.afterIssue > a.rec.afterIssue ? 1 : -1);
      return a.targetIssue < b.targetIssue ? 1 : -1;
    });
    return settled;
  }

  /** 定选记录汇总（只统计已开奖的） */
  function summarizeFinal(settledList) {
    const st = {
      batches: settledList.length,
      tickets: 0,
      pendingBatches: 0,
      pendingTickets: 0,
      settledTickets: 0,
      wonTickets: 0,
      cost: 0,
      prize: 0,
      byPrize: {},
      bestPrize: null,
      series: [],
    };
    const order = { SSQ: PRIZE_TABLE.SSQ, DLT: PRIZE_TABLE.DLT };
    for (const s of settledList) {
      st.tickets += s.rec.picks.length;
      st.cost += s.cost;
      if (s.pending) {
        st.pendingBatches++;
        st.pendingTickets += s.rec.picks.length;
        continue;
      }
      st.settledTickets += s.rec.picks.length;
      st.wonTickets += s.wonCount;
      st.prize += s.totalPrize;
      st.series.push({
        issue: s.targetIssue,
        date: s.draw.date,
        cost: s.cost,
        prize: s.totalPrize,
        profit: s.totalPrize - s.cost,
      });
      for (const r of s.rows) {
        if (r.judge && r.judge.won) {
          st.byPrize[r.judge.prize] = (st.byPrize[r.judge.prize] || 0) + 1;
          const table = order[s.rec.key] || [];
          const rank = table.findIndex((x) => x.name === r.judge.prize);
          if (rank >= 0 && (st.bestPrize === null || rank < st.bestPrize)) st.bestPrize = rank;
        }
      }
    }
    st.netProfit = st.prize - st.cost;
    st.roi = st.cost > 0 ? st.prize / st.cost : 0;
    st.hitRate = st.settledTickets > 0 ? st.wonTickets / st.settledTickets : 0;
    // 累计盈亏（按时间正序累加）
    let cum = 0;
    st.cumulative = st.series
      .slice()
      .reverse()
      .map((x) => {
        cum += x.profit;
        return { issue: x.issue, date: x.date, value: cum };
      });
    return st;
  }

  /* ---------- 校验 ---------- */
  /**
   * 在给定数据里找「afterIssue 之后的下一期」
   * draws 为按时间倒序的数组
   */
  function findNextDraw(draws, afterIssue) {
    if (!Array.isArray(draws) || !draws.length) return null;
    // 期号均为同长度数字串，可直接字符串比较
    const newer = draws.filter((d) => d.issue > afterIssue);
    if (!newer.length) return null;
    return newer[newer.length - 1]; // 其中最早的一期 = 紧接着的下一期
  }

  /** 判定一注的命中情况 */
  function judge(key, pick, draw) {
    if (!draw) return null;
    const drawMain = key === 'SSQ' ? draw.red : draw.front;
    const drawSpec = key === 'SSQ' ? [draw.blue] : draw.back;
    const mainHit = intersect(pick.main, drawMain);
    const specHit = intersect(pick.special, drawSpec);
    const m = mainHit.length;
    const s = specHit.length;

    const table = PRIZE_TABLE[key];
    let prize = null;
    for (const rule of table) {
      if (rule.test(m, s)) { prize = rule; break; }
    }
    return {
      mainHit,
      specHit,
      mainCount: m,
      specCount: s,
      prize: prize ? prize.name : '未中奖',
      amount: prize ? prize.amount : 0,
      won: !!prize,
    };
  }

  /**
   * 计算一条记录的完整回测结果
   * @param {object} rec
   * @param {object} data { SSQ:[], DLT:[] }
   */
  function settle(rec, data) {
    const draws = (data && data[rec.key]) || [];
    const draw = findNextDraw(draws, rec.afterIssue);
    const fee = FEE[rec.key] || 2;

    if (!draw) {
      return {
        rec,
        pending: true,
        targetIssue: null,
        draw: null,
        cost: rec.picks.length * fee,
        rows: rec.picks.map((p) => ({ pick: p, judge: null })),
        wonCount: 0,
        totalPrize: 0,
      };
    }

    const rows = rec.picks.map((p) => ({ pick: p, judge: judge(rec.key, p, draw) }));
    const wonCount = rows.filter((r) => r.judge && r.judge.won).length;
    const totalPrize = rows.reduce((a, r) => a + (r.judge ? r.judge.amount : 0), 0);

    return {
      rec,
      pending: false,
      targetIssue: draw.issue,
      draw,
      cost: rec.picks.length * fee,
      rows,
      wonCount,
      totalPrize,
    };
  }

  /** 汇总统计 */
  function summarize(settledList) {
    const st = {
      batches: settledList.length,
      tickets: 0,
      pendingTickets: 0,
      settledTickets: 0,
      wonTickets: 0,
      cost: 0,
      prize: 0,
      pendingBatches: 0,
      byPrize: {},
    };
    for (const s of settledList) {
      st.tickets += s.rec.picks.length;
      st.cost += s.cost;
      if (s.pending) {
        st.pendingBatches++;
        st.pendingTickets += s.rec.picks.length;
        continue;
      }
      st.settledTickets += s.rec.picks.length;
      st.wonTickets += s.wonCount;
      st.prize += s.totalPrize;
      for (const r of s.rows) {
        if (r.judge && r.judge.won) {
          st.byPrize[r.judge.prize] = (st.byPrize[r.judge.prize] || 0) + 1;
        }
      }
    }
    st.netProfit = st.prize - st.cost;
    st.roi = st.cost > 0 ? st.prize / st.cost : 0;
    st.hitRate = st.settledTickets > 0 ? st.wonTickets / st.settledTickets : 0;
    return st;
  }

  /** 导出为 CSV 文本 */
  function toCSV(settledList) {
    const head = ['玩法', '生成时间', '策略', '目标期号', '注序号', '号码', '命中', '奖级', '奖金', '状态'];
    const lines = [head.join(',')];
    const KEYNAME = { SSQ: '双色球', DLT: '大乐透' };
    for (const s of settledList) {
      s.rows.forEach((r, i) => {
        const p = r.pick;
        const nums = p.main.map(pad2).join(' ') + ' | ' + p.special.map(pad2).join(' ');
        const hit = r.judge ? `${r.judge.mainCount}+${r.judge.specCount}` : '-';
        lines.push([
          KEYNAME[s.rec.key] || s.rec.key,
          new Date(s.rec.createdAt).toLocaleString('zh-CN'),
          s.rec.strategy,
          s.targetIssue || '待开奖',
          i + 1,
          `"${nums}"`,
          hit,
          r.judge ? r.judge.prize : '-',
          r.judge ? r.judge.amount : 0,
          s.pending ? '待开奖' : '已开奖',
        ].join(','));
      });
    }
    return lines.join('\n');
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  return {
    STORAGE_KEY, FINAL_KEY, MAX_RECORDS, FEE, PRIZE_TABLE,
    loadAll, saveAll, saveBatch, removeBatch, clearAll,
    findNextDraw, judge, settle, summarize, toCSV,
    loadFinal, saveFinal, removeFinal, clearFinal,
    settleFinal, settleFinalAll, summarizeFinal,
    hasStorage, pad2,
  };
});
