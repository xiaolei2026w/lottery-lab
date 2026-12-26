#!/usr/bin/env node
/**
 * 把 tools/reco.json 编译成前端可用的 assets/js/reco-data.js
 * 站点同步数据后会自动调用；也可单独运行。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'tools', 'reco.json');
const OUT = path.join(ROOT, 'assets', 'js', 'reco-data.js');

let records = [];
if (fs.existsSync(SRC)) {
  try {
    const o = JSON.parse(fs.readFileSync(SRC, 'utf8'));
    records = Array.isArray(o.records) ? o.records : [];
  } catch (e) {
    console.error('reco.json 解析失败：' + e.message);
    process.exit(1);
  }
}

// 只输出前端需要的字段
const LEGACY = ['balance', 'cold']; // 老记录没有 strategy 字段时的默认顺序
const slim = records.map((r) => ({
  key: r.key,
  afterIssue: r.afterIssue,
  targetIssue: r.targetIssue,
  generatedAt: r.generatedAt || '',
  picks: (r.picks || []).map((p, i) => ({
    strategy: p.strategy || LEGACY[i] || 'balance',
    main: p.main,
    special: p.special,
  })),
}));

const now = new Date().toISOString();
const body = `/* AI 推荐台账（由 tools/build_reco_data.js 自动生成，请勿手工编辑）
 * 生成时间：${now}
 * 记录数：${slim.length}
 */
window.RECO_DATA = ${JSON.stringify({ generatedAt: now, records: slim }, null, 0)};
`;

fs.writeFileSync(OUT, body, 'utf8');
console.log(`✔ 已生成 ${path.relative(ROOT, OUT)}（${slim.length} 条记录）`);
