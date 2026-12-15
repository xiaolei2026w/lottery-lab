#!/usr/bin/env node
/**
 * 推荐台账：记录每期 AI 推荐号码，开奖后自动结算对比
 *
 * 用法：
 *   node tools/reco.js list           查看全部记录与战绩
 *   node tools/reco.js settle         用最新数据结算所有待开奖记录
 *   node tools/reco.js add            交互式添加（一般由 agent 调用 addJson）
 *
 * 数据文件：tools/reco.json
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const FILE = path.join(ROOT, 'tools', 'reco.json');

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadData() {
  const src = read('assets/js/data.js');
  return JSON.parse(src.match(/window\.LOTTERY_DATA\s*=\s*(\{[\s\S]*\});?\s*$/)[1]);
}

function loadReco() {
  if (!fs.existsSync(FILE)) return { records: [] };
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return { records: [] }; }
}
function saveReco(o) { fs.writeFileSync(FILE, JSON.stringify(o, null, 2), 'utf8'); }

// 奖级表（与 track.js 一致）
const SSQ_PRIZE = [
  { name: '一等奖', amount: 5000000, test: (r, b) => r === 6 && b === 1 },
  { name: '二等奖', amount: 150000, test: (r, b) => r === 6 && b === 0 },
  { name: '三等奖', amount: 3000, test: (r, b) => r === 5 && b === 1 },
  { name: '四等奖', amount: 200, test: (r, b) => (r === 5 && b === 0) || (r === 4 && b === 1) },
  { name: '五等奖', amount: 10, test: (r, b) => (r === 4 && b === 0) || (r === 3 && b === 1) },
  { name: '六等奖', amount: 5, test: (r, b) => b === 1 && r <= 2 },
];
const DLT_PRIZE = [
  { name: '一等奖', amount: 10000000, test: (f, b) => f === 5 && b === 2 },
  { name: '二等奖', amount: 150000, test: (f, b) => f === 5 && b === 1 },
  { name: '三等奖', amount: 10000, test: (f, b) => f === 5 && b === 0 },
  { name: '四等奖', amount: 3000, test: (f, b) => f === 4 && b === 2 },
  { name: '五等奖', amount: 300, test: (f, b) => f === 4 && b === 1 },
  { name: '六等奖', amount: 200, test: (f, b) => f === 3 && b === 2 },
  { name: '七等奖', amount: 100, test: (f, b) => f === 4 && b === 0 },
  { name: '八等奖', amount: 15, test: (f, b) => (f === 3 && b === 1) || (f === 2 && b === 2) },
  { name: '九等奖', amount: 5, test: (f, b) => (f === 3 && b === 0) || (f === 2 && b === 1) || (f === 1 && b === 2) || (f === 0 && b === 2) },
];
const PRIZE = { SSQ: SSQ_PRIZE, DLT: DLT_PRIZE };
const FEE = { SSQ: 2, DLT: 2 };

function judge(key, pick, draw) {
  const dm = key === 'SSQ' ? draw.red : draw.front;
  const ds = key === 'SSQ' ? [draw.blue] : draw.back;
  const sm = new Set(dm), ss = new Set(ds);
  const m = pick.main.filter((n) => sm.has(n)).length;
  const s = pick.special.filter((n) => ss.has(n)).length;
  let hit = null;
  for (const r of PRIZE[key]) if (r.test(m, s)) { hit = r; break; }
  return { m, s, prize: hit ? hit.name : '未中奖', amount: hit ? hit.amount : 0, won: !!hit };
}

function findDraw(draws, afterIssue) {
  const newer = draws.filter((d) => d.issue > afterIssue);
  if (!newer.length) return null;
  return newer[newer.length - 1];
}

function settle(rec, data) {
  const draws = data[rec.key];
  const draw = findDraw(draws, rec.afterIssue);
  const cost = rec.picks.length * FEE[rec.key];
  if (!draw) {
    return {
      ...rec,
      pending: true,
      cost,
      prize: 0,
      profit: 0,
      rows: rec.picks.map((p) => ({ pick: p, judge: null })),
    };
  }
  const rows = rec.picks.map((p) => ({ pick: p, judge: judge(rec.key, p, draw) }));
  const prize = rows.reduce((a, r) => a + r.judge.amount, 0);
  return { ...rec, pending: false, draw, rows, cost, prize, profit: prize - cost };
}

function pad2(n) { return n < 10 ? '0' + n : '' + n; }
function fmtPick(p) { return p.main.map(pad2).join(' ') + ' + ' + p.special.map(pad2).join(' '); }

function cmdList() {
  const data = loadData();
  const { records } = loadReco();
  if (!records.length) { console.log('还没有推荐记录。'); return; }

  const settled = records.map((r) => settle(r, data));
  const NAME = { SSQ: '双色球', DLT: '大乐透' };

  let totalCost = 0, totalPrize = 0, totalTickets = 0, wonTickets = 0;
  const byKey = {};

  settled.forEach((s) => {
    const k = s.key;
    if (!byKey[k]) byKey[k] = { cost: 0, prize: 0, tickets: 0, won: 0, pending: 0 };
    byKey[k].tickets += s.picks.length;
    if (s.pending) { byKey[k].pending += 1; return; }
    byKey[k].cost += s.cost;
    byKey[k].prize += s.prize;
    byKey[k].won += s.rows.filter((r) => r.judge.won).length;
    totalCost += s.cost; totalPrize += s.prize; totalTickets += s.picks.length;
    wonTickets += s.rows.filter((r) => r.judge.won).length;
  });

  console.log('\n=== 每期推荐明细 ===\n');
  settled.forEach((s) => {
    const tag = s.pending ? '[待开奖]' : `[${s.draw.issue} / ${s.draw.date}]`;
    console.log(`${NAME[s.key]} 目标期 ${s.targetIssue} ${tag}`);
    s.rows.forEach((r, i) => {
      const j = r.judge;
      const hit = j ? `中${j.m}+${j.s} ${j.prize}${j.won ? ' ' + j.amount + '元' : ''}` : '待开奖';
      console.log(`   注${i + 1}  ${fmtPick(r.pick)}   ${hit}`);
    });
    if (!s.pending) console.log(`   → 投入 ${s.cost} 元，奖金 ${s.prize} 元，盈亏 ${s.profit > 0 ? '+' : ''}${s.profit} 元`);
    console.log('');
  });

  console.log('=== 累计战绩 ===');
  Object.keys(byKey).forEach((k) => {
    const b = byKey[k];
    const profit = b.prize - b.cost;
    const settledTickets = b.tickets - b.pending * 2;
    console.log(`${NAME[k]}：已结算 ${settledTickets} 注，投入 ${b.cost} 元，奖金 ${b.prize} 元，盈亏 ${profit > 0 ? '+' : ''}${profit} 元，中奖 ${b.won} 注` + (b.pending ? `（另有 ${b.pending} 期待开奖）` : ''));
  });
  const net = totalPrize - totalCost;
  console.log(`\n合计：投入 ${totalCost} 元，奖金 ${totalPrize} 元，净盈亏 ${net > 0 ? '+' : ''}${net} 元`);
  console.log(`总中奖注数：${wonTickets} / ${totalTickets}`);
  if (totalCost > 0) {
    console.log(`实际返奖率：${((totalPrize / totalCost) * 100).toFixed(1)}%（理论约 51%）`);
  }
}

function cmdSettle() {
  const data = loadData();
  const o = loadReco();
  const before = o.records.map((r) => settle(r, data).pending);
  const after = o.records.map((r) => settle(r, data).pending);
  const changed = before.filter((p, i) => p && !after[i]).length;
  console.log(`结算检查完成：${changed} 条记录新开奖。`);
  cmdList();
}

/** 由 agent 调用：直接传入记录对象 */
function addJson(json) {
  const o = loadReco();
  const rec = JSON.parse(json);
  o.records.push(rec);
  saveReco(o);
  return rec;
}

const cmd = process.argv[2];
if (cmd === 'list') cmdList();
else if (cmd === 'settle') cmdSettle();
else if (cmd === 'add') addJson(process.argv[3]);
else { console.log('用法: node tools/reco.js list|settle|add <json>'); }
