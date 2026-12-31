(function () {
  'use strict';
  const { TOPICS, ACCOUNTS, QUESTIONS } = window.BOKI;
  const KEY = 'boki3-v1';
  const INTERVAL = [0, 1, 3, 7, 14, 30, 60]; // 段階ごとの復習間隔(日)
  const SOLID = 4;                            // この段階以上を「定着」とみなす
  const app = document.getElementById('app');
  const $ = s => app.querySelector(s);
  const yen = n => Number(n).toLocaleString('ja-JP');
  const byId = Object.fromEntries(QUESTIONS.map(q => [q.id, q]));

  // ---- 日付 ----
  const dateStr = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = () => dateStr(new Date());
  const plus = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return dateStr(d); };

  // ---- 保存データ ----
  const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  function clean(raw) {
    const out = { set: { scope: 'new', perDay: 10, exam: '' }, rec: {}, log: {} };
    if (!raw || typeof raw !== 'object') return out;
    const s = raw.set || {};
    if (s.scope === 'old') out.set.scope = 'old';
    if ([5, 10, 20, 30].includes(s.perDay)) out.set.perDay = s.perDay;
    if (isDate(s.exam)) out.set.exam = s.exam;
    for (const id in raw.rec || {}) {
      const r = raw.rec[id];
      if (byId[id] && r && Number.isInteger(r.box) && r.box >= 1 && r.box < INTERVAL.length && isDate(r.due))
        out.rec[id] = { box: r.box, due: r.due, hist: (Array.isArray(r.hist) ? r.hist : []).slice(-5).map(x => x ? 1 : 0) };
    }
    for (const d in raw.log || {}) {
      const l = raw.log[d];
      if (isDate(d) && l) out.log[d] = { n: l.n | 0, ok: l.ok | 0, fresh: l.fresh | 0 };
    }
    return out;
  }
  let db;
  try { db = clean(JSON.parse(localStorage.getItem(KEY))); } catch (e) { db = clean(null); }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { toast('学習記録を保存できませんでした。ブラウザの設定を確認してください'); }
  }

  let timer;
  function toast(m) {
    const t = document.getElementById('toast');
    t.textContent = m; t.className = 'show';
    clearTimeout(timer); timer = setTimeout(() => { t.className = ''; }, 2600);
  }

  // ---- 出題の選択 ----
  const pool = () => QUESTIONS.filter(q => q.scope === 'all' || q.scope === db.set.scope);
  const dueList = () => pool().filter(q => db.rec[q.id] && db.rec[q.id].due <= today())
    .sort((a, b) => db.rec[a.id].due < db.rec[b.id].due ? -1 : 1);
  const freshList = () => pool().filter(q => !db.rec[q.id]);
  const freshLeft = () => Math.max(0, db.set.perDay - ((db.log[today()] || {}).fresh || 0));
  function streak() {
    let n = 0, i = db.log[today()] ? 0 : -1;
    while (db.log[plus(i)]) { n++; i--; }
    return n;
  }
  function shuffle(a) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function record(q, ok) {
    const old = db.rec[q.id], t = today();
    const l = db.log[t] || (db.log[t] = { n: 0, ok: 0, fresh: 0 });
    l.n++; if (ok) l.ok++; if (!old) l.fresh++;
    let box;
    if (!ok) box = 1;
    else if (!old) box = 3;                                   // 初見で正解 → 7日後
    else if (old.due > t) box = old.box;                      // 期日前の自主練習では段階を上げない
    else box = Math.min(old.box + 1, INTERVAL.length - 1);
    const early = ok && old && old.due > t;
    db.rec[q.id] = { box, due: early ? old.due : plus(INTERVAL[box]), hist: ((old && old.hist) || []).concat(ok ? 1 : 0).slice(-5) };
    save();
  }

  // ---- ホーム ----
  function home() {
    S = null;
    const all = pool(), due = dueList().length, fresh = Math.min(freshLeft(), freshList().length), total = due + fresh;
    const solid = all.filter(q => db.rec[q.id] && db.rec[q.id].box >= SOLID).length;
    const seen = all.filter(q => db.rec[q.id]).length;
    const log = db.log[today()];
    let head = '今日の問題';
    if (db.set.exam) {
      const days = Math.round((new Date(db.set.exam + 'T12:00') - new Date(today() + 'T12:00')) / 864e5);
      if (days > 0) head = `試験まであと${days}日`; else if (days === 0) head = '今日は試験日です';
    }
    const stats = Object.keys(TOPICS).map(k => {
      const qs = all.filter(q => q.topic === k), h = qs.flatMap(q => db.rec[q.id] ? db.rec[q.id].hist : []);
      return { k, len: qs.length, seen: qs.filter(q => db.rec[q.id]).length, rate: h.length ? Math.round(h.reduce((a, b) => a + b, 0) / h.length * 100) : null };
    }).filter(x => x.len);
    app.innerHTML = `
      <header><h1>仕訳ドリル 簿記3級</h1><button class="plain" data-go="settings">設定</button></header>
      <section class="today"><p class="sub">${head}</p>
        ${total ? `<p class="big">${total}問</p><p class="sub">復習 ${due}問、新しい問題 ${fresh}問</p>
          <button class="primary" data-go="daily">始める</button>`
        : `<p class="big">今日の分は完了</p><p class="sub">${log ? `今日は${log.n}問解いて${log.ok}問正解しました。` : ''}</p>
          ${freshList().length ? '<button class="primary" data-go="more">新しい問題をもう5問解く</button>' : ''}`}
      </section>
      <div class="stats"><div><b>${streak()}日</b><span class="sub">連続学習</span></div>
        <div><b>${seen}/${all.length}</b><span class="sub">解いた問題</span></div>
        <div><b>${solid}</b><span class="sub">定着した問題</span></div></div>
      <h2>分野別の正答率</h2><p class="sub">選ぶと、その分野だけを練習できます。</p>
      <div class="topics">${stats.map(s => `<button class="topic" data-topic="${s.k}"><span>${TOPICS[s.k]}</span>
        <span class="sub">${s.rate === null ? `未学習（${s.len}問）` : `${s.rate}%（${s.seen}/${s.len}問）`}</span>
        <span class="bar ${s.rate !== null && s.rate < 70 ? 'low' : ''}"><i style="width:${s.rate || 0}%"></i></span></button>`).join('')}</div>`;
    scrollTo(0, 0);
  }

  // ---- 学習セッション ----
  let S = null;
  function begin(qs) {
    if (!qs.length) return home();
    S = { queue: qs.map(q => ({ q, retry: false })), i: 0, ok: 0, n: qs.length, missed: [] };
    ask();
  }
  const blank = () => ({ a: '', n: '' });
  function ask() {
    const { q } = S.queue[S.i];
    S.e = { dr: [blank()], cr: [blank()] };
    S.f = { s: 'dr', i: 0, k: 'a' };
    S.phase = 'ask';
    S.choices = shuffle([...new Set([...q.dr, ...q.cr].map(x => x.a).concat(q.dummy))]);
    drawAsk(); scrollTo(0, 0);
  }
  function drawAsk() {
    const cur = S.queue[S.i], q = cur.q, f = S.f, y = window.scrollY;
    const col = (s, name) => `<div><h3>${name}</h3>${S.e[s].map((r, i) => {
      const on = k => f.s === s && f.i === i && f.k === k ? ' on' : '';
      return `<div class="row"><button class="cell${r.a ? '' : ' empty'}${on('a')}" data-cell="${s},${i},a">${r.a || '勘定科目'}</button>
        <button class="cell${r.n ? '' : ' empty'}${on('n')}" data-cell="${s},${i},n">${r.n ? yen(r.n) : '金額'}</button></div>`;
    }).join('')}${S.e[s].length < 4 ? `<button class="add" data-add="${s}" aria-label="${name}の行を追加">＋ 行を追加</button>` : ''}</div>`;
    const keys = ['7', '8', '9', '⌫', '4', '5', '6', 'C', '1', '2', '3', '次へ', '0', '00', '000'];
    app.innerHTML = `
      <header><span class="sub">${cur.retry ? 'もう一度' : `${S.i + 1} / ${S.n}問`}　${TOPICS[q.topic]}</span><button class="plain" data-go="quit">終了</button></header>
      <div class="q"><p class="qtext">${q.text}</p><div class="sheet">${col('dr', '借方')}${col('cr', '貸方')}</div></div>
      <div class="pad">${f.k === 'a'
        ? `<div class="choices">${S.choices.map(a => `<button data-acct="${a}">${a}</button>`).join('')}</div>`
        : `<div class="keys">${keys.map(k => `<button data-key="${k}"${k === '次へ' ? ' class="next"' : ''}${k === '⌫' ? ' aria-label="1文字消す"' : k === 'C' ? ' aria-label="金額を消す"' : ''}>${k}</button>`).join('')}</div>`}
        <div class="act"><button data-go="giveup">わからない</button><button class="primary" data-go="submit">答え合わせ</button></div></div>`;
    scrollTo(0, y);
    // 入力中の欄がテンキーや選択肢に隠れないようにする
    const hidden = $('.cell.on').getBoundingClientRect().bottom + 8 - $('.pad').getBoundingClientRect().top;
    if (hidden > 0) scrollBy(0, hidden);
  }
  function pickAcct(a) {
    const r = S.e[S.f.s][S.f.i];
    r.a = r.a === a ? '' : a;
    if (r.a) S.f.k = 'n';
    drawAsk();
  }
  function key(k) {
    const r = S.e[S.f.s][S.f.i];
    if (k === '次へ') {
      const next = ['dr', 'cr'].flatMap(s => S.e[s].map((x, i) => ({ s, i, x }))).find(c => !c.x.a || !c.x.n);
      if (next) S.f = { s: next.s, i: next.i, k: next.x.a ? 'n' : 'a' };
      else toast('入力できました。行が足りなければ追加してください');
    } else if (k === 'C') r.n = '';
    else if (k === '⌫') r.n = r.n.slice(0, -1);
    else { const v = (r.n + k).replace(/^0+/, ''); if (v.length <= 9) r.n = v; }
    drawAsk();
  }
  // 同じ科目は合算し、順番に関係なく比較する
  const norm = rows => {
    const m = {};
    rows.forEach(r => { m[r.a] = (m[r.a] || 0) + Number(r.n); });
    return JSON.stringify(Object.keys(m).sort().map(k => [k, m[k]]));
  };
  function submit() {
    const rows = [...S.e.dr, ...S.e.cr];
    if (rows.some(r => !r.a !== !r.n)) return toast('勘定科目と金額の片方が空いている行があります');
    const dr = S.e.dr.filter(r => r.a), cr = S.e.cr.filter(r => r.a);
    if (!dr.length || !cr.length) return toast('借方と貸方の両方を入力してください');
    const sum = x => x.reduce((t, r) => t + Number(r.n), 0);
    if (sum(dr) !== sum(cr)) return toast(`借方 ${yen(sum(dr))} と貸方 ${yen(sum(cr))} が一致していません`);
    const q = S.queue[S.i].q;
    judge(norm(dr) === norm(q.dr) && norm(cr) === norm(q.cr), dr, cr);
  }
  function judge(ok, dr, cr) {
    const cur = S.queue[S.i];
    S.phase = 'result';
    document.getElementById('toast').className = '';
    if (!cur.retry) {
      record(cur.q, ok);
      if (ok) S.ok++; else S.missed.push(cur.q);
    }
    if (!ok) S.queue.push({ q: cur.q, retry: true }); // 正解するまで最後に再出題
    drawResult(ok, dr, cr);
  }
  // 「現金（資産）の減少 → 貸方」の説明を自動で作る
  function reason(a, s) {
    const g = ACCOUNTS[a], d = s === 'dr';
    const t = { asset: ['資産', '増加', '減少'], contra: ['資産のマイナス', '減少', '増加'], liab: ['負債', '減少', '増加'], equity: ['純資産', '減少', '増加'],
      rev: ['収益', '取消し・振替え', '発生'], cost: ['費用', '発生', '取消し・振替え'] }[g];
    return t ? `${a}：${t[0]}の${d ? t[1] : t[2]} → ${d ? '借方' : '貸方'}` : `${a}：一時的に使う勘定 → ${d ? '借方' : '貸方'}`;
  }
  function drawResult(ok, dr, cr) {
    const cur = S.queue[S.i], q = cur.q;
    const table = (d, c, cls) => `<div class="sheet ans ${cls}"><div><h3>借方</h3>${d.map(line).join('')}</div><div><h3>貸方</h3>${c.map(line).join('')}</div></div>`;
    const line = r => `<p>${r.a}<b>${yen(r.n)}</b></p>`;
    app.innerHTML = `
      <header><span class="sub">${TOPICS[q.topic]}</span><button class="plain" data-go="quit">終了</button></header>
      <div class="q"><p class="mark${ok ? '' : ' ng'}">${ok ? '正解' : dr ? '不正解' : '答えを確認しましょう'}</p>
        <p class="qtext">${q.text}</p>
        ${!ok && dr ? `<h2>あなたの答え</h2>${table(dr, cr, 'mine')}` : ''}
        <h2>正しい仕訳</h2>${table(q.dr, q.cr, '')}
        <h2>考え方</h2><p class="why">${q.why}</p>
        <ul class="reasons">${q.dr.map(r => `<li>${reason(r.a, 'dr')}</li>`).join('')}${q.cr.map(r => `<li>${reason(r.a, 'cr')}</li>`).join('')}</ul></div>
      <div class="pad"><div class="act" style="margin-top:0">
        ${ok && !cur.retry ? '<button data-go="unsure">あやふや</button>' : ''}<button class="primary" data-go="next">次へ</button></div>
        ${ok && !cur.retry ? '<p class="sub">「あやふや」を選ぶと、明日もう一度出題します。</p>' : ''}</div>`;
    scrollTo(0, 0);
  }
  function next() {
    S.i++;
    if (S.i < S.queue.length) return ask();
    const { ok, n, missed } = S;
    app.innerHTML = `<header><h1>お疲れさまでした</h1></header>
      <section class="today"><p class="sub">最初の解答での正解</p><p class="big">${ok} / ${n}問</p>
      <p class="sub">${missed.length ? '間違えた問題は、明日もう一度出題します。' : '全問正解です。'}</p>
      <button class="primary" data-go="home">ホームに戻る</button></section>
      ${missed.length ? `<h2>間違えた問題</h2><ul class="missed">${missed.map(q => `<li><span class="sub">${TOPICS[q.topic]}</span><br>${q.text.split('\n')[0]}</li>`).join('')}</ul>` : ''}`;
    S = null; scrollTo(0, 0);
  }

  // ---- 設定 ----
  function settings() {
    const s = db.set;
    app.innerHTML = `<header><h1>設定</h1><button class="plain" data-go="home">戻る</button></header>
      <label class="set"><span>受験する時期</span><select id="scope">
        <option value="new"${s.scope === 'new' ? ' selected' : ''}>2027年4月1日以降</option>
        <option value="old"${s.scope === 'old' ? ' selected' : ''}>2027年3月31日まで</option></select>
        <p class="sub">2027年4月から出題範囲が変わります。手形・小切手がなくなり、売上原価を販売のつど記録する方法、固定資産の除却、定率法が加わります。</p></label>
      <label class="set"><span>試験日（決まったら入力）</span><input type="date" id="exam" value="${s.exam}"></label>
      <label class="set"><span>1日の新しい問題数</span><select id="perDay">${[5, 10, 20, 30].map(n => `<option${n === s.perDay ? ' selected' : ''} value="${n}">${n}問</option>`).join('')}</select></label>
      <h2>学習記録</h2><p class="sub">記録はこの端末のブラウザに保存されます。閲覧データを消すと記録も消えるため、ときどき書き出しておくと安心です。</p>
      <div class="stack" style="margin-top:10px"><button data-go="export">記録を書き出す</button><button data-go="import">記録を読み込む</button>
      <button class="danger" data-go="reset">記録をすべて消す</button></div>
      <input type="file" id="file" accept=".json,application/json" hidden>
      <h2>解答のルール</h2><p class="sub">商品売買は、指示がなければ3分法で解答します。消費税は、問題文に指示があるときだけ考慮します。</p>`;
    scrollTo(0, 0);
  }
  function exportData() {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify(db)], { type: 'application/json' }));
    a.href = url; a.download = `簿記学習記録-${today()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  async function importData(file) {
    try {
      const raw = JSON.parse(await file.text());
      if (!raw || typeof raw.rec !== 'object' || !raw.rec) throw 0;
      const data = clean(raw);
      if (!confirm(`${Object.keys(data.rec).length}問分の記録を読み込みます。今の記録は置き換えられます。`)) return;
      db = data; save(); home(); toast('記録を読み込みました');
    } catch (e) { toast('このファイルは読み込めません。書き出した記録ファイルを選んでください'); }
  }

  // ---- 操作 ----
  const go = {
    home, settings, submit, next,
    daily: () => begin(shuffle(dueList()).concat(freshList().slice(0, freshLeft()))),
    more: () => begin(freshList().slice(0, 5)),
    quit: () => { if (S.phase === 'result' || confirm('途中で終了しますか？ここまでの記録は保存されています。')) home(); },
    giveup: () => judge(false, null, null),
    unsure: () => { const r = db.rec[S.queue[S.i].q.id]; r.box = 1; r.due = plus(1); save(); next(); },
    export: exportData, import: () => $('#file').click(),
    reset: () => { if (confirm('学習記録をすべて消します。元に戻せません。')) { db = { ...clean(null), set: db.set }; save(); home(); } },
  };
  app.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.go) go[d.go]();
    else if (d.topic) {
      // 未学習・苦手なものを優先して最大10問
      const w = q => db.rec[q.id] ? db.rec[q.id].box : 1.5;
      begin(shuffle(pool().filter(q => q.topic === d.topic)).sort((a, b) => w(a) - w(b)).slice(0, 10));
    } else if (d.cell) { const [s, i, k] = d.cell.split(','); S.f = { s, i: +i, k }; drawAsk(); }
    else if (d.add) { S.e[d.add].push(blank()); S.f = { s: d.add, i: S.e[d.add].length - 1, k: 'a' }; drawAsk(); }
    else if (d.acct) pickAcct(d.acct);
    else if (d.key) key(d.key);
  });
  app.addEventListener('change', ev => {
    const t = ev.target;
    if (t.id === 'scope') db.set.scope = t.value;
    else if (t.id === 'exam') db.set.exam = t.value;
    else if (t.id === 'perDay') db.set.perDay = Number(t.value);
    else if (t.id === 'file') { if (t.files[0]) importData(t.files[0]); t.value = ''; return; }
    else return;
    save();
  });
  document.addEventListener('keydown', ev => { // PC用
    if (!S || S.phase !== 'ask' || S.f.k !== 'n' || ev.ctrlKey || ev.metaKey) return;
    if (/^\d$/.test(ev.key)) key(ev.key);
    else if (ev.key === 'Backspace') key('⌫');
    else if (ev.key === 'Enter' && ev.target === document.body) key('次へ');
  });
  // 日付が変わってから戻ってきたとき、ホームの問題数を更新
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !S && $('.topics')) home(); });

  if ('serviceWorker' in navigator && window.isSecureContext && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  home();
})();
