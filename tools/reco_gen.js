#!/usr/bin/env node
/**
 * 自动生成「下一期」AI 推荐（双色球 + 大乐透各 3 注）
 *
 * 规则：
 *   - 取 data.js 里每个玩法的最新一期期号 latest
 *   - 如果 tools/reco.json 里还没有 afterIssue == latest 的记录，就生成一条
 *       targetIssue = latest 的下一期
 *       picks = 均衡型 + 冷号型 + 热号型（每种策略从多组候选中挑冷门度最高的）
 *   - 已有记录但注数不足 3 注（老数据只有 2 注）时，自动补齐缺少的策略
 *   - 已有则跳过（不会重复生成）
 *
 * 用法：
 *   node tools/reco_gen.js            生成（幂等）
 *   node tools/reco_gen.js --print    只打印，不写文件
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FILE = path.join(ROOT, 'tools', 'reco.json');
const ENGINE = require(path.join(ROOT, 'assets', 'js', 'engine.js'));

/** 三种推荐策略：顺序即页面展示顺序 */
const STRATS = [
  { key: 'balance', label: '均衡' },
  { key: 'cold', label: '冷号' },
  { key: 'hot', label: '热号' },
];

function loadData() {
  const src = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'data.js'), 'utf8');
  return JSON.parse(src.match(/window\.LOTTERY_DATA\s*=\s*(\{[\s\S]*\});?\s*$/)[1]);
}

function loadReco() {
  if (!fs.existsSync(FILE)) return { records: [] };
  try {
    const o = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    return { records: Array.isArray(o.records) ? o.records : [] };
  } catch (e) {
    return { records: [] };
  }
}

function nextIssue(issue) {
  const s = String(issue);
  let year = parseInt(s.slice(0, 4), 10);
  let seq = parseInt(s.slice(4), 10);
  // 每年约 150-154 期，超过 154 视为跨年
  if (seq >= 154) { year += 1; seq = 1; } else { seq += 1; }
  return String(year) + String(seq).padStart(3, '0');
}

const NAME = { SSQ: '双色球', DLT: '大乐透' };
const PAD = (n) => (n < 10 ? '0' + n : '' + n);
const fmt = (p) => p.main.map(PAD).join(' ') + ' + ' + p.special.map(PAD).join(' ');

/** 某策略下从 40 组候选里挑冷门度最高的一注（保证可复现） */
function bestPick(stats, strategy, seedBase, conf) {
  let best = null;
  for (let t = 0; t < 40; t++) {
    const one = ENGINE.generateOne(stats, strategy, (seedBase + t * 13 + 7) >>> 0);
    const cold = ENGINE.popularity(one.main, one.special, conf).cold;
    if (!best || cold > best.cold) best = { main: one.main, special: one.special, cold };
  }
  return best;
}

function main() {
  const printOnly = process.argv.includes('--print');
  const data = loadData();
  const reco = loadReco();
  const changes = [];

  for (const key of ['SSQ', 'DLT']) {
    const draws = data[key] || [];
    if (!draws.length) continue;
    const latest = draws[0].issue;
    const conf = ENGINE.CONF[key];
    const stats = ENGINE.analyze(conf, draws, 200);
    const seedBase = (parseInt(latest, 10) * 1000 + 17) >>> 0;

    const existing = reco.records.find((r) => r.key === key && r.afterIssue === latest);
    const have = existing ? existing.picks || [] : [];

    // 兼容老记录（只有 2 注、没有 strategy 字段）：按顺序默认「均衡 / 冷号」
    const LEGACY = ['balance', 'cold'];
    have.forEach((p, i) => {
      if (!p.strategy) p.strategy = LEGACY[i] || 'balance';
    });

    const haveStrats = new Set(have.map((p) => p.strategy).filter(Boolean));

    if (existing && STRATS.every((s) => haveStrats.has(s.key))) {
      console.log(`${NAME[key]}：最新 ${latest}，已有 ${have.length} 注推荐，跳过`);
      continue;
    }

    // 需要补齐的策略
    const missing = existing ? STRATS.filter((s) => !haveStrats.has(s.key)) : STRATS;
    const newPicks = missing.map((s, i) => {
      const p = bestPick(stats, s.key, seedBase + i * 500, conf);
      return { strategy: s.key, main: p.main, special: p.special, cold: p.cold };
    });

    if (existing) {
      newPicks.forEach((p) => {
        existing.picks.push({ strategy: p.strategy, main: p.main, special: p.special });
      });
      console.log(`${NAME[key]}：最新 ${latest} → 目标期 ${existing.targetIssue}（补齐 ${newPicks.length} 注）`);
      newPicks.forEach((p) => console.log(`   ${p.strategy} ${fmt(p)}  冷门度 ${p.cold}`));
      changes.push(existing);
    } else {
      const rec = {
        key,
        afterIssue: latest,
        targetIssue: nextIssue(latest),
        generatedAt: new Date().toISOString(),
        picks: newPicks.map((p) => ({ strategy: p.strategy, main: p.main, special: p.special })),
      };
      reco.records.push(rec);
      changes.push(rec);
      console.log(`${NAME[key]}：最新 ${latest} → 目标期 ${rec.targetIssue}`);
      newPicks.forEach((p) => console.log(`   ${p.strategy} ${fmt(p)}  冷门度 ${p.cold}`));
    }
  }

  if (!changes.length) { console.log('没有需要新增的推荐。'); return; }
  if (printOnly) { console.log('（--print 模式，未写入）'); return; }

  fs.writeFileSync(FILE, JSON.stringify(reco, null, 2), 'utf8');
  console.log(`✔ 已写入 tools/reco.json（共 ${reco.records.length} 条记录）`);
}

main();
