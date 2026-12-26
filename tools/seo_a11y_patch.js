#!/usr/bin/env node
/**
 * 一次性 SEO + 无障碍批量补丁（幂等，可重复运行）
 *
 * 做什么：
 *   1. 给每个页面 <head> 补：meta description、canonical、OG/Twitter、favicon、theme-color、JSON-LD
 *   2. 给 <body> 后补「跳到主要内容」链接（键盘无障碍）
 *   3. 给所有 <select>/<input> 的 <label> 关联 for= 与 id
 *   4. history.html 的 .tab 改成 <button>（键盘可用）+ role=tablist
 *   5. 表格 <th> 补 scope="col"
 *   6. 纯装饰 emoji 补 aria-hidden="true"
 *   7. 生成 robots.txt 与 sitemap.xml
 *
 * 用法：node tools/seo_a11y_patch.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://xiaolei2026w.github.io/lottery-lab/';

const PAGES = {
  'index.html': {
    desc: '走势研习社：双色球与大乐透历史开奖数据的频次、遗漏、和值、区间分布统计与算法选号演示，纯统计工具，不承诺中奖。',
    priority: '1.0',
  },
  'ssq.html': {
    desc: '双色球走势分析：红球频次热力图、遗漏排行、和值走势、三区与奇偶分布，支持四种加权策略生成参考号码与冷门度评分。',
    priority: '0.9',
  },
  'dlt.html': {
    desc: '大乐透走势分析：前区后区频次热力图、遗漏排行、和值走势、区间分布，支持四种加权策略生成参考号码与冷门度评分。',
    priority: '0.9',
  },
  'reco.html': {
    desc: 'AI 推荐战绩：每期开奖前用统计引擎各出均衡、冷号、热号三注，开奖后自动结算，全部历史推荐如实展示。',
    priority: '0.9',
  },
  'history.html': {
    desc: '双色球、大乐透全部历史开奖数据查询：按期号搜索、按和值排序、分页浏览，覆盖双色球 2003 年至今、大乐透 2007 年至今。',
    priority: '0.8',
  },
  'backtest.html': {
    desc: '策略回测：严格前向回测检验四种选号策略，并与随机基准对照，输出 ROI、累计盈亏曲线与各奖级命中数。',
    priority: '0.8',
  },
  'wheel.html': {
    desc: '组合覆盖设计（缩水）：用最少的注数保证号码池中命中 t 个开奖号时至少中 t 个，组合数学 covering design 的实用工具。',
    priority: '0.7',
  },
  'track.html': {
    desc: '我的回测记录：每次生成的号码自动记录在本机浏览器，开奖后按官方奖级规则自动比对命中与投入产出。',
    priority: '0.5',
  },
  'method.html': {
    desc: '算法说明：走势研习社的全部统计口径、权重公式、冷门度评分与覆盖设计算法，参数公开、结果可复现。',
    priority: '0.6',
  },
};

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function headExtras(file, info) {
  const url = SITE + (file === 'index.html' ? '' : file);
  return `
<meta name="description" content="${esc(info.desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="走势研习社">
<meta property="og:locale" content="zh_CN">
<meta property="og:title" content="__TITLE__">
<meta property="og:description" content="${esc(info.desc)}">
<meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="__TITLE__">
<meta name="twitter:description" content="${esc(info.desc)}">
<link rel="icon" href="assets/icons/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="192x192" href="assets/icons/icon-192.png">
<link rel="apple-touch-icon" href="assets/icons/apple-touch-icon.png">
<meta name="theme-color" content="#070b16">
`;
}

const LD_JSON = `
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"WebSite","name":"走势研习社","alternateName":"Lottery Lab","url":"${SITE}","inLanguage":"zh-CN","description":"双色球与大乐透历史开奖数据的统计分析与算法选号演示，纯统计工具，不承诺中奖。","isAccessibleForFree":true}
</script>`;

/* ---------- 1. head 补充 ---------- */
function patchHead(html, file, info) {
  // 逐项补：某个页面可能原本就有 description，不能整块跳过
  const titleM = html.match(/<title>([\s\S]*?)<\/title>/);
  const title = titleM ? titleM[1] : '走势研习社';
  const url = SITE + (file === 'index.html' ? '' : file);
  const add = (tag) => {
    if (html.includes(tag.split('"')[0] + tag.split('"')[1] + '"' + tag.split('"')[2])) return;
    html = html.replace(/(<title>[\s\S]*?<\/title>)/, `$1\n${tag}`);
  };

  if (!html.includes('name="description"')) add(`<meta name="description" content="${esc(info.desc)}">`);
  if (!html.includes('rel="canonical"')) add(`<link rel="canonical" href="${url}">`);
  if (!html.includes('property="og:title"')) {
    add(`<meta property="og:type" content="website">\n<meta property="og:site_name" content="走势研习社">\n<meta property="og:locale" content="zh_CN">\n<meta property="og:title" content="${esc(title)}">\n<meta property="og:description" content="${esc(info.desc)}">\n<meta property="og:url" content="${url}">\n<meta name="twitter:card" content="summary">\n<meta name="twitter:title" content="${esc(title)}">\n<meta name="twitter:description" content="${esc(info.desc)}">`);
  }
  if (!html.includes('favicon.ico')) {
    add(`<link rel="icon" href="assets/icons/favicon.ico" sizes="any">\n<link rel="icon" type="image/png" sizes="192x192" href="assets/icons/icon-192.png">\n<link rel="apple-touch-icon" href="assets/icons/apple-touch-icon.png">`);
  }
  if (!html.includes('name="theme-color"')) add(`<meta name="theme-color" content="#070b16">`);
  if (file === 'index.html' && !html.includes('application/ld+json')) html = html.replace('</head>', `${LD_JSON}\n</head>`);
  return html;
}

