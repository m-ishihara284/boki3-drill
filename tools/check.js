// 問題データの検査: node tools/check.js
const { TOPICS, ACCOUNTS, QUESTIONS } = require('../questions.js');
const errs = [], ids = new Set(), texts = new Set();
const sum = s => s.reduce((t, x) => t + x.n, 0);
for (const q of QUESTIONS) {
  const e = m => errs.push(`${q.id}: ${m}`);
  if (ids.has(q.id)) e('ID重複'); ids.add(q.id);
  if (texts.has(q.text)) e('問題文重複'); texts.add(q.text);
  if (!TOPICS[q.topic]) e('分野なし');
  if (sum(q.dr) !== sum(q.cr)) e(`貸借不一致 ${sum(q.dr)} / ${sum(q.cr)}`);
  for (const x of [...q.dr, ...q.cr]) if (!Number.isInteger(x.n) || x.n <= 0) e('金額不正 ' + x.a);
  const used = [...q.dr, ...q.cr].map(x => x.a);
  for (const a of [...used, ...q.dummy]) if (!ACCOUNTS[a]) e('未登録科目 ' + a);
  for (const d of q.dummy) if (used.includes(d)) e('ダミーが正解と重複 ' + d);
  if (new Set(q.dummy).size !== q.dummy.length) e('ダミー重複');
  if (q.dr.length > 4 || q.cr.length > 4) e('行数超過');
}
// 計算問題の答えを式から再計算して照合
const calc = {
  recv05: ['支払手数料', 50000 * 4 / 100], other04: ['支払利息', 1000000 * 2 / 100 * 6 / 12],
  exp01: ['普通預金', 350000 - 12000 - 18000 - 50000], fixed02: ['土地', 200 * 30000 + 120000],
  fixed04: ['減価償却費', 6000000 / 30], fixed05: ['減価償却費', 1800000 / 5 * 4 / 12],
  fixed06: ['減価償却費', (500000 - 180000) * 20 / 100], fixed07: ['固定資産売却損', 400000 - 240000 - 130000],
  fixed08: ['固定資産売却益', 350000 - (1200000 - 900000)],
  fixed09: ['固定資産売却損', 600000 - 600000 / 5 * 3 - 600000 / 5 * 4 / 12 - 150000],
  fixed10: ['固定資産除却損', 400000 - 360000], bad04: ['貸倒引当金繰入', 500000 * 2 / 100 - 4000],
  bad05: ['貸倒引当金戻入', 9000 - 300000 * 2 / 100], tax03: ['未払法人税等', 520000 - 200000],
  tax07: ['未払消費税', 250000 - 180000], corp01: ['資本金', 100 * 50000], corp02: ['資本金', 40 * 60000],
  close02: ['前払保険料', 240000 * 8 / 12], close03: ['前受家賃', 360000 * 4 / 12],
  close04: ['未払利息', 1000000 * 3 / 100 * 5 / 12], close05: ['未収利息', 2000000 * 1.5 / 100 * 3 / 12],
  close10: ['減価償却費', 12000000 / 40 / 12],
};
for (const id in calc) {
  const q = QUESTIONS.find(x => x.id === id), [a, n] = calc[id];
  const hit = q && [...q.dr, ...q.cr].find(x => x.a === a);
  if (!hit || Math.abs(hit.n - n) > 1e-6) errs.push(`${id}: 計算不一致 ${a} ${n}`);
}
const c = s => QUESTIONS.filter(q => q.scope !== s).length;
console.log(`全${QUESTIONS.length}問 / 2027年4月以降: ${c('old')}問 / 2027年3月まで: ${c('new')}問 / 計算照合: ${Object.keys(calc).length}問`);
if (errs.length) { console.log(errs.join('\n')); process.exit(1); }
console.log('問題なし');
