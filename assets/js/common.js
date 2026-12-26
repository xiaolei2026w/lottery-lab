/* =====================================================
 *  公共 UI 组件：顶栏、页脚、号码球、格式化
 * ===================================================== */
(function () {
  'use strict';

  const E = window.LotteryEngine;
  const DATA = window.LOTTERY_DATA || { SSQ: [], DLT: [] };

  const NAV = [
    { href: 'index.html', text: '首页' },
    { href: 'ssq.html', text: '双色球' },
    { href: 'dlt.html', text: '大乐透' },
    { href: 'reco.html', text: 'AI 推荐' },
    { href: 'history.html', text: '历史开奖' },
    { href: 'backtest.html', text: '策略回测' },
    { href: 'wheel.html', text: '覆盖设计' },
    { href: 'track.html', text: '我的记录' },
    { href: 'method.html', text: '算法说明' },
  ];

  function currentPage() {
    const p = location.pathname.split('/').pop();
    return p && p.length ? p : 'index.html';
  }

  function renderTopbar() {
    const cur = currentPage();
    const html = `
      <header class="topbar">
        <div class="wrap">
          <a class="logo" href="index.html" aria-label="走势研习社 首页">
            <span class="dot" aria-hidden="true">◈</span>
            <span>走势研习社<small>LOTTERY LAB</small></span>
          </a>
          <nav class="nav" aria-label="主导航">
            ${NAV.map((n) => {
              const on = n.href === cur;
              return `<a href="${n.href}" class="${on ? 'on' : ''}"${on ? ' aria-current="page"' : ''}>${n.text}</a>`;
            }).join('')}
          </nav>
          <div class="spacer"></div>
          <span class="badge-live"><i aria-hidden="true"></i>数据已更新</span>
        </div>
      </header>`;
    document.body.insertAdjacentHTML('afterbegin', html);
  }

  function renderFooter() {
    document.body.insertAdjacentHTML('beforeend', `
      <footer>
        <div class="wrap">
          <div>© 2026 走势研习社 · 本工具仅用于历史数据的统计展示与算法演示</div>
          <div>
            <a href="method.html">算法说明</a> ·
            <a href="history.html">历史开奖</a> ·
            <a href="backtest.html">策略回测</a> ·
            <a href="track.html">我的记录</a>
          </div>
        </div>
      </footer>`);
  }

  /* ---------- 号码球 ---------- */
  function balls(nums, cls, size) {
    return nums.map((n) => `<span class="ball ${cls} ${size || ''}">${pad2(n)}</span>`).join('');
  }

  function drawBalls(conf, draw, size) {
    if (!draw) return '';
    if (conf.key === 'SSQ') {
      return balls(draw.red, 'red', size) + '<span class="ball-sep">+</span>' + balls([draw.blue], 'blue', size);
    }
    return balls(draw.front, 'orange', size) + '<span class="ball-sep">+</span>' + balls(draw.back, 'blue', size);
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  /* ---------- 数字格式化 ---------- */
  function fmt(n, d) {
    const v = Number(n);
    if (!isFinite(v)) return '-';
    return d ? v.toFixed(d) : String(Math.round(v));
  }

  function pct(v, d) { return (v * 100).toFixed(d === undefined ? 1 : d) + '%'; }

  /* ---------- 数据访问 ---------- */
  function getDraws(key) { return DATA[key] || []; }

  function latestDate(key) {
    const d = getDraws(key)[0];
    return d ? d.date : '-';
  }

  window.UI = {
    NAV, balls, drawBalls, pad2, fmt, pct, getDraws, latestDate,
    init() { renderTopbar(); renderFooter(); },
  };
})();