/* ---------- 2. 跳到主要内容链接 ---------- */
function patchSkipLink(html) {
  if (html.includes('class="skip-link"')) return html;
  return html.replace(
    /<body([^>]*)>\s*/,
    (m, attrs) => `<body${attrs}>\n<a class="skip-link" href="#main-content">跳到主要内容</a>\n`
  );
}

/* ---------- 3. main 加 id ---------- */
function patchMainId(html) {
  if (html.includes('id="main-content"')) return html;
  return html.replace(/<main class="wrap"/, '<main class="wrap" id="main-content"');
}

/* ---------- 4. label for 关联 ---------- */
function patchLabels(html) {
  // 找到每个 <label>...</label>，再看它后面紧邻的控件标签里有没有 id，有就补 for=
  return html.replace(/<label([^>]*)>([\s\S]*?)<\/label>/g, (whole, attrs, text, offset, str) => {
    if (attrs.includes('for=')) return whole; // 已关联
    // 取 label 结束后紧跟的第一个标签
    const after = str.slice(offset + whole.length);
    const m = after.match(/^\s*<(select|input|textarea)\b([^>]*)>/i);
    if (!m) return whole;
    const idm = m[2].match(/\bid="([^"]+)"/);
    if (!idm) return whole;
    return `<label${attrs} for="${idm[1]}">${text}</label>`;
  });
}

/* ---------- 5. history 页 .tab 改 button ---------- */
function patchTabs(html) {
  if (!html.includes('<div class="tabs">')) return html;
  html = html.replace(/<div class="tabs">/, '<div class="tabs" role="tablist" aria-label="选择玩法">');
  html = html.replace(/<div class="tab on" data-key="SSQ">双色球<\/div>/, '<button type="button" class="tab on" data-key="SSQ" role="tab" aria-selected="true">双色球</button>');
  html = html.replace(/<div class="tab" data-key="DLT">大乐透<\/div>/, '<button type="button" class="tab" data-key="DLT" role="tab" aria-selected="false">大乐透</button>');
  return html;
}

/* ---------- 6. th scope ---------- */
function patchTh(html) {
  return html.replace(/<th(?![^>]*scope=)([^>]*)>/g, '<th scope="col"$1>');
}

/* ---------- 7. 装饰 emoji aria-hidden ----------
 * 只处理纯图标容器 class="ic"（里面只有 emoji，没有文字）；
 * class="eyebrow" 里带真实文案，不能整块 aria-hidden。
 */
function patchEmoji(html) {
  return html.replace(/<(span|div) class="ic"([^>]*)>/g, (m, tag, rest) => {
    if (m.includes('aria-hidden')) return m;
    return `<${tag} class="ic"${rest} aria-hidden="true">`;
  });
}

/* ---------- 执行 ---------- */
let changed = 0;
for (const file of Object.keys(PAGES)) {
  const p = path.join(ROOT, file);
  if (!fs.existsSync(p)) continue;
  let html = fs.readFileSync(p, 'utf8');
  const before = html;

  html = patchHead(html, file, PAGES[file]);
  html = patchSkipLink(html);
  html = patchMainId(html);
  html = patchLabels(html);
  html = patchTabs(html);
  html = patchTh(html);
  html = patchEmoji(html);

  if (html !== before) {
    fs.writeFileSync(p, html, 'utf8');
    changed++;
    console.log('✔ ' + file);
  }
}

/* ---------- robots.txt ---------- */
const robots = `User-agent: *
Allow: /
Sitemap: ${SITE}sitemap.xml
`;
fs.writeFileSync(path.join(ROOT, 'robots.txt'), robots, 'utf8');
console.log('✔ robots.txt');

/* ---------- sitemap.xml ---------- */
const today = new Date().toISOString().slice(0, 10);
const SITEMAP_EXTRA = [
  { file: 'mobile.html', priority: '0.6' },
];
const urls = Object.entries(PAGES)
  .concat(SITEMAP_EXTRA.map((x) => [x.file, x]))
  .map(([file, info]) => {
    const loc = SITE + (file === 'index.html' ? '' : file);
    return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${file === 'index.html' ? 'daily' : 'weekly'}</changefreq>\n    <priority>${info.priority}</priority>\n  </url>`;
  })
  .join('\n');
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap, 'utf8');
console.log('✔ sitemap.xml');

console.log(`\n完成：改动 ${changed} 个页面`);
