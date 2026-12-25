#!/usr/bin/env node
/**
 * 自动生成「下一期」AI 推荐（双色球 + 大乐透各 2 注）
 *
 * 规则：
 *   - 取 data.js 里每个玩法的最新一期期号 latest
 *   - 如果 tools/reco.json 里还没有 afterIssue == latest 的记录，就生成一条
 *       targetIssue = latest 的下一期
 *       picks = 一注「均衡型」+ 一注「冷号型」（从多组候选中挑冷门度最高的）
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
  const added = [];

  for (const key of ['SSQ', 'DLT']) {
    const draws = data[key] || [];
    if (!draws.length) continue;
    const latest = draws[0].issue;
    if (reco.records.some((r) => r.key === key && r.afterIssue === latest)) {
      console.log(`${NAME[key]}：最新 ${latest}，已有对应推荐，跳过`);
      continue;
    }
    const conf = ENGINE.CONF[key];
    const stats = ENGINE.analyze(conf, draws, 200);
    const seedBase = (parseInt(latest, 10) * 1000 + 17) >>> 0;
    const p1 = bestPick(stats, 'balance', seedBase, conf);
    const p2 = bestPick(stats, 'cold', seedBase + 500, conf);
    const target = nextIssue(latest);
    const rec = {
      key,
      afterIssue: latest,
      targetIssue: target,
      generatedAt: new Date().toISOString(),
      picks: [
        { main: p1.main, special: p1.special },
        { main: p2.main, special: p2.special },
      ],
    };
    added.push({ rec, cold: [p1.cold, p2.cold] });
    console.log(`${NAME[key]}：最新 ${latest} → 目标期 ${target}`);
    console.log(`   注1(均衡) ${fmt(p1)}  冷门度 ${p1.cold}`);
    console.log(`   注2(冷号) ${fmt(p2)}  冷门度 ${p2.cold}`);
  }

  if (!added.length) { console.log('没有需要新增的推荐。'); return; }
  if (printOnly) { console.log('（--print 模式，未写入）'); return; }

  added.forEach((a) => reco.records.push(a.rec));
  fs.writeFileSync(FILE, JSON.stringify(reco, null, 2), 'utf8');
  console.log(`✔ 已写入 tools/reco.json（新增 ${added.length} 条，共 ${reco.records.length} 条）`);
}

main();
