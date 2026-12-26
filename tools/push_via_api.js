#!/usr/bin/env node
/**
 * 通过 GitHub REST API 推送提交（github.com:443 被墙、git push 连不上时的备用通道）
 *
 * 原理：git push 走 https://github.com 的 git-receive-pack，而 api.github.com
 * 在同样网络下通常仍可达。GitHub 的 Git Data API 可以创建 blob → tree → commit → 更新 ref。
 *
 * 用法：
 *   node tools/push_via_api.js            # 把本地 HEAD 推到 origin/main（必要时 force）
 *   node tools/push_via_api.js --dry      # 只比对，不写入
 *
 * 关键实现细节（踩过的坑）：
 *   1. 文件内容必须从 Git 对象库取（git cat-file blob <sha>），不能读工作区文件，
 *      否则 Windows 的 CRLF 会让远端 blob 与本地不一致。
 *   2. 路径必须用 `git ls-tree -z` / `git diff -z` 取，不能用默认输出：
 *      git 默认会把非 ASCII 路径转义成 "\344\270\200..." 并加引号，
 *      直接当路径上传会在远端生成一批乱码重复文件。
 *   3. 提交对象的 author/committer 由 API 按 token 账号填写，本地用
 *      `git hash-object -t commit -w --stdin` 重建同一个对象，两边 SHA 才能一致。
 */
const { execFileSync } = require('child_process');
const path = require('path');
const https = require('https');

const ROOT = path.resolve(__dirname, '..');
const GIT = 'C:/Users/Administrator/AppData/Roaming/xiaoyiwork/runtime/git-win/cmd/git.exe';
const OWNER = 'xiaolei2026w';
const REPO = 'lottery-lab';
const BRANCH = 'main';
const DRY = process.argv.includes('--dry');

const git = (args, opts = {}) =>
  execFileSync(GIT, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });

function getToken() {
  const out = git(['credential', 'fill'], {
    input: 'protocol=https\nhost=github.com\n\n',
    env: { ...process.env, GCM_INTERACTIVE: 'never' },
  });
  const line = out.split(/\r?\n/).find((l) => l.startsWith('password='));
  if (!line) throw new Error('取不到 GitHub 凭据（Windows 凭据管理器里没有）');
  return line.slice('password='.length);
}

