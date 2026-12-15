// 一次性数据生成脚本：生成 60 期示例开奖数据（种子固定，结果可复现）
const fs = require('fs');

function lcg(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function pickDistinct(rnd, min, max, count) {
  const pool = [];
  for (let i = min; i <= max; i++) pool.push(i);
  const out = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(rnd() * pool.length);
    out.push(pool.splice(idx, 1)[0]);
  }
  return out.sort((a, b) => a - b);
}

function pad(n) { return n < 10 ? '0' + n : '' + n; }

// 双色球：每周二、四、日开奖，倒推 60 期
function buildSSQ() {
  const rnd = lcg(20261206);
  const draws = [];
  let d = new Date(2026, 11, 6); // 2026-12-06 周日
  let issueNo = 2026140;
  const rows = [];
  while (rows.length < 60) {
    const dow = d.getDay();
    if (dow === 0 || dow === 2 || dow === 4) {
      rows.push({ date: new Date(d), issue: String(issueNo) });
      issueNo--;
    }
    d.setDate(d.getDate() - 1);
  }
  rows.forEach((r) => {
    const red = pickDistinct(rnd, 1, 33, 6);
    const blue = 1 + Math.floor(rnd() * 16);
    draws.push({
      issue: r.issue,
      date: `${r.date.getFullYear()}-${pad(r.date.getMonth() + 1)}-${pad(r.date.getDate())}`,
      red,
      blue,
    });
  });
  return draws;
}

// 大乐透：每周一、三、六开奖
function buildDLT() {
  const rnd = lcg(20261205);
  const draws = [];
  let d = new Date(2026, 11, 5); // 2026-12-05 周六
  let issueNo = 2026140;
  const rows = [];
  while (rows.length < 60) {
    const dow = d.getDay();
    if (dow === 1 || dow === 3 || dow === 6) {
      rows.push({ date: new Date(d), issue: String(issueNo) });
      issueNo--;
    }
    d.setDate(d.getDate() - 1);
  }
  rows.forEach((r) => {
    const front = pickDistinct(rnd, 1, 35, 5);
    const back = pickDistinct(rnd, 1, 12, 2);
    draws.push({
      issue: r.issue,
      date: `${r.date.getFullYear()}-${pad(r.date.getMonth() + 1)}-${pad(r.date.getDate())}`,
      front,
      back,
    });
  });
  return draws;
}

const data = { SSQ: buildSSQ(), DLT: buildDLT() };

const header = `/* 示例开奖数据（用于演示，非真实官方开奖结果）
 * 如需接入真实数据，请用官方接口数据替换本文件中的 SSQ / DLT 数组，字段结构保持不变即可。
 * SSQ: { issue, date, red:[6], blue:1 }
 * DLT: { issue, date, front:[5], back:[2] }
 */
`;
fs.writeFileSync(
  'lottery-site/assets/js/data.js',
  header + 'window.LOTTERY_DATA = ' + JSON.stringify(data, null, 2) + ';\n',
  'utf8'
);
console.log('SSQ', data.SSQ.length, data.SSQ[0], data.SSQ[59]);
console.log('DLT', data.DLT.length, data.DLT[0], data.DLT[59]);
