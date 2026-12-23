// 一键分享：本地起静态服务器 + 通过 SSH 隧道（serveo / localhost.run）拿到可分享的 HTTPS 链接
// 用法: node tools/share_temp.js  (可选 --open 打开浏览器)
// 依赖: node（内置）、系统 ssh（Windows 10+ 自带）
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn, execFile } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const PORT = 8787;
const OUT_FILE = path.join(__dirname, '..', 'share_url.txt');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon',
  '.zip': 'application/zip'
};

function startServer(cb) {
  const srv = http.createServer((req, res) => {
    try {
      let p = decodeURIComponent((req.url || '/').split('?')[0]);
      if (p === '/') p = '/index.html';
      let full = path.normalize(path.join(ROOT, p));
      if (!full.toLowerCase().startsWith(ROOT.toLowerCase())) { res.writeHead(403); res.end('403'); return; }
      if (fs.existsSync(full) && fs.statSync(full).isDirectory()) full = path.join(full, 'index.html');
      if (!fs.existsSync(full)) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('404 ' + p); return; }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      fs.createReadStream(full).pipe(res);
    } catch (e) {
      res.writeHead(500); res.end('500');
    }
  });
  srv.on('error', (e) => {
    if (e.code === 'EADDRINUSE') { console.log('本地服务已在运行(8787)'); cb(null); }
    else { console.log('本地服务启动失败: ' + e.message); cb(e); }
  });
  srv.listen(PORT, '127.0.0.1', () => cb(srv));
}

function tunnel(host, user, pattern, timeoutMs) {
  return new Promise((resolve) => {
    const ssh = spawn('ssh', [
      '-o', 'StrictHostKeyChecking=no',
      '-o', 'UserKnownHostsFile=/dev/null',
      '-o', 'ConnectTimeout=15',
      '-o', 'ServerAliveInterval=20',
      '-o', 'ServerAliveCountMax=3',
      '-o', 'BatchMode=yes',
      '-R', '80:127.0.0.1:' + PORT,
      user + '@' + host
    ], { windowsHide: true, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });

    let url = null;
    let buf = '';
    const timer = setTimeout(() => { if (!url) resolve(null); }, timeoutMs);

    const onData = (d) => {
      buf += d.toString();
      const m = buf.match(pattern);
      if (m && !url) {
        url = m[0];
        clearTimeout(timer);
        ssh.unref();
        resolve(url);
      }
    };
    ssh.stdout.on('data', onData);
    ssh.stderr.on('data', onData);
    ssh.on('exit', () => { if (!url) { clearTimeout(timer); resolve(null); } });
    ssh.on('error', () => { if (!url) { clearTimeout(timer); resolve(null); } });
  });
}

(async () => {
  console.log('彩票预测站 · 临时分享');
  console.log('站点目录: ' + ROOT);
  startServer(async (err) => {
    if (err) process.exit(1);
    console.log('本地服务: http://127.0.0.1:' + PORT);
    console.log('正在建立外网隧道（serveo）...');
    let url = await tunnel('serveo.net', 'serveo.net', /https:\/\/[a-z0-9.-]*serveousercontent\.com/, 25000);
    if (!url) {
      console.log('serveo 没连上，换 localhost.run ...');
      url = await tunnel('localhost.run', 'nokey', /https:\/\/[a-z0-9]+\.app\.lhr\.life/, 25000);
    }
    if (!url) { console.log('没拿到外网地址，请检查网络后重试。'); process.exit(1); }
    fs.writeFileSync(OUT_FILE, url, 'utf8');
    console.log('');
    console.log('分享链接: ' + url);
    console.log('（电脑开着、这个窗口不关，链接就一直有效；重启后链接会变）');
    console.log('已保存到: ' + OUT_FILE);
    try { execFile('cmd', ['/c', 'clip'], { input: url }); } catch (e) {}
    if (process.argv.includes('--open')) {
      try { execFile('cmd', ['/c', 'start', url]); } catch (e) {}
    }
  });
})();