function api(method, urlPath, body, token) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = https.request(
      {
        host: 'api.github.com',
        path: '/repos/' + OWNER + '/' + REPO + urlPath,
        method,
        headers: {
          Authorization: 'Bearer ' + token,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'lottery-lab-push',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}),
        },
      },
      (res) => {
        let buf = '';
        res.on('data', (c) => (buf += c));
        res.on('end', () => {
          let json = null;
          try { json = buf ? JSON.parse(buf) : null; } catch (e) { /* 非 JSON */ }
          if (res.statusCode >= 200 && res.statusCode < 300) resolve(json);
          else reject(new Error(`${method} ${urlPath} → ${res.statusCode} ${buf.slice(0, 300)}`));
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

/** 取某个提交的完整 blob 清单（路径不转义） */
function listBlobs(sha) {
  const raw = execFileSync(GIT, ['ls-tree', '-r', '-z', sha], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 });
  const out = [];
  for (const rec of raw.toString('utf8').split('\0')) {
    if (!rec) continue;
    const m = rec.match(/^(\d+) (\w+) ([a-f0-9]+)\t([\s\S]+)$/);
    if (m) out.push({ mode: m[1], sha: m[3], path: m[4] });
  }
  return out;
}

(async () => {
  const token = getToken();
  const headSha = git(['rev-parse', 'HEAD']).trim();
  const message = git(['log', '-1', '--pretty=%B']).trim();
  const ref = await api('GET', '/git/ref/heads/' + BRANCH, null, token);
  const remoteSha = ref.object.sha;
  const parentSha = git(['rev-parse', 'HEAD~1']).trim();

  console.log('远端 main :', remoteSha);
  console.log('本地 HEAD :', headSha);
  console.log('本地父提交:', parentSha);

  if (remoteSha === headSha) { console.log('✔ 远端已是最新，无需推送'); return; }

  // 基准用本地 HEAD 的父提交（云端那两条只由 API 生成的旧提交会被丢弃）
  const baseCommit = await api('GET', '/git/commits/' + parentSha, null, token);
  console.log('基准 tree :', baseCommit.tree.sha);

  // 改动文件（-z 保证中文路径不转义）
  const changedRaw = execFileSync(GIT, ['diff', '--name-only', '-z', parentSha, headSha], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 });
  const changed = changedRaw.toString('utf8').split('\0').filter(Boolean);
  console.log('改动文件数：', changed.length);

  const headBlobs = new Map(listBlobs(headSha).map((b) => [b.path, b]));
  const treeEntries = [];
  for (const rel of changed) {
    const local = headBlobs.get(rel);
    if (!local) { treeEntries.push({ path: rel, mode: '100644', type: 'blob', sha: null }); console.log('  - 删除', rel); continue; }
    if (DRY) { console.log('  ~ 待上传', rel, local.sha.slice(0, 7)); continue; }
    const content = execFileSync(GIT, ['cat-file', 'blob', local.sha], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 });
    const blob = await api('POST', '/git/blobs', { content: content.toString('base64'), encoding: 'base64' }, token);
    if (blob.sha !== local.sha) throw new Error('blob SHA 与本地不一致：' + rel);
    treeEntries.push({ path: rel, mode: local.mode, type: 'blob', sha: blob.sha });
    console.log('  + 上传', rel, content.length, 'bytes');
  }
  if (DRY) { console.log('（--dry 模式，未写入）'); return; }

  const tree = await api('POST', '/git/trees', { base_tree: baseCommit.tree.sha, tree: treeEntries }, token);
  const localTree = git(['rev-parse', headSha + '^{tree}']).trim();
  console.log('新 tree   :', tree.sha, tree.sha === localTree ? '✔ 与本地 tree 完全一致' : '✘ 与本地 tree 不一致（' + localTree + '）');
  if (tree.sha !== localTree) throw new Error('生成的 tree 与本地不一致，已中止，未改动 ref');

  // 创建提交：author/committer 由 token 账号决定
  const created = await api('POST', '/git/commits', { message, tree: tree.sha, parents: [parentSha] }, token);
  console.log('远端新提交:', created.sha);

  // 本地重建同一个提交对象（字段必须与 API 返回完全一致，SHA 才会相同）
  const full = await api('GET', '/git/commits/' + created.sha, null, token);
  const ts = Math.floor(new Date(full.committer.date).getTime() / 1000);
  const tz = '+0800';
  const body =
    `tree ${full.tree.sha}\n` +
    `parent ${parentSha}\n` +
    `author ${full.author.name} <${full.author.email}> ${ts} ${tz}\n` +
    `committer ${full.committer.name} <${full.committer.email}> ${ts} ${tz}\n\n` +
    `${message}`; // 末尾不能带换行：GitHub API 保存的 message 已去掉结尾换行
  const localSha = execFileSync(GIT, ['hash-object', '-t', 'commit', '-w', '--stdin'], { cwd: ROOT, input: body, encoding: 'utf8' }).trim();
  console.log('本地重建  :', localSha, localSha === created.sha ? '✔ SHA 一致' : '✘ SHA 不一致');

  // 更新远端 ref（force：丢弃云端那两条只由 API 生成的旧提交）
  await api('PATCH', '/git/refs/heads/' + BRANCH, { sha: created.sha, force: true }, token);
  console.log('✔ 远端 main 已更新');

  if (localSha === created.sha) {
    git(['update-ref', 'refs/heads/' + BRANCH, localSha]);
    git(['update-ref', 'refs/remotes/origin/' + BRANCH, localSha]);
    git(['reset', '--mixed', 'HEAD']);
    console.log('✔ 本地 main 已对齐，工作区：' + (git(['status', '--short']).trim() || '干净'));
  } else {
    console.log('⚠ 本地 SHA 与远端不一致，请手动执行：git fetch origin && git reset --hard origin/main');
  }
  console.log(git(['log', '--oneline', '-2']));
})().catch((e) => { console.error('✘ ' + e.message); process.exit(1); });
