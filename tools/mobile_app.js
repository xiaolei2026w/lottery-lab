/* ===========================================================
 *  手机端单文件版应用逻辑（SPA）
 *  由 tools/build_mobile.js 内联进 mobile.html
 *  依赖：LotteryEngine / LotteryTrack / LotteryBacktest / UI / LotteryAnalysis
 * =========================================================== */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const app = () => $('app');
  const E = window.LotteryEngine;

  const PAGES = {
    home: renderHome,
    ssq: () => renderAnalysis('SSQ'),
    dlt: () => renderAnalysis('DLT'),
    history: renderHistory,
    reco: renderReco,
    backtest: renderBacktest,
    mypicks: renderMyPicks,
  };

  /* ========== 首页 ========== */
  function renderHome() {
    const SSQ = UI.getDraws('SSQ');
    const DLT = UI.getDraws('DLT');
    const s = SSQ[0];
    const d = DLT[0];

    app().innerHTML = `
      <div class="page-hd">
        <span class="tag" style="background:rgba(255,181,71,.1);border-color:rgba(255,181,71,.3);color:#ffc266;margin-bottom:10px;display:inline-flex">◆ 纯统计 · 不承诺中奖</span>
        <h1 style="font-size:23px;line-height:1.28">把每一期开奖，<br>拆成可验证的数字。</h1>
        <p class="lead" style="margin-top:9px">频次、遗漏、和值、AC值、跨度五维统计，四种策略加权选号，严格前向回测检验。</p>
      </div>

      <a onclick="MOBILE.go('ssq')" style="display:block;padding:17px;border-radius:15px;border:1px solid rgba(255,255,255,.08);background:linear-gradient(150deg,rgba(255,255,255,.07),rgba(255,255,255,.015));margin-bottom:11px">
        <div style="font-size:16.5px;font-weight:800">🔴 双色球</div>
        <div style="font-size:11.5px;color:#8290ad;margin-top:2px">红球 33 选 6 · 蓝球 16 选 1</div>
        <div style="margin:13px 0 9px">${UI.drawBalls(E.CONF.SSQ, s, 'lg')}</div>
        <div style="font-size:11px;color:#8290ad">最新：第 ${s.issue} 期 · ${s.date}</div>
      </a>

      <a onclick="MOBILE.go('dlt')" style="display:block;padding:17px;border-radius:15px;border:1px solid rgba(255,255,255,.08);background:linear-gradient(150deg,rgba(255,255,255,.07),rgba(255,255,255,.015));margin-bottom:14px">
        <div style="font-size:16.5px;font-weight:800">🟠 大乐透</div>
        <div style="font-size:11.5px;color:#8290ad;margin-top:2px">前区 35 选 5 · 后区 12 选 2</div>
        <div style="margin:13px 0 9px">${UI.drawBalls(E.CONF.DLT, d, 'lg')}</div>
        <div style="font-size:11px;color:#8290ad">最新：第 ${d.issue} 期 · ${d.date}</div>
      </a>

      <div class="stat-grid">
        <div class="stat"><div class="k">双色球收录</div><div class="v">${SSQ.length}<small>期</small></div></div>
        <div class="stat"><div class="k">大乐透收录</div><div class="v">${DLT.length}<small>期</small></div></div>
      </div>

      <div style="margin-top:14px;display:grid;gap:9px">
        <button class="btn" onclick="MOBILE.go('backtest')">📊 策略回测：验证算法到底有没有用</button>
        <button class="btn ghost" onclick="MOBILE.go('history')">📜 查看全部历史开奖</button>
      </div>

      <div class="notice" style="margin-top:16px">
        <span class="ic">⚠️</span>
        <div>彩票每期开奖独立随机，历史统计无法提高中奖概率。本站仅为算法演示，不构成投注建议。</div>
      </div>
      <div style="height:14px"></div>
    `;
  }

  /* ========== 走势分析 ========== */
  function renderAnalysis(key) {
    const conf = E.CONF[key];
    const isSSQ = key === 'SSQ';

    app().innerHTML = `
      <div class="page-hd">
        <h1 style="font-size:21px">${conf.name}走势分析</h1>
        <p class="lead" style="margin-top:5px;font-size:12.5px">${isSSQ ? '红球 33 选 6 + 蓝球 16 选 1' : '前区 35 选 5 + 后区 12 选 2'}</p>
      </div>

      <section class="card" style="margin-bottom:11px;padding:15px">
        <div style="font-size:11px;color:#8290ad;margin-bottom:8px">最新开奖</div>
        <div class="balls" id="latest-balls"></div>
        <div style="font-size:11.5px;color:#8b98b4;margin-top:8px" id="latest-meta"></div>
        <div style="font-size:11px;color:#8290ad;margin-top:5px" id="latest-repeat"></div>
      </section>

      <div class="stat-grid" id="stat-grid" style="margin-bottom:11px"></div>

      <section class="card" style="margin-bottom:11px">
        <div class="card-hd"><h3>加权选号器</h3><span class="sub">冷门度越高越不易撞车</span></div>
        <div class="card-bd">
          <div class="ctrl" style="margin-bottom:11px">
            <div class="field"><label>统计窗口</label><select id="win-select"></select></div>
            <div class="field"><label>策略</label><select id="strategy-select"></select></div>
            <div class="field"><label>注数</label><select id="count-select"></select></div>
            <div class="field"><label>&nbsp;</label>
              <div class="actions">
                <button class="btn primary" id="gen-btn">生成</button>
                <button class="btn ghost" id="copy-btn">复制</button>
              </div>
            </div>
          </div>
          <div style="font-size:11.5px;color:#8290ad;margin-bottom:9px" id="strategy-desc"></div>
          <div id="result-list"></div>

          <div id="final-bar" style="display:none;margin-top:11px;padding:11px 12px;background:rgba(168,108,255,.07);border:1px solid rgba(168,108,255,.22);border-radius:9px">
            <div style="font-size:11.5px;color:#8b98b4;margin-bottom:8px">
              勾选真正要买的注并保存，之后可在「购买」页查看战绩。已选 <b id="final-count" style="color:#a86cff">0</b> 注
            </div>
            <button class="btn primary" id="final-save-btn" disabled style="width:100%">定选并保存本期</button>
            <div id="final-msg" style="display:none;margin-top:8px;font-size:11.5px;color:#2fd6a3"></div>
          </div>
        </div>
      </section>

      <div class="grid g2" style="margin-bottom:11px">
        <section class="card"><div class="card-hd"><h3>主号频次</h3></div><div class="card-bd"><div class="heat" id="heat-main"></div></div></section>
        <section class="card"><div class="card-hd"><h3>副号频次</h3></div><div class="card-bd"><div class="heat" id="heat-special"></div></div></section>
      </div>

      <div class="grid g3" style="margin-bottom:11px">
        <section class="card"><div class="card-hd"><h3>热号 TOP8</h3></div><div class="card-bd" id="hot-list"></div></section>
        <section class="card"><div class="card-hd"><h3>冷号 TOP8</h3></div><div class="card-bd" id="cold-list"></div></section>
        <section class="card"><div class="card-hd"><h3>遗漏 TOP10</h3></div><div class="card-bd" id="omit-list"></div></section>
      </div>

      <section class="card" style="margin-bottom:11px"><div class="card-hd"><h3>和值走势</h3></div><div class="card-bd"><div id="sum-chart"></div></div></section>

      <div class="grid g3" style="margin-bottom:11px">
        <section class="card"><div class="card-hd"><h3>三区分布</h3></div><div class="card-bd" id="zone-list"></div></section>
        <section class="card"><div class="card-hd"><h3>奇偶·大小</h3></div><div class="card-bd" id="oe-list"></div></section>
        <section class="card"><div class="card-hd"><h3>奇偶比分布</h3></div><div class="card-bd" id="ratio-list"></div></section>
      </div>

      <div class="stat-grid" id="extra-stats" style="margin-bottom:11px"></div>

      <div class="grid g3" style="margin-bottom:11px">
        <section class="card"><div class="card-hd"><h3>尾数分布</h3></div><div class="card-bd" id="tail-list"></div></section>
        <section class="card"><div class="card-hd"><h3>连号长度</h3></div><div class="card-bd" id="consec-list"></div></section>
        <section class="card"><div class="card-hd"><h3>区间比</h3></div><div class="card-bd" id="zr-list"></div></section>
      </div>

      <section class="card">
        <div class="card-hd"><h3>近期开奖</h3></div>
        <div class="card-bd" style="overflow-x:auto">
          <table><thead><tr><th>期号</th><th>日期</th><th>号码</th><th>和值</th></tr></thead><tbody id="recent-body"></tbody></table>
        </div>
      </section>
      <div style="height:14px"></div>
    `;

    window.LOTTERY_KEY = key;
    window.LotteryAnalysis.mount();
  }

  /* ========== 历史开奖 ========== */
  function renderHistory() {
    const st = { key: 'SSQ', page: 1, size: 20, q: '' };

    app().innerHTML = `
      <div class="page-hd"><h1 style="font-size:21px">历史开奖</h1></div>
      <div style="display:flex;gap:8px;margin-bottom:11px" id="htabs">
        <button data-k="SSQ" style="flex:1;padding:9px;border-radius:9px;border:1px solid rgba(255,77,94,.4);background:rgba(255,77,94,.16);color:#fff;font-size:13px;font-family:inherit">双色球</button>
        <button data-k="DLT" style="flex:1;padding:9px;border-radius:9px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.04);color:#8b98b4;font-size:13px;font-family:inherit">大乐透</button>
      </div>
      <input type="text" id="hq" placeholder="搜索期号或日期，如 2026143 / 12-13" style="width:100%;margin-bottom:11px">
      <div id="hlist"></div>
      <div id="hpager" style="display:flex;gap:6px;justify-content:center;padding:13px 0"></div>
      <div style="height:14px"></div>
    `;

    const draw = () => {
      const all = UI.getDraws(st.key);
      const list = all.filter((x) => !st.q || x.issue.includes(st.q) || x.date.includes(st.q));
      const pages = Math.max(1, Math.ceil(list.length / st.size));
      if (st.page > pages) st.page = pages;
      const rows = list.slice((st.page - 1) * st.size, st.page * st.size);

      const body = rows.map((x) => {
        const main = st.key === 'SSQ' ? x.red : x.front;
        const spec = st.key === 'SSQ' ? [x.blue] : x.back;
        const sum = main.reduce((a, b) => a + b, 0);
        return `<tr>
          <td class="mono" style="font-size:11px">${x.issue}</td>
          <td style="color:#8290ad;font-size:10.5px">${x.date.slice(5)}</td>
          <td>${UI.balls(main, st.key === 'SSQ' ? 'red' : 'orange', 'sm')}<span class="ball-sep">+</span>${UI.balls(spec, 'blue', 'sm')}</td>
          <td class="num" style="font-size:12px">${sum}</td>
        </tr>`;
      }).join('');

      $('hlist').innerHTML = `
        <div class="card" style="padding:5px 10px">
          <table><thead><tr><th>期号</th><th>日期</th><th>号码</th><th>和值</th></tr></thead><tbody>${body}</tbody></table>
        </div>
        <div style="text-align:center;font-size:11.5px;color:#8290ad;padding:9px 0">共 ${list.length} 期 · 第 ${st.page}/${pages} 页</div>
      `;

      const mk = (label, p, on, dis) =>
        `<button data-p="${p}" ${dis ? 'disabled' : ''} style="min-width:36px;height:32px;border-radius:8px;border:1px solid ${on ? 'rgba(255,77,94,.45)' : 'rgba(255,255,255,.08)'};background:${on ? 'rgba(255,77,94,.18)' : 'rgba(255,255,255,.04)'};color:${dis ? '#3a4356' : on ? '#fff' : '#8b98b4'};font-family:inherit;font-size:12.5px">${label}</button>`;

      $('hpager').innerHTML =
        mk('‹', st.page - 1, false, st.page === 1) +
        mk(st.page + ' / ' + pages, st.page, true, false) +
        mk('›', st.page + 1, false, st.page === pages);

      $('hpager').querySelectorAll('button[data-p]').forEach((b) => {
        b.onclick = () => {
          const p = +b.dataset.p;
          if (p >= 1 && p <= pages && p !== st.page) { st.page = p; draw(); }
        };
      });
    };

    $('htabs').querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        st.key = b.dataset.k;
        st.page = 1;
        $('htabs').querySelectorAll('button').forEach((x) => {
          const on = x.dataset.k === st.key;
          x.style.borderColor = on ? 'rgba(255,77,94,.4)' : 'rgba(255,255,255,.08)';
          x.style.background = on ? 'rgba(255,77,94,.16)' : 'rgba(255,255,255,.04)';
          x.style.color = on ? '#fff' : '#8b98b4';
        });
        draw();
      };
    });

    $('hq').oninput = (e) => { st.q = e.target.value.trim(); st.page = 1; draw(); };
    draw();
  }

  /* ========== 策略回测 ========== */
  function renderBacktest() {
    app().innerHTML = `
      <div class="page-hd">
        <h1 style="font-size:21px">策略回测</h1>
        <p class="lead" style="margin-top:5px;font-size:12.5px">每期只用该期之前的数据选号，绝不用未来信息。同时跑随机基准做对照。</p>
      </div>
      <section class="card" style="margin-bottom:11px">
        <div class="card-bd">
          <div class="ctrl">
            <div class="field"><label>玩法</label><select id="b-key"><option value="SSQ">双色球</option><option value="DLT">大乐透</option></select></div>
            <div class="field"><label>回测期数</label><select id="b-rounds"><option>50</option><option selected>100</option><option>200</option><option>300</option></select></div>
            <div class="field"><label>窗口</label><select id="b-window"><option>20</option><option selected>30</option><option>50</option></select></div>
            <div class="field"><label>每期注数</label><select id="b-tickets"><option>1</option><option>3</option><option selected>5</option><option>10</option></select></div>
            <div class="field" style="grid-column:1/-1"><button class="btn primary" id="b-run" style="width:100%">开始回测</button></div>
          </div>
        </div>
      </section>
      <div id="b-out"></div>
      <div style="height:14px"></div>
    `;
    $('b-run').onclick = runBT;
    runBT();
  }

  function runBT() {
    const key = $('b-key').value;
    const rounds = +$('b-rounds').value;
    const windowSize = +$('b-window').value;
    const tickets = +$('b-tickets').value;

    $('b-out').innerHTML = '<div style="text-align:center;padding:26px;color:#8290ad;font-size:13px">正在回测…</div>';

    setTimeout(() => {
      let r;
      try {
        r = LotteryBacktest.run({
          key,
          draws: UI.getDraws(key),
          rounds,
          window: windowSize,
          tickets,
          strategies: ['balance', 'hot', 'cold', 'omission', 'random'],
          seed: 20261206,
        });
      } catch (e) {
        $('b-out').innerHTML = '<div class="notice"><span class="ic">✘</span><div>' + e.message + '</div></div>';
        return;
      }
      if (r.error) {
        $('b-out').innerHTML = '<div class="notice"><span class="ic">✘</span><div>' + r.error + '</div></div>';
        return;
      }

      const list = r.order.map((k) => r.result[k]);
      const base = r.result.random;

      const rows = list.map((a) => {
        const roi = (a.roi * 100).toFixed(1);
        const cls = a.netProfit >= 0 ? '#6fe3c0' : '#ff8b95';
        const isBase = a.key === 'random';
        return `<tr style="${isBase ? 'background:rgba(168,108,255,.07)' : ''}">
          <td style="font-weight:700;font-size:12px">${a.name}</td>
          <td class="num" style="color:${cls};font-size:12px">${Math.round(a.netProfit)}</td>
          <td class="num" style="font-size:12px">${roi}%</td>
          <td class="num" style="font-size:11.5px">${a.wonTickets}/${a.tickets}</td>
        </tr>`;
      }).join('');

      const best = list.filter((a) => a.key !== 'random').sort((x, y) => y.roi - x.roi)[0];
      const diff = (best.roi - base.roi) * 100;
      let verdict;
      if (Math.abs(diff) <= 15) {
        verdict = `表现最好的 <b>${best.name}</b> 与随机基准差距仅 <b>${diff.toFixed(1)}</b> 个百分点，统计上无法区分。<br><b>结论：这些策略和随手乱选没有本质区别。</b>`;
      } else if (diff > 0) {
        verdict = `<b>${best.name}</b> 比随机基准高 ${diff.toFixed(1)} 个百分点。但把回测期数拉长到 300 期以上，这个差距通常会消失 —— 那只是随机波动。`;
      } else {
        verdict = `<b>${best.name}</b>（表现最好的策略）反而比随机基准低 ${Math.abs(diff).toFixed(1)} 个百分点，说明精心选号并不优于乱选。`;
      }

      $('b-out').innerHTML = `
        <section class="card">
          <div class="card-hd"><h3>结果对比</h3><span class="sub">${r.rounds} 期 · 每期 ${r.tickets} 注</span></div>
          <div class="card-bd" style="overflow-x:auto">
            <table>
              <thead><tr><th>策略</th><th>净盈亏</th><th>ROI</th><th>中奖注</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
          <div class="card-bd" style="padding-top:0">
            <div class="verdict" style="border-radius:11px;background:rgba(255,181,71,.08);border:1px solid rgba(255,181,71,.28);line-height:1.7;color:#ffd79a">
              <div>${verdict}</div>
              <div style="margin-top:6px;font-size:11.5px;opacity:.85">所有策略的长期回报都会收敛到约 -49%（官方返奖率约 51%）。</div>
            </div>
          </div>
        </section>
      `;
    }, 30);
  }

  /* ========== AI 推荐 ========== */
  function renderReco() {
    const RECO = window.RECO_DATA || { records: [] };
    const settled = RecoUI.settleAll(RECO);
    const sum = RecoUI.summarize(settled);

    app().innerHTML = `
      <div class="page-hd">
        <h1 style="font-size:21px">AI 推荐战绩</h1>
        <p class="lead" style="margin-top:5px;font-size:12.5px">每期开奖前各出三注（均衡 / 冷号 / 热号），开奖后自动结算，全部如实展示</p>
      </div>

      <section class="card" style="margin-bottom:14px">
        <div class="card-hd"><h3>累计战绩</h3><span class="sub" id="m-gen"></span></div>
        <div class="card-bd">
          <div class="stat-grid" id="m-overall" style="grid-template-columns:repeat(2,1fr)"></div>
          <div class="bar-cmp" id="m-ret"></div>
        </div>
      </section>

      <div style="font-size:12px;color:#ffcb74;background:rgba(255,181,71,.09);border:1px solid rgba(255,181,71,.25);border-radius:10px;padding:10px 12px;line-height:1.7;margin-bottom:14px">
        中奖概率和随手乱写完全一样。算法只做一件事：避开大众热门组合，万一中奖少被摊薄。长期返奖率会向 51% 收敛。
      </div>

      <div id="m-list"></div>
    `;

    $('m-overall').innerHTML = RecoUI.overallHtml(sum);
    $('m-ret').innerHTML = RecoUI.retBarHtml(sum);
    $('m-list').innerHTML = RecoUI.listHtml(settled);
    if (RECO.generatedAt) {
      $('m-gen').textContent = new Date(RECO.generatedAt).toLocaleDateString('zh-CN');
    }
  }

  /* ========== 我的购买记录 ========== */
  function renderMyPicks() {
    const st = { key: 'SSQ' };
    const KEYNAME = { SSQ: '双色球', DLT: '大乐透' };

    app().innerHTML = `
      <div class="page-hd">
        <h1 style="font-size:21px">我的购买记录</h1>
        <p class="lead" style="margin-top:5px;font-size:12.5px">按你实际定选并购买的号码逐期结算</p>
      </div>
      <div style="display:flex;gap:8px;margin-bottom:11px" id="mtabs">
        <button data-k="SSQ" style="flex:1;padding:9px;border-radius:9px;border:1px solid rgba(255,77,94,.4);background:rgba(255,77,94,.16);color:#fff;font-size:13px;font-family:inherit">双色球</button>
        <button data-k="DLT" style="flex:1;padding:9px;border-radius:9px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.04);color:#8b98b4;font-size:13px;font-family:inherit">大乐透</button>
      </div>
      <div id="mp-body"></div>
      <div style="height:14px"></div>
    `;

    const draw = () => {
      const T = window.LotteryTrack;
      const body = $('mp-body');
      const settled = T.settleFinalAll(window.LOTTERY_DATA, st.key);

      if (!settled.length) {
        body.innerHTML = `<div style="text-align:center;padding:32px 16px;color:#8290ad;font-size:13px;line-height:1.8">
          还没有「${KEYNAME[st.key]}」的购买记录<br>去「${KEYNAME[st.key]}」页生成号码，勾选后点「定选并保存本期」</div>`;
        return;
      }

      const sum = T.summarizeFinal(settled);
      const cards = [
        ['期数', sum.batches],
        ['注数', sum.tickets],
        ['投入', sum.cost],
        ['奖金', sum.prize.toLocaleString('zh-CN')],
        ['净盈亏', (sum.netProfit > 0 ? '+' : '') + Math.round(sum.netProfit).toLocaleString('zh-CN')],
        ['命中率', (sum.hitRate * 100).toFixed(1) + '%'],
      ];
      const cardsHtml = cards.map(([k, v]) =>
        `<div class="stat"><div class="k">${k}</div><div class="v" style="font-size:15px">${v}</div></div>`).join('');

      const rows = settled.map((s) => {
        const target = s.pending ? '待开奖' : s.targetIssue;
        const profit = s.pending ? null : s.totalPrize - s.cost;
        const pcls = profit === null ? '' : (profit > 0 ? 'color:#6fe3c0' : profit < 0 ? 'color:#ff8b95' : '');
        const pickLines = s.rows.map((r, i) => {
          const hit = r.judge ? `${r.judge.mainCount}+${r.judge.specCount}` : '-';
          const prizeTxt = r.judge && r.judge.won ? `<span class="tag warm" style="font-size:10px">${r.judge.prize}</span>` : '';
          const mainCls = s.rec.key === 'SSQ' ? 'red' : 'orange';
          const m = r.pick.main.map((n) => `<span class="ball ${mainCls} sm">${String(n).padStart(2, '0')}</span>`).join('');
          const sp = r.pick.special.map((n) => `<span class="ball blue sm">${String(n).padStart(2, '0')}</span>`).join('');
          return `<div style="display:flex;align-items:center;gap:5px;padding:4px 0;flex-wrap:wrap">
            <span style="color:#8290ad;font-size:10px;min-width:14px">${i + 1}</span>
            <span class="balls">${m}<span class="ball-sep">+</span>${sp}</span>
            <span style="font-size:10px;color:#8b98b4">中${hit}</span>${prizeTxt}
          </div>`;
        }).join('');
        return `<div style="border-bottom:1px dashed rgba(255,255,255,.07);padding:10px 0">
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
            <b>${target}</b>
            <span style="${pcls};font-size:11.5px">${profit === null ? '—' : (profit > 0 ? '+' : '') + profit.toLocaleString('zh-CN') + ' 元'}</span>
          </div>
          <div style="font-size:10.5px;color:#8290ad;margin-bottom:3px">${s.draw ? s.draw.date : ''} · 投入 ${s.cost} · 奖金 ${s.totalPrize}</div>
          ${pickLines}
          <div style="text-align:right;margin-top:4px">
            <a onclick="MOBILE.delFinal('${s.rec.id}')" style="font-size:10.5px;color:#8290ad;text-decoration:underline;cursor:pointer">删除</a>
          </div>
        </div>`;
      }).join('');

      body.innerHTML = `<div class="stat-grid" style="margin-bottom:11px">${cardsHtml}</div>
        <section class="card"><div class="card-bd">${rows}</div></section>`;
    };

    $('mtabs').querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        st.key = b.dataset.k;
        $('mtabs').querySelectorAll('button').forEach((x) => {
          const on = x.dataset.k === st.key;
          x.style.border = on ? `1px solid ${st.key === 'SSQ' ? 'rgba(255,77,94,.4)' : 'rgba(255,154,77,.4)'}` : '1px solid rgba(255,255,255,.08)';
          x.style.background = on ? (st.key === 'SSQ' ? 'rgba(255,77,94,.16)' : 'rgba(255,154,77,.16)') : 'rgba(255,255,255,.04)';
          x.style.color = on ? '#fff' : '#8b98b4';
        });
        draw();
      };
    });
    draw();
  }

  /* ========== 路由 ========== */
  function go(page) {
    document.querySelectorAll('[data-tab]').forEach((a) => {
      const on = a.dataset.tab === page;
      a.style.color = on ? '#ff6b7a' : '#8b98b4';
      a.style.fontWeight = on ? '700' : '400';
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
    (PAGES[page] || renderHome)();
  }

  window.MOBILE = {
    go,
    delFinal(id) {
      if (!confirm('确定删除这条购买记录？')) return;
      window.LotteryTrack.removeFinal(id);
      renderMyPicks();
    },
  };

  function boot() {
    // 底部页签支持键盘：Tab 聚焦 + Enter/空格 切换
    document.querySelectorAll('[data-tab]').forEach((a) => {
      a.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          go(a.dataset.tab);
        }
      });
    });
    go('home');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
