/* =====================================================
 *  AI 推荐页渲染逻辑（桌面 reco.html 与手机版共用）
 *  依赖：LotteryEngine / LotteryTrack / UI / window.RECO_DATA
 * ===================================================== */
(function () {
  'use strict';

  const KEYNAME = { SSQ: '双色球', DLT: '大乐透' };

  function findDraw(data, key, afterIssue) {
    const draws = data[key] || [];
    const newer = draws.filter((d) => d.issue > afterIssue);
    return newer.length ? newer[newer.length - 1] : null;
  }

  function judgePick(key, pick, draw) {
    const dm = key === 'SSQ' ? draw.red : draw.front;
    const ds = key === 'SSQ' ? [draw.blue] : draw.back;
    const sm = new Set(dm), ss = new Set(ds);
    const m = pick.main.filter((n) => sm.has(n)).length;
    const s = pick.special.filter((n) => ss.has(n)).length;
    let hit = null;
    for (const r of window.LotteryTrack.PRIZE_TABLE[key]) {
      if (r.test(m, s)) { hit = r; break; }
    }
    return { m, s, prize: hit ? hit.name : null, amount: hit ? hit.amount : 0, won: !!hit };
  }

  function money(n) {
    const v = Math.round(n);
    return v.toLocaleString('zh-CN');
  }

  /** 结算全部推荐记录 */
  function settleAll(recoData) {
    const data = window.LOTTERY_DATA || { SSQ: [], DLT: [] };
    const records = (recoData || window.RECO_DATA || {}).records || [];
    const FEE = window.LotteryTrack.FEE;
    return records.map((r) => {
      const draw = findDraw(data, r.key, r.afterIssue);
      const cost = r.picks.length * (FEE[r.key] || 2);
      if (!draw) {
        return { rec: r, pending: true, cost, prize: 0, rows: r.picks.map((p) => ({ pick: p, j: null })) };
      }
      const rows = r.picks.map((p) => ({ pick: p, j: judgePick(r.key, p, draw) }));
      const prize = rows.reduce((a, x) => a + x.j.amount, 0);
      return { rec: r, pending: false, draw, cost, prize, rows };
    });
  }

  /** 汇总统计 */
  function summarize(settled) {
    let cost = 0, prize = 0, tickets = 0, won = 0, pending = 0;
    settled.forEach((s) => {
      tickets += s.rec.picks.length;
      if (s.pending) { pending += s.rec.picks.length; return; }
      cost += s.cost;
      prize += s.prize;
      won += s.rows.filter((r) => r.j.won).length;
    });
    return {
      periods: settled.length, tickets, pending, won, cost, prize,
      net: prize - cost, ret: cost > 0 ? (prize / cost) * 100 : null,
    };
  }

  /** 累计战绩卡片 HTML */
  function overallHtml(sum) {
    const items = [
      ['推荐期数', sum.periods, '期', ''],
      ['总注数', sum.tickets, '注', ''],
      ['已结算', sum.tickets - sum.pending, '注', ''],
      ['中奖注数', sum.won, '注', sum.won > 0 ? 'pos' : ''],
      ['累计投入', money(sum.cost), '元', ''],
      ['累计奖金', money(sum.prize), '元', sum.prize > 0 ? 'pos' : ''],
      ['净盈亏', (sum.net > 0 ? '+' : '') + money(sum.net), '元', sum.net > 0 ? 'pos' : sum.net < 0 ? 'neg' : ''],
      ['实际返奖率', sum.ret === null ? '—' : sum.ret.toFixed(1), '%', ''],
    ];
    return items
      .map(([k, v, u, cls]) => `<div class="stat"><div class="k">${k}</div><div class="v ${cls}">${v}<small>${u}</small></div></div>`)
      .join('');
  }

  /** 返奖率对比条 HTML */
  function retBarHtml(sum) {
    if (sum.ret === null) {
      return '<div style="font-size:12.5px;color:var(--text-mute)">还没有已开奖的推荐，暂无返奖率数据。</div>';
    }
    const w = Math.min(100, sum.ret);
    return `
      <div class="track">
        <div class="fill" style="width:${w}%"></div>
        <div class="theory" style="left:51%"></div>
      </div>
      <div class="lbl"><span>实际 ${sum.ret.toFixed(1)}%</span><span style="color:#6fe3c0">▲ 理论返奖率 51%</span><span>100%</span></div>
      <div style="font-size:12px;color:var(--text-mute);margin-top:8px">
        绿色竖线是理论返奖率。样本越多，实际值会越向它靠拢——这就是「彩票是负期望」的直接证据。
      </div>`;
  }

  /** 策略标签（老记录没有 strategy 字段时按序号兜底） */
  const STRAT_NAME = { balance: '均衡', cold: '冷号', hot: '热号', omission: '遗漏' };
  const LEGACY_STRAT = ['balance', 'cold'];
  function stratOf(pick, i) {
    const k = (pick && pick.strategy) || LEGACY_STRAT[i] || 'balance';
    return { key: k, name: STRAT_NAME[k] || k };
  }

  /** 推荐列表 HTML */
  function listHtml(settled) {
    if (!settled.length) {
      return '<div class="empty-box">还没有推荐记录<br>AI 推荐会在每期开奖前生成</div>';
    }
    const sorted = settled.slice().sort((a, b) => {
      if (a.pending !== b.pending) return a.pending ? -1 : 1;
      return a.rec.targetIssue < b.rec.targetIssue ? 1 : -1;
    });

    return sorted.map((s) => {
      const r = s.rec;
      const mainCls = r.key === 'SSQ' ? 'red' : 'orange';
      const rowsHtml = s.rows.map((row, i) => {
        const j = row.j;
        const st = stratOf(row.pick, i);
        const balls = window.UI.balls(row.pick.main, mainCls, 'sm') +
          '<span class="ball-sep">+</span>' + window.UI.balls(row.pick.special, 'blue', 'sm');
        let res;
        if (!j) res = '<span class="hit">待开奖</span>';
        else if (j.won) res = `<span class="hit">中 ${j.m}+${j.s}</span> <span class="win">${j.prize}</span> <span class="amt">${money(j.amount)} 元</span>`;
        else res = `<span class="hit">中 ${j.m}+${j.s} · 未中奖</span>`;
        return `<div class="pick-row">
          <div class="pick-no">${i + 1}</div>
          <div class="balls">${balls}</div>
          <div class="pick-res"><span class="pick-strat" data-s="${st.key}">${st.name}</span>${res}</div>
        </div>`;
      }).join('');

      const badge = s.pending ? '<span class="st pending">待开奖</span>' : '<span class="st done">已开奖</span>';
      const drawInfo = s.pending ? '' : `开奖 ${s.draw.issue} · ${s.draw.date}`;

      let sumHtml = '';
      if (!s.pending) {
        const net = s.prize - s.cost;
        sumHtml = `<div class="reco-sum">
          <span>投入 <b>${money(s.cost)}</b> 元</span>
          <span>奖金 <b>${money(s.prize)}</b> 元</span>
          <span>盈亏 <b class="${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}">${net > 0 ? '+' : ''}${money(net)}</b> 元</span>
          <span>开奖号码：${window.UI.drawBalls(window.LotteryEngine.CONF[r.key], s.draw, 'sm')}</span>
        </div>`;
      }

      return `<div class="reco-card">
        <div class="reco-hd">
          <span class="title">${KEYNAME[r.key]} · 目标期 ${r.targetIssue}</span>
          <span style="font-size:12px;color:var(--text-mute)">${drawInfo}</span>
          <span class="sp"></span>
          ${badge}
        </div>
        <div class="reco-bd">${rowsHtml}</div>
        ${sumHtml}
      </div>`;
    }).join('');
  }

  window.RecoUI = { settleAll, summarize, overallHtml, retBarHtml, listHtml, findDraw, judgePick, money };
})();
