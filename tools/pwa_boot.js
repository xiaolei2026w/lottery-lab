/* ===========================================================
 *  PWA 启动脚本（内联进 mobile.html）
 *
 *  1. 注册 Service Worker —— 仅在 https / localhost 下，
 *     file:// 打开时浏览器会拒绝注册，这里直接跳过。
 *  2. 监听 beforeinstallprompt，提供「安装到桌面」按钮。
 *  3. 支持 manifest shortcuts 里的 #ssq / #reco 深链。
 * =========================================================== */
(function () {
  'use strict';

  var isSecure = location.protocol === 'https:' ||
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1';

  /* ---------- 1. Service Worker ---------- */
  if ('serviceWorker' in navigator && isSecure) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js', { scope: './' })
        .then(function (reg) {
          // 发现新版本时静默更新，下次打开生效
          reg.addEventListener('updatefound', function () {
            var nw = reg.installing;
            if (!nw) return;
            nw.addEventListener('statechange', function () {
              if (nw.state === 'installed' && navigator.serviceWorker.controller) {
                nw.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });
        })
        .catch(function () { /* 注册失败不影响正常使用 */ });
    });
  }

  /* ---------- 2. 安装提示 ---------- */
  var deferred = null;
  var bar = null;

  function showInstallBar() {
    if (bar || !deferred) return;
    bar = document.createElement('div');
    bar.style.cssText =
      'position:fixed;left:12px;right:12px;bottom:74px;z-index:80;' +
      'display:flex;align-items:center;gap:10px;padding:11px 13px;' +
      'background:rgba(20,28,52,.97);border:1px solid rgba(168,108,255,.4);' +
      'border-radius:13px;box-shadow:0 10px 30px rgba(0,0,0,.5);' +
      'backdrop-filter:blur(14px);font-size:13px;color:#e8ecf6';
    bar.innerHTML =
      '<span style="flex:1;line-height:1.5">装到桌面，像 App 一样打开<br>' +
      '<small style="color:#8b98b4;font-size:11.5px">离线可用 · 不占多少空间</small></span>' +
      '<button id="pwa-install" style="flex:none;padding:8px 14px;border-radius:9px;border:0;' +
      'background:linear-gradient(135deg,#a86cff,#ff6b7a);color:#fff;font-size:13px;' +
      'font-weight:700;font-family:inherit;cursor:pointer">安装</button>' +
      '<button id="pwa-dismiss" style="flex:none;padding:8px 6px;border:0;background:none;' +
      'color:#8b98b4;font-size:18px;line-height:1;cursor:pointer">×</button>';
    document.body.appendChild(bar);

    document.getElementById('pwa-install').onclick = function () {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.then(function () { deferred = null; hideBar(); });
    };
    document.getElementById('pwa-dismiss').onclick = hideBar;
  }

  function hideBar() {
    if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
    bar = null;
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    showInstallBar();
  });

  window.addEventListener('appinstalled', function () {
    deferred = null;
    hideBar();
  });

  /* ---------- 3. 深链：#ssq / #dlt / #reco ... ---------- */
  function applyHash() {
    var h = (location.hash || '').replace(/^#/, '');
    if (!h || !window.MOBILE || typeof window.MOBILE.go !== 'function') return;
    try { window.MOBILE.go(h); } catch (e) { /* 忽略非法页签 */ }
  }

  window.addEventListener('hashchange', applyHash);

  // MOBILE 的 boot 与本脚本的执行顺序取决于 DOM 是否已就绪：
  //   · DOM 未就绪 → MOBILE 走 DOMContentLoaded 分支，会在本脚本之后渲染首页并覆盖我们
  //   · DOM 已就绪 → MOBILE 同步渲染首页，本脚本紧随其后可直接覆盖
  // 所以必须按 readyState 分开处理，保证深链一定赢。
  if (location.hash) {
    if (document.readyState === 'loading') {
      // 在 MOBILE 的 boot 之后执行（两个监听器按注册顺序触发）
      document.addEventListener('DOMContentLoaded', applyHash);
    } else {
      applyHash();
    }
  }
})();
