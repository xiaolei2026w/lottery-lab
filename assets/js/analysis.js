/* =====================================================
 *  走势分析页通用逻辑（ssq.html / dlt.html 共用）
 *  使用前需在页面设置 window.LOTTERY_KEY = 'SSQ' | 'DLT'
 * ===================================================== */
(function () {
  'use strict';

  // 以下变量在 mount() 时按当前 LOTTERY_KEY 重新赋值（手机版切换页签会重复 mount）
  let E, KEY, CONF, DRAWS;

  const state = {
    windowSize: 30,
    strategy: 'balance',
    count: 5,
    results: [],
    seed: 20261206,
    selected: new Set(), // 定选：勾选的下标
  };

  const $ = (id) => document.getElementById(id);

  /**
   * 挂载走势页。
   * 抽出为独立函数，供手机版单文件（mobile.html）在切换页签时重复调用。
   * 桌面版各页面在 DOMContentLoaded 时自动调用一次。
   */
  function mount() {
    E = window.LotteryEngine;
    KEY = window.LOTTERY_KEY;

    // 守卫：没有指定玩法，或页面上不存在走势容器（如手机版首页）时直接跳过
    if (!KEY || !E || !E.CONF[KEY]) return;
    if (!$('latest-balls') || !$('result-list')) return;

    CONF = E.CONF[KEY];
    DRAWS = UI.getDraws(KEY);

    // 重置选号状态，避免切换玩法后残留上一玩法的号码
    state.windowSize = 30;
    state.strategy = 'balance';
    state.count = 5;
    state.results = [];

    // 顶部标题（桌面版有这些节点，手机版没有则跳过）
    const titleEl = $('page-title');
    if (titleEl) {
      document.title = `${CONF.name}走势分析 · 走势研习社`;
      titleEl.textContent = `${CONF.name}走势分析`;
    }
    const leadEl = $('page-lead');
    if (leadEl) {
      leadEl.textContent =
        KEY === 'SSQ'
          ? '红球 33 选 6 + 蓝球 16 选 1，统计频次、遗漏、和值与区间分布，并按四种策略生成参考号码。'
          : '前区 35 选 5 + 后区 12 选 2，统计频次、遗漏、和值与区间分布，并按四种策略生成参考号码。';
    }

    // 桌面版插入顶栏与页脚（手机版已把 UI.init 置空，不会重复渲染）
    if (UI && typeof UI.init === 'function') UI.init();

    renderLatest();
    bindControls();
    renderAll();
    renderRecent();
  }

  /* ---------- 1. 顶部最新一期 ---------- */
  function renderLatest() {
    const d = DRAWS[0];
    if (!d) return;
    $('latest-balls').innerHTML = UI.drawBalls(CONF, d, 'lg');
    $('latest-meta').textContent = `第 ${d.issue} 期 · ${d.date}`;

    const prev = DRAWS[1];
    if (prev) {
      const mainOf = (x) => (KEY === 'SSQ' ? x.red : x.front);
      const now = new Set(mainOf(d));
      const before = new Set(mainOf(prev));
      const repeat = [...now].filter((n) => before.has(n));
      $('latest-repeat').innerHTML = repeat.length
        ? `与上期重号 ${repeat.length} 个：` + repeat.map((n) => `<b>${UI.pad2(n)}</b>`).join('、')
        : '与上期无重号';
    }
  }

  /* ---------- 2. 统计概览 ---------- */
  function renderStats(st) {
    const oddRatio = st.oddEven.odd / (st.oddEven.odd + st.oddEven.even);
    const items = [
      ['统计窗口', st.window, '期'],
      ['和值均值', st.sumStats.avg, `理论 ${st.sumStats.theoretical.toFixed(0)}`],
      ['和值标准差', st.sumStats.std, `区间 ${st.sumStats.min}–${st.sumStats.max}`],
      ['奇数占比', (oddRatio * 100).toFixed(1), '%'],
      ['大号占比', ((st.bigSmall.big / (st.bigSmall.big + st.bigSmall.small)) * 100).toFixed(1), '%'],
      ['含连号期数', st.consecutiveDraws, `/ ${st.window} 期`],
    ];
    $('stat-grid').innerHTML = items
      .map(([k, v, u]) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}<small>${u}</small></div></div>`)
      .join('');
  }

  /* ---------- 3. 号码热力图 ---------- */
  function heatColor(item, pool, isSpecial) {
    const ratio = pool.maxCount ? item.count / pool.maxCount : 0;
    const base = isSpecial ? '61, 139, 255' : KEY === 'SSQ' ? '255, 77, 94' : '255, 122, 47';
    const alpha = 0.07 + ratio * 0.62;
    const border = ratio > 0.55 ? `rgba(${base}, .55)` : 'rgba(255,255,255,.08)';
    const color = ratio > 0.5 ? '#fff' : 'var(--text-dim)';
    return `background:rgba(${base},${alpha.toFixed(2)});border-color:${border};color:${color}`;
  }

  function renderHeat(pool, target, isSpecial) {
    const html = pool.list
      .map((it) => {
        const tip = `${UI.pad2(it.num)} 号 · 出现 ${it.count} 次 · 遗漏 ${it.omission} 期`;
        return `<i style="${heatColor(it, pool, isSpecial)}" title="${tip}">${UI.pad2(it.num)}</i>`;
      })
      .join('');
    $(target).innerHTML = html;
  }

  /* ---------- 4. 冷热 / 遗漏 排行 ---------- */
  function renderRank(st) {
    const main = st.main.list;

    const hot = main.slice().sort((a, b) => b.count - a.count || a.num - b.num).slice(0, 8);
    $('hot-list').innerHTML = hot
      .map(
        (x) => `<div class="bar-row">
          <span class="mono">${UI.pad2(x.num)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${(x.count / st.main.maxCount) * 100}%;background:linear-gradient(90deg,#ff4d5e,#ff9a4d)"></div></div>
          <span class="bar-val">${x.count} 次</span>
        </div>`
      )
      .join('');

    const cold = main.slice().sort((a, b) => a.count - b.count || a.num - b.num).slice(0, 8);
    $('cold-list').innerHTML = cold
      .map(
        (x) => `<div class="bar-row">
          <span class="mono">${UI.pad2(x.num)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.max(4, (x.count / st.main.maxCount) * 100)}%;background:linear-gradient(90deg,#3d8bff,#7fb4ff)"></div></div>
          <span class="bar-val">${x.count} 次</span>
        </div>`
      )
      .join('');

    const omit = main.slice().sort((a, b) => b.omission - a.omission || a.num - b.num).slice(0, 10);
    $('omit-list').innerHTML = omit
      .map(
        (x) => `<div class="bar-row">
          <span class="mono">${UI.pad2(x.num)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${(x.omission / st.main.maxOmission) * 100}%;background:linear-gradient(90deg,#a86cff,#ffb547)"></div></div>
          <span class="bar-val">${x.omission} 期</span>
        </div>`
      )
      .join('');
  }

  /* ---------- 5. 和值折线图（内联 SVG） ---------- */
  function renderSumChart(st) {
    const series = st.sumSeries.slice().reverse(); // 由旧到新
    const W = 900, H = 240, P = { l: 42, r: 14, t: 16, b: 26 };
    const iw = W - P.l - P.r, ih = H - P.t - P.b;
    const vals = series.map((s) => s.value);
    const minV = Math.min(...vals), maxV = Math.max(...vals);
    const lo = Math.max(0, minV - 8), hi = maxV + 8;
    const x = (i) => P.l + (series.length === 1 ? iw / 2 : (i / (series.length - 1)) * iw);
    const y = (v) => P.t + ih - ((v - lo) / (hi - lo || 1)) * ih;

    const line = series.map((s, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(s.value).toFixed(1)}`).join(' ');
    const area = `${line} L${x(series.length - 1).toFixed(1)},${(P.t + ih).toFixed(1)} L${x(0).toFixed(1)},${(P.t + ih).toFixed(1)} Z`;

    const avgY = y(st.sumStats.avg);
    const gridLines = [0, 0.25, 0.5, 0.75, 1].map((r) => {
      const v = lo + (hi - lo) * r;
      const yy = y(v);
      return `<line x1="${P.l}" y1="${yy}" x2="${W - P.r}" y2="${yy}" stroke="rgba(255,255,255,.07)" stroke-width="1"/>
              <text x="${P.l - 8}" y="${yy + 4}" fill="#8290ad" font-size="10" text-anchor="end">${v.toFixed(0)}</text>`;
    }).join('');

    const dots = series.map((s, i) =>
      `<circle cx="${x(i).toFixed(1)}" cy="${y(s.value).toFixed(1)}" r="2.6" fill="#ffb547">
         <title>${s.issue} ${s.date} · 和值 ${s.value}</title></circle>`).join('');

    const labels = series.map((s, i) => {
      if (i % Math.ceil(series.length / 8) !== 0 && i !== series.length - 1) return '';
      return `<text x="${x(i).toFixed(1)}" y="${H - 8}" fill="#8290ad" font-size="10" text-anchor="middle">${s.issue.slice(-4)}</text>`;
    }).join('');

    $('sum-chart').innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:240px;display:block" role="img" aria-label="近 ${st.window} 期红球和值走势折线图，均值 ${st.sumStats.avg}">
        <defs>
          <linearGradient id="sumFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#ff4d5e" stop-opacity=".32"/>
            <stop offset="100%" stop-color="#ff4d5e" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${gridLines}
        <path d="${area}" fill="url(#sumFill)"/>
        <path d="${line}" fill="none" stroke="#ff6b7a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
        <line x1="${P.l}" y1="${avgY}" x2="${W - P.r}" y2="${avgY}" stroke="#ffb547" stroke-width="1.2" stroke-dasharray="5 4" opacity=".75"/>
        <text x="${W - P.r - 4}" y="${avgY - 6}" fill="#ffb547" font-size="10" text-anchor="end">均值 ${st.sumStats.avg}</text>
        ${dots}
        ${labels}
      </svg>`;
  }

  /* ---------- 6. 形态分布 ---------- */
  function renderForm(st) {
    const zoneNames = CONF.zones.map(([a, b]) => `${a}-${b}`);
    const zoneTotal = st.zones.reduce((a, b) => a + b, 0) || 1;
    $('zone-list').innerHTML = st.zones
      .map((v, i) => `<div class="bar-row">
        <span style="font-size:12px;color:var(--text-dim)">${zoneNames[i]}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${(v / zoneTotal) * 100}%;background:linear-gradient(90deg,#a86cff,#7fb4ff)"></div></div>
        <span class="bar-val">${((v / zoneTotal) * 100).toFixed(1)}%</span>
      </div>`)
      .join('');

    const oe = [
      { k: '奇数', v: st.oddEven.odd, c: '#ff4d5e' },
      { k: '偶数', v: st.oddEven.even, c: '#3d8bff' },
      { k: '大号', v: st.bigSmall.big, c: '#ffb547' },
      { k: '小号', v: st.bigSmall.small, c: '#2fd6a3' },
    ];
    const oeTotal = oe.reduce((a, b) => a + b.v, 0) || 1;
    $('oe-list').innerHTML = oe
      .map((x) => `<div class="bar-row">
        <span style="font-size:12px;color:var(--text-dim)">${x.k}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${(x.v / oeTotal) * 100}%;background:${x.c}"></div></div>
        <span class="bar-val">${((x.v / oeTotal) * 100).toFixed(1)}%</span>
      </div>`)
      .join('');

    // 奇偶比分布
    const ratios = Object.entries(st.ratioMap).sort((a, b) => b[1] - a[1]);
    const maxR = Math.max(...ratios.map((r) => r[1]), 1);
    $('ratio-list').innerHTML = ratios
      .map(([k, v]) => `<div class="bar-row">
        <span class="mono" style="font-size:12px">${k}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${(v / maxR) * 100}%;background:linear-gradient(90deg,#ff7a45,#ffb547)"></div></div>
        <span class="bar-val">${v} 期</span>
      </div>`)
      .join('');
  }

  /* ---------- 6b. 扩充维度 ---------- */
  function renderExtra(st) {
    const x = st.extra;
    if (!x) return;

    // 指标卡
    const items = [
      ['平均跨度', x.span.avg, `${x.span.min}–${x.span.max}`],
      ['平均 AC 值', x.ac.avg, `上限 ${x.ac.maxPossible}`],
      ['平均重号', x.repeat.avg, '与上期重复个数'],
      ['无重号占比', (x.repeat.zeroRate * 100).toFixed(1), '%'],
    ];
    const grid = $('extra-stats');
    if (grid) {
      grid.innerHTML = items
        .map(([k, v, u]) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}<small>${u}</small></div></div>`)
        .join('');
    }

    // 尾数分布
    const tailBox = $('tail-list');
    if (tailBox) {
      const maxT = Math.max(...x.tails, 1);
      tailBox.innerHTML = x.tails
        .map((v, i) => `<div class="bar-row">
          <span class="mono" style="font-size:12px">尾${i}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${(v / maxT) * 100}%;background:linear-gradient(90deg,#3d8bff,#a86cff)"></div></div>
          <span class="bar-val">${v} 次</span>
        </div>`)
        .join('');
    }

    // 连号长度分布
    const clBox = $('consec-list');
    if (clBox) {
      const keys = Object.keys(x.consecLenMap).map(Number).sort((a, b) => a - b);
      const maxC = Math.max(...keys.map((k) => x.consecLenMap[k]), 1);
      clBox.innerHTML = keys
        .map((k) => {
          const label = k === 1 ? '无连号' : `${k} 连号`;
          return `<div class="bar-row">
            <span style="font-size:12px;color:var(--text-dim)">${label}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${(x.consecLenMap[k] / maxC) * 100}%;background:linear-gradient(90deg,#2fd6a3,#ffb547)"></div></div>
            <span class="bar-val">${x.consecLenMap[k]} 期</span>
          </div>`;
        })
        .join('');
    }

    // 区间比分布
    const zrBox = $('zr-list');
    if (zrBox) {
      const ent = Object.entries(x.zoneRatioMap).sort((a, b) => b[1] - a[1]).slice(0, 8);
      const maxZ = Math.max(...ent.map((e) => e[1]), 1);
      zrBox.innerHTML = ent
        .map(([k, v]) => `<div class="bar-row">
          <span class="mono" style="font-size:12px">${k}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${(v / maxZ) * 100}%;background:linear-gradient(90deg,#ff4d5e,#a86cff)"></div></div>
          <span class="bar-val">${v} 期</span>
        </div>`)
        .join('');
    }
  }

  /* ---------- 7. 选号器 ---------- */
  function renderResults() {
    const box = $('result-list');
    if (!state.results.length) {
      box.innerHTML = '<div style="color:var(--text-mute);font-size:13px;padding:8px 0">点击「生成号码」开始</div>';
      renderFinalBar();
      return;
    }
    box.innerHTML = state.results
      .map(
        (r, i) => {
          const pop = r.pop || { hot: 0, cold: 100, level: 'normal', factors: [] };
          const popCls = pop.hot >= 65 ? 'hot' : pop.hot >= 45 ? 'warm' : pop.hot >= 25 ? 'gray' : 'green';
          const popLabel = pop.hot >= 65 ? '易撞车' : pop.hot >= 45 ? '偏热门' : pop.hot >= 25 ? '一般' : '冷门';
          const tip = pop.factors.length ? ` title="热门因素：${pop.factors.join('、')}"` : '';
          return `<div class="res-row">
          <label class="res-pick"><input type="checkbox" class="final-cb" data-idx="${i}" aria-label="选择第 ${i + 1} 注" ${state.selected.has(i) ? 'checked' : ''}></label>
          <div class="res-idx">${String(i + 1).padStart(2, '0')}</div>
          <div class="balls">${UI.balls(r.main, KEY === 'SSQ' ? 'red' : 'orange', 'sm')}
            <span class="ball-sep">+</span>${UI.balls(r.special, 'blue', 'sm')}</div>
          <div class="res-score">
            <span class="tag ${popCls}"${tip}>${popLabel} ${pop.hot}</span>
          </div>
        </div>`;
        }
      )
      .join('');
    renderFinalBar();
  }

  /* ---------- 7b. 定选（真实购买）交互 ---------- */
  function renderFinalBar() {
    const bar = $('final-bar');
    if (!bar) return;
    if (!state.results.length) { bar.style.display = 'none'; return; }
    bar.style.display = 'block';
    const cnt = $('final-count');
    if (cnt) cnt.textContent = state.selected.size;
    const btn = $('final-save-btn');
    if (btn) btn.disabled = state.selected.size === 0;

    // 勾选事件（重新绑定，避免重复）
    document.querySelectorAll('.final-cb').forEach((cb) => {
      cb.onchange = () => {
        const idx = +cb.dataset.idx;
        if (cb.checked) state.selected.add(idx); else state.selected.delete(idx);
        renderFinalBar();
      };
    });
  }

  function saveFinalPicks() {
    const T = window.LotteryTrack;
    if (!T) return;
    const latest = DRAWS[0];
    if (!latest) return;
    const picks = [...state.selected]
      .sort((a, b) => a - b)
      .map((i) => state.results[i])
      .filter(Boolean);
    if (!picks.length) return;

    T.saveFinal({ key: KEY, afterIssue: latest.issue, picks });

    const msg = $('final-msg');
    if (msg) {
      const total = T.loadFinal().filter((r) => r.key === KEY).length;
      msg.innerHTML = `✅ 已定选 ${picks.length} 注（目标期 ${latest.issue} 之后一期）。本玩法累计 ${total} 期购买记录，可到 <a href="backtest.html#my-picks">回测页</a> 查看。`;
      msg.style.display = 'block';
      clearTimeout(saveFinalPicks._t);
      saveFinalPicks._t = setTimeout(() => { msg.style.display = 'none'; }, 8000);
    }
  }

  function generate() {
    const st = E.analyze(CONF, DRAWS, state.windowSize);
    state.seed = (state.seed * 1103515245 + 12345) >>> 0;
    const raw = E.generateMany(st, state.strategy, state.count, state.seed);
    // 附加冷门度评分
    state.results = raw.map((p) => ({ ...p, pop: E.popularity(p.main, p.special, CONF) }));
    state.selected = new Set(); // 重新生成时清空勾选
    renderResults();
    autoTrack();
  }

  /* ---------- 自动存档到回测记录 ---------- */
  function autoTrack() {
    const T = window.LotteryTrack;
    if (!T || !state.results.length) return;
    const latest = DRAWS[0];
    if (!latest) return;

    // saveBatch 内部按「玩法 + 目标期」去重，同一期只会保留最新一批
    T.saveBatch({
      key: KEY,
      afterIssue: latest.issue,
      strategy: state.strategy,
      window: state.windowSize,
      picks: state.results,
    });

    showTrackHint();
  }

  function showTrackHint() {
    const box = $('track-hint');
    if (!box) return;
    const total = window.LotteryTrack.loadAll().length;
    box.innerHTML = `已记入 <a href="track.html">回测记录</a>（共 ${total} 批）。同一期只保留最新一批，开奖后自动比对命中。`;
    box.style.display = 'block';
    clearTimeout(showTrackHint._t);
    showTrackHint._t = setTimeout(() => { box.style.display = 'none'; }, 6000);
  }

  function bindControls() {
    const winSel = $('win-select');
    winSel.innerHTML = [10, 20, 30, 50, 60]
      .filter((n) => n <= DRAWS.length)
      .map((n) => `<option value="${n}" ${n === state.windowSize ? 'selected' : ''}>近 ${n} 期</option>`)
      .join('');

    $('strategy-select').innerHTML = Object.entries(E.STRATEGIES)
      .map(([k, v]) => `<option value="${k}" ${k === state.strategy ? 'selected' : ''}>${v.name}</option>`)
      .join('');

    $('count-select').innerHTML = [1, 3, 5, 8, 10]
      .map((n) => `<option value="${n}" ${n === state.count ? 'selected' : ''}>${n} 注</option>`)
      .join('');

    winSel.onchange = () => { state.windowSize = +winSel.value; renderAll(); };
    $('strategy-select').onchange = () => {
      state.strategy = $('strategy-select').value;
      $('strategy-desc').textContent = E.STRATEGIES[state.strategy].desc;
      generate();
    };
    $('count-select').onchange = () => { state.count = +$('count-select').value; generate(); };
    $('gen-btn').onclick = generate;

    const finalBtn = $('final-save-btn');
    if (finalBtn) finalBtn.onclick = saveFinalPicks;

    $('copy-btn').onclick = async () => {
      if (!state.results.length) return;
      const txt = state.results
        .map((r) => `${CONF.name} 第${state.results.indexOf(r) + 1}注：${r.main.map(UI.pad2).join(' ')} | ${r.special.map(UI.pad2).join(' ')}`)
        .join('\n');
      try {
        await navigator.clipboard.writeText(txt);
        const b = $('copy-btn');
        const old = b.textContent;
        b.textContent = '✓ 已复制';
        setTimeout(() => (b.textContent = old), 1500);
      } catch (e) {
        alert('当前浏览器不允许写入剪贴板，请手动选择复制');
      }
    };

    $('strategy-desc').textContent = E.STRATEGIES[state.strategy].desc;
  }

  /* ---------- 8. 近期开奖 ---------- */
  function renderRecent() {
    $('recent-body').innerHTML = DRAWS.slice(0, 12)
      .map((d) => {
        const main = KEY === 'SSQ' ? d.red : d.front;
        const spec = KEY === 'SSQ' ? [d.blue] : d.back;
        const s = main.reduce((a, b) => a + b, 0);
        const odd = main.filter((n) => n % 2 === 1).length;
        return `<tr>
          <td class="mono">${d.issue}</td>
          <td style="color:var(--text-dim)">${d.date}</td>
          <td>${UI.balls(main, KEY === 'SSQ' ? 'red' : 'orange', 'sm')}
              <span class="ball-sep">+</span>${UI.balls(spec, 'blue', 'sm')}</td>
          <td class="num">${s}</td>
          <td class="num" style="color:var(--text-dim)">${odd}:${main.length - odd}</td>
        </tr>`;
      })
      .join('');
  }

  /* ---------- 汇总渲染 ---------- */
  let cache = null;
  function renderAll() {
    const st = E.analyze(CONF, DRAWS, state.windowSize);
    cache = st;
    renderStats(st);
    renderHeat(st.main, 'heat-main', false);
    renderHeat(st.special, 'heat-special', true);
    renderRank(st);
    renderSumChart(st);
    renderForm(st);
    renderExtra(st);
    generate();
  }

  document.addEventListener('DOMContentLoaded', mount);

  // 供手机版单文件切换页签时调用
  window.LotteryAnalysis = { mount };
})();
