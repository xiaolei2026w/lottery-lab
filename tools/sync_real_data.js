#!/usr/bin/env node
/**
 * 真实开奖数据同步脚本
 * 数据源：http://data.17500.cn/ssq_asc.txt  和  http://data.17500.cn/dlt_asc.txt
 * 输出：assets/js/data.js（覆盖 window.LOTTERY_DATA）
 *
 * 用法：
 *   node tools/sync_real_data.js
 *   node tools/sync_real_data.js --keep 500      # 只保留最近 500 期
 *   node tools/sync_real_data.js --ssq a.txt --dlt b.txt   # 用本地已下载的原始文件
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'js', 'data.js');
const CACHE_DIR = path.join(__dirname, '.cache');

const SSQ_URL = 'http://data.17500.cn/ssq_asc.txt';
const DLT_URL = 'http://data.17500.cn/dlt_asc.txt';

function parseArgs(argv) {
  const opts = { keep: 0, ssq: null, dlt: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--keep') opts.keep = parseInt(argv[++i], 10) || 0;
    else if (a === '--ssq') opts.ssq = argv[++i];
    else if (a === '--dlt') opts.dlt = argv[++i];
  }
  return opts;
}

function fetchText(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    const req = lib.get(
      url,
      { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, timeout: 60000 },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      }
    );
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

/** 双色球行：issue date r1..r6 blue ...rest */
function parseSsq(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const f = line.trim().split(/\s+/);
    if (f.length < 9) continue;
    if (!/^\d{5,8}$/.test(f[0])) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f[1])) continue;
    const red = [f[2], f[3], f[4], f[5], f[6], f[7]].map(Number);
    const blue = Number(f[8]);
    if (red.some((n) => !Number.isInteger(n) || n < 1 || n > 33)) continue;
    if (!Number.isInteger(blue) || blue < 1 || blue > 16) continue;
    out.push({ issue: f[0], date: f[1], red: red.slice().sort((a, b) => a - b), blue });
  }
  return out;
}

/** 大乐透行：issue date f1..f5 b1 b2 ...rest，issue 可能为 26140 形式 */
function parseDlt(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const f = line.trim().split(/\s+/);
    if (f.length < 9) continue;
    if (!/^\d{4,8}$/.test(f[0])) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f[1])) continue;
    const front = [f[2], f[3], f[4], f[5], f[6]].map(Number);
    const back = [f[7], f[8]].map(Number);
    if (front.some((n) => !Number.isInteger(n) || n < 1 || n > 35)) continue;
    if (back.some((n) => !Number.isInteger(n) || n < 1 || n > 12)) continue;
    let issue = f[0];
    if (issue.length === 5) issue = '20' + issue; // 26140 -> 2026140
    out.push({
      issue,
      date: f[1],
      front: front.slice().sort((a, b) => a - b),
      back: back.slice().sort((a, b) => a - b),
    });
  }
  return out;
}

