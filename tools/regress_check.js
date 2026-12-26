#!/usr/bin/env node
/**
 * 回归检查：起一个本地静态服务，用 jsdom 真实加载 9 个桌面页 + mobile.html，
 * 验证本轮 4 项改动（OG 图 / 骨架屏 / 资源提示 / method 语义化）没有破坏页面。
 *
 * 用法：node tools/regress_check.js
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { JSDOM, VirtualConsole } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const PAGES = ['index.html', 'ssq.html', 'dlt.html', 'reco.html', 'history.html', 'backtest.html', 'wheel.html', 'track.html', 'method.html'];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
};

let pass = 0, fail = 0;
const bad = [];
function ok(cond, msg) {
  if (cond) pass++;
  else { fail++; bad.push(msg); console.log('   ✘ ' + msg); }
}

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
      const fp = path.join(ROOT, rel);
      if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        res.writeHead(404); res.end('404'); return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
      res.end(fs.readFileSync(fp));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

function run(base, file) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push('jsdomError: ' + (e.message || e)));
  vc.on('error', (...a) => errors.push('console.error: ' + a.join(' ')));

  return new Promise((resolve) => {
    JSDOM.fromURL(`${base}/${file}`, {
      runScripts: 'dangerously',
      resources: 'usable',
      pretendToBeVisual: true,
      virtualConsole: vc,
      beforeParse(win) {
        win.addEventListener('error', (e) => errors.push('window.error: ' + (e.message || e.error)));
      },
    }).then((dom) => {
      setTimeout(() => {
        const d = dom.window.document;
        const head = d.head.innerHTML;
        const raw = fs.readFileSync(path.join(ROOT, file), 'utf8');
        console.log(`\n▶ ${file}`);

        // 1. OG 分享图
        ok(/property="og:image" content="https:\/\/xiaolei2026w\.github\.io\/lottery-lab\/assets\/icons\/og-cover\.png"/.test(head), file + ': 缺 og:image');
        ok(/property="og:image:width" content="1200"/.test(head) && /property="og:image:height" content="630"/.test(head), file + ': 缺 og:image 宽高');
        ok(/property="og:image:alt"/.test(head), file + ': 缺 og:image:alt');
        ok(/name="twitter:card" content="summary_large_image"/.test(head), file + ': twitter:card 未升级');
        ok(/name="twitter:image"/.test(head), file + ': 缺 twitter:image');

        // 2. 骨架屏：源码里有，脚本跑完后已隐藏（淡出后从 DOM 移除）
        ok(raw.includes('class="boot-loader"'), file + ': 源码里没有 loader');
        const loader = d.getElementById('boot-loader');
        ok(!loader || loader.classList.contains('is-done'), file + ': boot-loader 未在 DOMContentLoaded 后隐藏');

        // 3. 资源提示
        ok(/rel="preload" as="script" href="assets\/js\/data\.js\?v=\d+"/.test(raw), file + ': 缺 data.js preload');
        ok(/rel="prefetch" href="[\w.-]+\.html"/.test(raw), file + ': 缺下一页 prefetch');

        // 4. 无障碍基本项
        ok(!!d.querySelector('.skip-link'), file + ': 缺 skip-link');
        ok(!!d.getElementById('main-content'), file + ': 缺 main id');
        ok(d.querySelectorAll('h1').length === 1, file + ': H1 数量不为 1');
        ok(!!d.querySelector('nav[aria-label="主导航"]'), file + ': 缺主导航 nav');
        ok(!!d.querySelector('a[aria-current="page"]'), file + ': 缺 aria-current');

        // 5. method 页语义化
        if (file === 'method.html') {
          ok(!!d.querySelector('nav.toc[aria-label="本页目录"]'), 'method: 目录未改成 nav');
          ok(d.querySelectorAll('section.doc-sec').length === 12, 'method: section 数量 != 12');
          ok(d.querySelectorAll('a.back-toc').length === 12, 'method: 回到目录链接 != 12');
          ok([...d.querySelectorAll('.doc-sec')].every((s) => {
            const id = s.getAttribute('aria-labelledby');
            return id && d.getElementById(id);
          }), 'method: aria-labelledby 指向无效');
          ok([...d.querySelectorAll('.doc-sec h2')].every((h) => h.id), 'method: 存在无 id 的 h2');
          ok([...d.querySelectorAll('.doc-sec h3')].every((h) => h.id), 'method: 存在无 id 的 h3');
        }

        ok(errors.length === 0, file + ': JS 报错 → ' + errors.slice(0, 3).join(' | '));
        dom.window.close();
        resolve();
      }, 500);
    }).catch((e) => { fail++; bad.push(file + ': 加载失败 ' + e.message); console.log('   ✘ 加载失败 ' + e.message); resolve(); });
  });
}

(async () => {
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}`;
  for (const f of PAGES) await run(base, f);

  // mobile.html 单文件检查（资源全内联，直接读源码即可）
  const mhtml = fs.readFileSync(path.join(ROOT, 'mobile.html'), 'utf8');
  console.log('\n▶ mobile.html');
  ok(/property="og:image" content="https:\/\/xiaolei2026w\.github\.io\/lottery-lab\/assets\/icons\/og-cover\.png"/.test(mhtml), 'mobile: 缺 og:image');
  ok(/name="twitter:card" content="summary_large_image"/.test(mhtml), 'mobile: twitter:card 未升级');
  ok(/name="twitter:image"/.test(mhtml), 'mobile: 缺 twitter:image');
  ok(/id="boot-loader"/.test(mhtml), 'mobile: 缺 boot-loader');
  ok(/rel="manifest"/.test(mhtml), 'mobile: 缺 manifest');
  ok((mhtml.match(/role="tab"/g) || []).length === 7, 'mobile: tab 数量 != 7');

  srv.close();
  console.log(`\n==== 通过 ${pass}，失败 ${fail} ====`);
  if (fail) { console.log('失败项：'); bad.forEach((b) => console.log('  - ' + b)); process.exit(1); }
})();
