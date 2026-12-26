#!/usr/bin/env node
/**
 * 手机端单文件打包脚本
 *
 * 把核心页面（首页 / 双色球 / 大乐透 / 历史 / 回测）连同 CSS、JS、数据
 * 全部内联进一个 mobile.html。生成后是单个文件，发到手机即可离线打开。
 *
 * 用法：node tools/build_mobile.js
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'mobile.html');

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// ---------- 1. 读取资源 ----------
const css = read('assets/css/style.css');
const dataJs = read('assets/js/data.js');
const engineJs = read('assets/js/engine.js');
const trackJs = read('assets/js/track.js');
const backtestJs = read('assets/js/backtest.js');
const wheelJs = read('assets/js/wheel.js');
const commonJs = read('assets/js/common.js');
const analysisJs = read('assets/js/analysis.js');
const appJs = read('tools/mobile_app.js');
const recoDataJs = fs.existsSync(path.join(ROOT, 'assets/js/reco-data.js')) ? read('assets/js/reco-data.js') : 'window.RECO_DATA={records:[]};';
const recoUiJs = read('assets/js/reco-ui.js');
const pwaJs = read('tools/pwa_boot.js');

// ---------- 2. 手机端样式覆盖 ----------
const mobileCss = `
/* ===== 手机端适配 ===== */
@media (max-width: 640px) {
  body { font-size: 14px; }
  .wrap { padding: 0 14px; }
  .page-hd { padding: 20px 0 14px; }
  .page-hd h1 { font-size: 21px; }
  .page-hd .lead { font-size: 13px; }
  .card-hd { padding: 12px 14px; }
  .card-hd h3 { font-size: 13.5px; }
  .card-bd { padding: 13px; }
  .stat-grid { grid-template-columns: 1fr 1fr !important; gap: 9px; }
  .stat { padding: 11px 12px; }
  .stat .k { font-size: 11px; }
  .stat .v { font-size: 18px; }
  .ball { width: 32px; height: 32px; font-size: 13.5px; }
  .ball.lg { width: 40px; height: 40px; font-size: 16px; }
  .ball.sm { width: 26px; height: 26px; font-size: 11.5px; }
  .balls { gap: 5px; }
  .grid.g2, .grid.g3, .grid.g-2-1, .grid.g-1-2 { grid-template-columns: 1fr !important; }
  table { font-size: 12px; }
  thead th, tbody td { padding: 7px 6px; }
  .heat { grid-template-columns: repeat(auto-fill, minmax(30px, 1fr)); gap: 4px; }
  .heat i { height: 29px; font-size: 11.5px; border-radius: 6px; }
  .ctrl { grid-template-columns: 1fr 1fr !important; }
  .ctrl .actions { grid-column: 1 / -1; }
  .ctrl .actions .btn { flex: 1; }
  .res-row { grid-template-columns: 24px 1fr; gap: 7px; padding: 9px 0; }
  .res-row .res-score { grid-column: 2; text-align: left; padding-top: 3px; }
  .bar-row { grid-template-columns: 40px 1fr 48px; font-size: 12px; }
  footer { display: none; }
  .verdict { flex-direction: column; gap: 7px; padding: 12px 13px; font-size: 12.5px; }
  .formula { font-size: 11px; padding: 10px 11px; }
}
@media (hover: none) {
  .ball:hover, .heat i:hover, .lc:hover { transform: none; }
  .btn { min-height: 38px; }
  .pick { min-height: 40px; }
}
.tabbar a { -webkit-tap-highlight-color: transparent; }
`;

// ---------- 3. 组装 HTML ----------
const TAB = (id, label) =>
  `<a data-tab="${id}" role="tab" tabindex="0" aria-label="${label}" onclick="MOBILE.go('${id}')" style="flex:1;text-align:center;padding:10px 0 8px;font-size:10.5px;color:#8b98b4;cursor:pointer;line-height:1.4">${label}</a>`;

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="theme-color" content="#070b16">
<title>走势研习社 · 手机版</title>
<meta name="description" content="走势研习社手机版：双色球与大乐透历史走势、遗漏、和值统计，AI 推荐战绩与回测记录，支持离线使用。">
<link rel="canonical" href="https://xiaolei2026w.github.io/lottery-lab/mobile.html">
<meta property="og:type" content="website">
<meta property="og:site_name" content="走势研习社">
<meta property="og:locale" content="zh_CN">
<meta property="og:title" content="走势研习社 · 手机版">
<meta property="og:description" content="走势研习社手机版：双色球与大乐透历史走势、遗漏、和值统计，AI 推荐战绩与回测记录，支持离线使用。">
<meta property="og:url" content="https://xiaolei2026w.github.io/lottery-lab/mobile.html">
<meta property="og:image" content="https://xiaolei2026w.github.io/lottery-lab/assets/icons/og-cover.png">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="走势研习社：把每一期开奖拆成可验证的数字">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="走势研习社 · 手机版">
<meta name="twitter:description" content="走势研习社手机版：双色球与大乐透历史走势、遗漏、和值统计，AI 推荐战绩与回测记录，支持离线使用。">
<meta name="twitter:image" content="https://xiaolei2026w.github.io/lottery-lab/assets/icons/og-cover.png">
<meta name="twitter:image:alt" content="走势研习社：把每一期开奖拆成可验证的数字">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" sizes="64x64" href="assets/icons/favicon.png">
<link rel="icon" href="assets/icons/favicon.ico" sizes="any">
<link rel="apple-touch-icon" sizes="180x180" href="assets/icons/apple-touch-icon.png">
<meta name="apple-mobile-web-app-title" content="走势研习社">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="apple-touch-startup-image" href="assets/icons/splash.png">
<style>${css}${mobileCss}</style>
</head>
<body>
<a class="skip-link" href="#app">跳到主要内容</a>
<div class="boot-loader" id="boot-loader" role="status" aria-live="polite">
  <div class="boot-ring" aria-hidden="true"></div>
  <div class="boot-text">正在加载数据…</div>
  <div class="boot-bars" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="boot-sub">数据已内联在本文件里，加载完成后可完全离线使用</div>
</div>
<script>
(function () {
  var el = document.getElementById('boot-loader');
  if (!el) return;
  function hide() {
    el.classList.add('is-done');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 400);
  }
  // 手机版数据全部内联，DOM 就绪后再多等一帧，等 MOBILE.boot() 把首页渲染出来
  function later() { setTimeout(hide, 60); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', later);
  else later();
})();
</script>

<header class="topbar">
  <div class="wrap">
    <a class="logo" href="#" onclick="MOBILE.go('home');return false;" aria-label="走势研习社 首页">
      <span class="dot" aria-hidden="true">◈</span>
      <span>走势研习社<small>LOTTERY LAB</small></span>
    </a>
    <div class="spacer"></div>
    <span class="badge-live"><i aria-hidden="true"></i>离线可用</span>
  </div>
</header>

<main class="wrap" id="app" style="padding-bottom:70px" tabindex="-1"></main>

<nav class="tabbar" style="position:fixed;bottom:0;left:0;right:0;z-index:60;background:rgba(7,11,22,.97);backdrop-filter:blur(16px);border-top:1px solid rgba(255,255,255,.08);padding-bottom:env(safe-area-inset-bottom)">
  <div class="wrap" style="display:flex;padding:0 4px">
    ${TAB('home', '首页')}
    ${TAB('ssq', '双色球')}
    ${TAB('dlt', '大乐透')}
    ${TAB('reco', '推荐')}
    ${TAB('history', '历史')}
    ${TAB('backtest', '回测')}
    ${TAB('mypicks', '购买')}
  </div>
</nav>

<script>${dataJs}</script>
<script>${engineJs}</script>
<script>${trackJs}</script>
<script>${backtestJs}</script>
<script>${wheelJs}</script>
<script>${commonJs}</script>
<script>UI.init = function () {}; /* 手机版不插入桌面顶栏/页脚 */</script>
<script>${analysisJs}</script>
<script>${recoDataJs}</script>
<script>${recoUiJs}</script>
<script>${appJs}</script>
<script>${pwaJs}</script>
</body>
</html>`;

fs.writeFileSync(OUT, html, 'utf8');

// ---- 同步 Service Worker 缓存版本（每次打包都变，强制淘汰旧缓存）----
const SW = path.join(ROOT, 'sw.js');
if (fs.existsSync(SW)) {
  const ver = String(Date.now()).slice(-10);
  // 用正则匹配，无论当前是占位符还是上一轮写入的数字都能正确覆盖
  const sw = fs.readFileSync(SW, 'utf8')
    .replace(/const SW_VERSION = '[^']*';/, "const SW_VERSION = '" + ver + "';");
  fs.writeFileSync(SW, sw, 'utf8');
  console.log(`✔ Service Worker 缓存版本 → ${ver}`);
}

const kb = (fs.statSync(OUT).size / 1024).toFixed(0);
console.log(`✔ 已生成 ${OUT}`);
console.log(`  文件大小：${kb} KB`);
console.log('  发到手机后用浏览器打开即可离线使用');