/** 去重 + 按日期倒序（索引 0 为最新一期） */
function normalize(list) {
  const map = new Map();
  for (const d of list) if (!map.has(d.issue)) map.set(d.issue, d);
  return Array.from(map.values()).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

function main() {
  const opts = parseArgs(process.argv);
  fs.mkdirSync(CACHE_DIR, { recursive: true });

  (async () => {
    let ssqText, dltText;

    if (opts.ssq) {
      ssqText = fs.readFileSync(opts.ssq, 'utf8');
    } else {
      console.log('正在下载双色球数据…');
      ssqText = await fetchText(SSQ_URL);
      fs.writeFileSync(path.join(CACHE_DIR, 'ssq_raw.txt'), ssqText);
    }

    if (opts.dlt) {
      dltText = fs.readFileSync(opts.dlt, 'utf8');
    } else {
      console.log('正在下载大乐透数据…');
      dltText = await fetchText(DLT_URL);
      fs.writeFileSync(path.join(CACHE_DIR, 'dlt_raw.txt'), dltText);
    }

    let ssq = normalize(parseSsq(ssqText));
    let dlt = normalize(parseDlt(dltText));

    if (opts.keep > 0) {
      ssq = ssq.slice(0, opts.keep);
      dlt = dlt.slice(0, opts.keep);
    }

    const payload = {
      SSQ: ssq,
      DLT: dlt,
    };

    const header = `/* 真实开奖数据（来源：data.17500.cn 公开数据，抓取时间 ${new Date().toISOString()}）
 * 由 tools/sync_real_data.js 自动生成，请勿手工编辑。
 * SSQ: { issue, date, red:[6], blue:1 }
 * DLT: { issue, date, front:[5], back:[2] }
 * 数组按日期倒序，索引 0 为最新一期。
 */
window.LOTTERY_DATA = `;

    fs.writeFileSync(OUT, header + JSON.stringify(payload) + ';\n', 'utf8');

    console.log(`✔ 已写入 ${OUT}`);
    console.log(`  双色球 ${ssq.length} 期，最新：${ssq[0].issue} ${ssq[0].date}`);
    console.log(`  大乐透 ${dlt.length} 期，最新：${dlt[0].issue} ${dlt[0].date}`);

    bumpAssetVersion();
  })().catch((e) => {
    console.error('✘ 同步失败：' + e.message);
    process.exit(1);
  });
}

/** 给所有 HTML 的资源引用刷新版本号，强制浏览器重新加载（避免读到旧缓存） */
function bumpAssetVersion() {
  const ver = String(Date.now()).slice(-10);
  const htmlFiles = ['index.html', 'ssq.html', 'dlt.html', 'history.html', 'track.html', 'method.html', 'backtest.html', 'wheel.html', 'reco.html'];
  let changed = 0;
  for (const name of htmlFiles) {
    const p = path.join(ROOT, name);
    if (!fs.existsSync(p)) continue;
    const before = fs.readFileSync(p, 'utf8');
    const after = before.replace(/(assets\/(?:js|css)\/[\w.-]+)(\?v=\d+)?(["'])/g, `$1?v=${ver}$3`);
    if (after !== before) {
      fs.writeFileSync(p, after, 'utf8');
      changed++;
    }
  }
  console.log(`  ✔ 已刷新 ${changed} 个页面的资源版本号 v=${ver}`);

  // 先给「下一期」自动生成 AI 推荐（幂等：已有就不重复生成）
  try {
    const autoGen = path.join(__dirname, 'reco_gen.js');
    if (fs.existsSync(autoGen)) require('child_process').execFileSync(process.execPath, [autoGen], { stdio: 'inherit' });
  } catch (e) {
    console.log('  ⚠ 下一期推荐生成跳过：' + e.message);
  }

  // 同步刷新 AI 推荐页的数据文件（开奖后自动结算展示）
  try {
    const recoGen = path.join(__dirname, 'build_reco_data.js');
    if (fs.existsSync(recoGen)) require('child_process').execFileSync(process.execPath, [recoGen], { stdio: 'inherit' });
  } catch (e) {
    console.log('  ⚠ 推荐数据刷新跳过：' + e.message);
  }

  // 顺带重新打包手机版（mobile.html），避免桌面数据更新了、手机版还停在旧数据
  try {
    const mobileGen = path.join(__dirname, 'build_mobile.js');
    if (fs.existsSync(mobileGen)) require('child_process').execFileSync(process.execPath, [mobileGen], { stdio: 'inherit' });
  } catch (e) {
    console.log('  ⚠ 手机版重打包跳过：' + e.message);
  }

  // 同步后自动提交并推送到 GitHub（线上网址 https://xiaolei2026w.github.io/lottery-lab/ 随之更新）
  gitAutoPush();
}

/** 找到 git.exe：计划任务环境里 PATH 可能不含 git，按常见位置兜底 */
function findGit() {
  const cands = [
    process.env.CLAW_GIT_PATH,
    'C:\\Users\\Administrator\\AppData\\Roaming\\xiaoyiwork\\runtime\\git-win\\cmd\\git.exe',
    'C:\\Users\\Administrator\\AppData\\Roaming\\xiaoyiwork\\runtime\\git-win\\mingw64\\bin\\git.exe',
    'C:\\Program Files\\Git\\cmd\\git.exe',
  ].filter(Boolean);
  for (const c of cands) if (fs.existsSync(c)) return c;
  return 'git';
}

/** 有改动就 commit + push；没配好远程或没网时只提示、不报错 */
function gitAutoPush() {
  try {
    const cp = require('child_process');
    const git = findGit();
    const env = Object.assign({}, process.env, { GCM_INTERACTIVE: 'never', GIT_TERMINAL_PROMPT: '0' });
    const run = (args) => cp.execFileSync(git, args, { cwd: ROOT, env, stdio: 'pipe' }).toString().trim();
    if (!fs.existsSync(path.join(ROOT, '.git'))) return;
    const status = run(['status', '--porcelain']);
    if (!status) { console.log('  ✔ GitHub 无需更新（没有改动）'); return; }
    run(['add', '-A']);
    const stamp = new Date().toLocaleString('zh-CN', { hour12: false });
    run(['commit', '-m', 'data update ' + stamp]);
    run(['push', 'origin', 'main']);
    console.log('  ✔ 已推送到 GitHub：https://xiaolei2026w.github.io/lottery-lab/');
  } catch (e) {
    const msg = (e.stderr ? e.stderr.toString() : '') || e.message || String(e);
    console.log('  ⚠ GitHub 自动推送跳过：' + msg.split('\n')[0]);
  }
}

main();
