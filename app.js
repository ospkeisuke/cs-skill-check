'use strict';

const app = document.querySelector('#app');
const docs = (window.examCatalog || []).sort((a, b) =>
  (Number(b.year) || 0) - (Number(a.year) || 0) || a.exam.localeCompare(b.exam, 'ja') ||
  a.season.localeCompare(b.season, 'ja') || a.part.localeCompare(b.part, 'ja'));
const topics = window.studyTopics.map(([id, title, codes, summary, example, items]) => ({
  id, title, codes: codes.split(' '), summary, example,
  questions: items.map(([prompt, answer, ...others]) => ({
    prompt, answer, options: [answer, ...others.slice(0, 3)], explanation: others[3], topic: title,
  })),
}));
const examNames = new Map();
for (const doc of docs) if (!examNames.has(doc.code)) examNames.set(doc.code, doc.exam);
const priorityExam = 'sc';
const priorityExamName = '情報処理安全確保支援士';
examNames.set(priorityExam, priorityExamName);
const examOptions = [...new Set(topics.flatMap(topic => topic.codes))]
  .map(code => [code, examNames.get(code) || code.toUpperCase()]).sort((a, b) =>
    Number(b[0] === priorityExam) - Number(a[0] === priorityExam) || a[1].localeCompare(b[1], 'ja'));
const priorityGlossary = ['security', 'network', 'architecture', 'database', 'availability', 'service', 'audit'];
const glossaryTopics = [...priorityGlossary.map(id => topics.find(topic => topic.id === id)),
  ...topics.filter(topic => !priorityGlossary.includes(topic.id))];
const termsByTopic = new Map(topics.map(topic => [topic.id, (window.examTerms[topic.id] || []).map(
  ([name, aliases, meaning, questions, links]) => ({ name, aliases, meaning, questions, topic, links: new Set(links) }))]));
const termsByName = new Map([...termsByTopic.values()].flat().map(term => [term.name, term]));
for (const term of termsByName.values()) {
  for (const name of term.links) termsByName.get(name)?.links.add(term.name);
}
const miniQuestions = new Map(topics.map(topic => {
  const groups = window.miniTermGroups[topic.id];
  const practice = groups.flatMap(group => {
    const entries = group.trim().split('\n').map(line => line.split('|').map(value => value.trim()));
    const options = entries.map(([name]) => name);
    return entries.filter(([, prompt]) => prompt).map(([answer, prompt]) => ({
      prompt, answer, options, explanation: termsByName.get(answer).meaning, topic: topic.title,
    }));
  });
  return [topic.id, [...topic.questions, ...practice]];
}));
const key = 'ipa-study-lab-v1';
let attempt = null;
let paper = null;
let timer = null;
let route = '';

function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem(key)) || { topics: [], results: [] };
  } catch { return { topics: [], results: [] }; }
}

const progressData = loadProgress();
function saveProgress() {
  try { localStorage.setItem(key, JSON.stringify(progressData)); } catch { /* ブラウザによってはローカル保存が制限される。 */ }
}

function escape(value) {
  return String(value ?? '').replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function shuffled(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function options(values, first) {
  const choices = first === undefined ? values : [['', first], ...values];
  return choices.map(value => {
    const [id, name] = Array.isArray(value) ? value : [value, value];
    return '<option value="' + escape(id) + '">' + escape(name) + '</option>';
  }).join('');
}

function examChoices(allLabel) {
  return options([examOptions[0], ['', allLabel], ...examOptions.slice(1)]);
}

function title(heading, description) {
  return '<h1>' + heading + '</h1><p class="muted">' + description + '</p>';
}

function minutesOptions(values, initial) {
  return values.map(value => `<option value="${value}" ${value === initial ? 'selected' : ''}>${value}分</option>`).join('');
}

function showHome() {
  const resources = [
    ['terms', '重要用語', `${termsByName.size}件の解説と関連用語`],
    ['study', '分野別学習', '試験に出る考え方を、要点と具体例で確認'],
    ['mock', '模擬テスト', '制限時間を決めて演習し、提出後に採点'],
    ['library', 'PDF資料室', 'IPAの問題冊子・解答例・採点講評'],
  ];
  app.innerHTML = `<section class="home-intro" aria-labelledby="home-heading">
    <div class="home-copy">
      <h1 id="home-heading">サイバーセキュリティ<br class="home-break">支援サイト</h1>
      <p>情報処理安全確保支援士を目指す方へ。用語の意味を調べ、練習問題とIPAの公開問題で理解を確かめられます。</p>
      <a href="#terms">初めての方は重要用語から</a>
    </div>
    <aside class="home-practice" aria-labelledby="home-practice-heading">
      <h2 id="home-practice-heading">ミニテスト</h2>
      <p>試験・分野・問題数を選べます。答え合わせは1問ずつ、解説付きです。</p>
      <a class="button" href="#mini">問題数を選んで始める</a>
    </aside>
    </section>
    <div class="home-content">
      <section aria-labelledby="home-resources-heading">
        <h2 id="home-resources-heading">学習と資料</h2>
        <ul class="resource-list">${resources.map(([id, label, description]) => `
          <li><a href="#${id}"><strong>${label}</strong><span>${description}</span></a></li>`).join('')}</ul>
      </section>
      <section class="home-history" aria-labelledby="home-history-heading">
        <h2 id="home-history-heading">学習履歴</h2>
        <p class="home-progress"><span>学習済みの分野</span><strong>${progressData.topics.length} / ${topics.length}</strong></p>
        ${progressData.results.length ? '<ul class="history-list">' + progressData.results.slice(0, 5).map(result =>
          `<li><span>${escape(result.date)}　${escape(result.label)}</span><strong>${result.score} / ${result.total} 問</strong></li>`).join('') + '</ul>'
          : '<p class="muted">テストを終えると、ここで成績を確認できます。</p>'}
      </section>
    </div>`;
}

function showStudy() {
  app.innerHTML = title('分野別学習', '試験や分野を選んで、要点と具体例を確認できます。') +
    `<div class="toolbar"><label>試験 <select id="study-exam">${examChoices('すべての試験')}</select></label></div>
    <div class="grid two" id="lessons"></div>`;
  const selector = document.querySelector('#study-exam');
  const lessons = document.querySelector('#lessons');
  selector.value = '';
  function populate() {
    lessons.innerHTML = topics.filter(topic => !selector.value || topic.codes.includes(selector.value)).map(topic => `
      <article class="card study-card" id="lesson-${topic.id}">
        <span class="tag">${topic.codes.map(code => code.toUpperCase()).join(' / ')}</span>
        <h2>${topic.title}</h2><p>${escape(topic.summary)}</p><p><strong>例</strong>　${escape(topic.example)}</p>
        <div class="actions"><a href="#mini/${topic.id}" class="button">この分野を練習</a>
        <a href="#terms/${topic.id}" class="button secondary">重要用語を見る</a>
        <button type="button" class="button secondary" data-complete="${topic.id}" aria-pressed="${progressData.topics.includes(topic.id)}">
        ${progressData.topics.includes(topic.id) ? '学習済み ✓' : '学習済みにする'}</button></div>
      </article>`).join('');
  }
  selector.addEventListener('change', populate);
  lessons.addEventListener('click', event => {
    const button = event.target.closest('[data-complete]');
    if (!button) return;
    const id = button.dataset.complete;
    const marked = progressData.topics.includes(id);
    progressData.topics = marked ? progressData.topics.filter(item => item !== id) : [...progressData.topics, id];
    saveProgress();
    button.textContent = marked ? '学習済みにする' : '学習済み ✓';
    button.setAttribute('aria-pressed', String(!marked));
  });
  populate();
}

function normalizeSearch(value) {
  return value.normalize('NFKC').toLowerCase();
}

function termLink(name) {
  return `<a href="#term/${encodeURIComponent(name)}">${escape(name)}</a>`;
}

function termExplanation(term) {
  const related = [...term.links].filter(name => termsByName.has(name));
  return `<p>${escape(term.meaning)}</p>
    ${related.length ? `<ul class="term-links" aria-label="関連用語">${related.map(name => `<li>${termLink(name)}</li>`).join('')}</ul>` : ''}
    ${term.questions.length ? `<small>関連する練習問題 ${term.questions.length}問</small>` : ''}`;
}

function showTerm(name) {
  const term = termsByName.get(name);
  if (!term) {
    app.innerHTML = title('重要用語', '指定の用語が見つかりません。') + '<a href="#terms">用語一覧に戻る</a>';
    return;
  }
  app.innerHTML = `<p><a href="#terms">用語一覧</a> / <a href="#terms/${term.topic.id}">${escape(term.topic.title)}</a></p>
    <article class="panel term-detail">
      <h1 tabindex="-1">${escape(term.name)}</h1>
      ${term.aliases ? `<p class="muted">${escape(term.aliases)}</p>` : ''}
      ${termExplanation(term)}
      ${term.questions.length ? `<p class="section"><a href="#mini/${term.topic.id}">この分野の練習問題</a></p>` : ''}
    </article>`;
  app.querySelector('h1').focus();
}

function showTerms(topicId) {
  app.innerHTML = title('重要用語', '用語名や略語で検索できます。説明の下にある関連用語を選ぶと、その解説を開けます。') +
    `<section class="panel" aria-labelledby="term-start">
      <h2 id="term-start">情報処理安全確保支援士の基礎</h2>
      <p>まず情報セキュリティの三要素を読み、守る情報、ログインの仕組み、通信の保護、事故対応へと進みます。</p>
      <ul class="term-links">
        ${['情報セキュリティの三要素', '情報資産', '認証', 'TLS', 'インシデント対応'].map(name => `<li>${termLink(name)}</li>`).join('')}
      </ul>
      <a href="https://www.ipa.go.jp/shiken/syllabus/gaiyou.html" target="_blank" rel="noopener">IPA公式の出題範囲</a>
    </section>
    <div class="toolbar" id="term-filters">
      <label>キーワード <input type="search" id="term-query" placeholder="用語名・略語・意味で検索"></label>
      <label>試験 <select id="term-exam">${examChoices('すべての試験')}</select></label>
      <label>分野 <select id="term-topic"></select></label>
    </div>
    <p id="term-count" class="muted" role="status"></p>
    <div id="term-list" class="term-list"></div>`;
  const query = app.querySelector('#term-query');
  const exam = app.querySelector('#term-exam');
  const topicFilter = app.querySelector('#term-topic');
  const results = app.querySelector('#term-list');
  const count = app.querySelector('#term-count');
  exam.value = '';

  function availableTopics() {
    if (exam.value === priorityExam) return glossaryTopics.filter(topic => priorityGlossary.includes(topic.id));
    return glossaryTopics.filter(topic => !exam.value || topic.codes.includes(exam.value));
  }

  function updateTopics(selectedTopic) {
    const available = availableTopics();
    topicFilter.innerHTML = options(available.map(topic => [topic.id, topic.title]), 'すべての分野');
    if (available.some(topic => topic.id === selectedTopic)) topicFilter.value = selectedTopic;
  }

  function populate() {
    const keywords = normalizeSearch(query.value).trim().split(/\s+/).filter(Boolean);
    let total = 0;
    results.innerHTML = availableTopics().map(topic => {
      if (topicFilter.value && topic.id !== topicFilter.value) return '';
      const terms = termsByTopic.get(topic.id).filter(({name, aliases, meaning}) => {
        const searchable = normalizeSearch([name, aliases, meaning].join(' '));
        return keywords.every(keyword => searchable.includes(keyword));
      });
      if (!terms.length) return '';
      total += terms.length;
      return `<section class="panel" aria-labelledby="terms-${topic.id}">
        <div class="term-heading"><h2 id="terms-${topic.id}">${escape(topic.title)}</h2>
          <a href="#mini/${topic.id}">この分野の練習問題</a></div>
        <dl class="term-entries">${terms.map(term => `
          <div class="term-entry"><dt>${termLink(term.name)}${term.aliases ? `<span class="term-related">${escape(term.aliases)}</span>` : ''}</dt>
          <dd>${termExplanation(term)}</dd></div>`).join('')}</dl>
      </section>`;
    }).join('');
    count.textContent = total + '件の用語';
    if (!total) results.innerHTML = '<p class="panel">条件に一致する用語がありません。</p>';
  }

  updateTopics(topicId);
  exam.addEventListener('change', () => {
    updateTopics(topicFilter.value);
    populate();
  });
  topicFilter.addEventListener('change', populate);
  query.addEventListener('input', populate);
  populate();
}

function testSetup(mode, topicId) {
  const mini = mode === 'mini';
  const heading = mini ? 'ミニテスト' : '模擬テスト';
  app.innerHTML = title(heading, mini ? 'オリジナルの4択問題を、解説付きで確認します。'
    : '時間を計って取り組めます。オリジナル問題は提出後に自動採点します。') +
    `<div class="grid ${mini ? 'single' : 'two'}">
      <form id="test-setup" class="panel setup" aria-label="出題設定">
        ${mini ? '' : '<h2>オリジナル模試</h2>'}
        <div class="setup-fields">
          <label>試験<select name="exam">${examChoices('すべての試験')}</select></label>
        ${mini ? '<label>分野<select name="scope"></select></label>' : ''}
          <label>問題数<select name="count" aria-describedby="available"></select></label>
          ${mini ? '' : `<label>制限時間<select name="minutes">${minutesOptions([10, 20, 30, 60], 20)}</select></label>`}
        </div>
        <p id="available" class="muted" role="status"></p>
        <div><button type="submit" class="button">テストを開始</button></div>
      </form>
      ${mini ? '' : `<section class="panel"><h2>IPA公開問題で実践</h2>
        <p class="muted">資料から問題冊子を選び、時間を計って演習できます。終了後はIPAの解答例で自己採点できます。</p>
        <a href="#library/papers" class="button secondary">問題冊子を選ぶ</a></section>`}
    </div>`;
  const form = document.querySelector('#test-setup');
  const exam = form.elements.exam;
  const scope = form.elements.scope;
  const count = form.elements.count;
  const initialTopic = mini && topics.find(topic => topic.id === topicId);
  if (initialTopic && !initialTopic.codes.includes(exam.value)) exam.value = '';
  let pool = [];
  function setPool(selectedTopic = scope?.value) {
    const available = topics.filter(topic => !exam.value || topic.codes.includes(exam.value));
    if (mini) {
      scope.innerHTML = options(available.map(topic => [topic.id, topic.title]), '全分野');
      if (available.some(topic => topic.id === selectedTopic)) scope.value = selectedTopic;
    }
    pool = available.filter(topic => !scope?.value || topic.id === scope.value)
      .flatMap(topic => mini ? miniQuestions.get(topic.id) : topic.questions);
    const previousCount = Number(count.value);
    const limits = mini ? [4, 10, 15, 20] : [10, 20, 30];
    const counts = [...new Set(limits.map(n => Math.min(n, pool.length)))];
    count.innerHTML = options(counts.map(n => [n, n + '問']));
    count.value = String(counts.includes(previousCount) ? previousCount : Math.min(mini ? 10 : 20, pool.length));
    document.querySelector('#available').textContent = pool.length + '問からランダムに出題します。';
  }
  exam.addEventListener('change', () => setPool());
  scope?.addEventListener('change', () => setPool());
  setPool(topicId);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const questions = shuffled(pool).slice(0, Number(count.value))
      .map(question => ({ ...question, options: shuffled(question.options) }));
    attempt = { mini, heading, questions, answers: Array(questions.length).fill(null), checked: Array(questions.length).fill(false),
      index: 0, deadline: mini ? null : Date.now() + Number(form.elements.minutes.value) * 60000 };
    renderQuestion();
    if (!mini) startClock(attempt, finishAttempt);
  });
}

function startClock(session, onEnd) {
  clearInterval(timer);
  function tick() {
    const left = Math.max(0, Math.ceil((session.deadline - Date.now()) / 1000));
    const element = document.querySelector('#clock');
    if (element) element.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
    if (!left) onEnd(true);
  }
  timer = setInterval(tick, 250);
  tick();
}

function renderQuestion(focus = false) {
  const { index, questions, answers, checked, mini, heading } = attempt;
  const q = questions[index];
  const total = questions.length;
  const answered = answers.filter(value => value !== null).length;
  const locked = checked[index];
  const result = locked ? (answers[index] === q.answer ? '正解' : '不正解') : '';
  app.innerHTML = `<section class="panel quiz">
    <div class="quiz-head"><h1>${heading}</h1>${mini ? '' : '<div class="timer">残り <span id="clock" role="timer"></span></div>'}</div>
    <p class="muted">第 ${index + 1} 問 / ${total} 問　${q.topic}</p><progress max="${total}" value="${mini ? checked.filter(Boolean).length : answered}" aria-label="解答の進捗"></progress>
    ${mini ? '' : `<div class="index-buttons" aria-label="問題番号">${questions.map((_, i) =>
      `<button type="button" class="${answers[i] === null ? '' : 'answered'}" data-jump="${i}" ${i === index ? 'aria-current="step"' : ''} aria-label="第${i+1}問${answers[i] === null ? ' 未回答' : ' 回答済み'}">${i + 1}</button>`).join('')}</div>`}
    <form id="question"><fieldset ${locked ? 'disabled' : ''}><legend tabindex="-1">${escape(q.prompt)}</legend>
      ${q.options.map((option, i) => `<label class="option"><input type="radio" name="answer" value="${i}" ${answers[index] === option ? 'checked' : ''} ${mini ? 'required' : ''}><span>${'アイウエ'[i]}　${escape(option)}</span></label>`).join('')}
    </fieldset>
    ${locked ? `<div class="feedback" role="status" tabindex="-1"><strong class="${result === '正解' ? 'good' : 'bad'}">${result}　${escape(q.answer)}</strong><p>${escape(q.explanation)}</p></div>` : ''}
    <div class="actions">
      ${mini ? `<button class="button" type="${locked ? 'button' : 'submit'}" ${locked ? 'id="mini-next"' : ''}>${locked ? (index + 1 === total ? '結果を見る' : '次の問題') : '答え合わせ'}</button>`
      : `${index ? '<button type="button" class="button secondary" id="previous">前の問題</button>' : ''}
        ${index + 1 < total ? '<button type="button" class="button" id="next">次の問題</button>' : ''}
        <button type="button" class="button secondary" id="submit-test">提出して採点</button>`}
    </div></form>
  </section>`;
  if (focus) app.querySelector(locked ? '.feedback' : 'legend').focus();
  function jump(i) {
    attempt.index = i;
    renderQuestion(true);
  }
  const form = document.querySelector('#question');
  form.addEventListener('change', event => {
    if (event.target.name !== 'answer') return;
    answers[index] = q.options[Number(event.target.value)];
    if (!mini) {
      app.querySelector('progress').value = answers.filter(value => value !== null).length;
      const jumpButton = app.querySelector('[data-jump="' + index + '"]');
      jumpButton.classList.add('answered');
      jumpButton.setAttribute('aria-label', '第' + (index + 1) + '問 回答済み');
    }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!mini || answers[index] === null) return;
    checked[index] = true;
    renderQuestion(true);
  });
  app.querySelectorAll('[data-jump]').forEach(button => button.addEventListener('click', () => jump(Number(button.dataset.jump))));
  app.querySelector('#previous')?.addEventListener('click', () => jump(index - 1));
  app.querySelector('#next')?.addEventListener('click', () => jump(index + 1));
  app.querySelector('#mini-next')?.addEventListener('click', () => index + 1 === total ? finishAttempt() : jump(index + 1));
  app.querySelector('#submit-test')?.addEventListener('click', () => {
    const missing = answers.filter(value => value === null).length;
    if (!missing || window.confirm('未回答が' + missing + '問あります。提出しますか？')) finishAttempt();
  });
}

function finishAttempt(expired = false) {
  if (!attempt) return;
  clearInterval(timer);
  const { questions, answers, heading, mini } = attempt;
  attempt = null;
  const correct = questions.filter((q, i) => q.answer === answers[i]).length;
  progressData.results.unshift({ date: new Date().toLocaleDateString('ja-JP'), label: heading, score: correct, total: questions.length });
  progressData.results = progressData.results.slice(0, 30);
  saveProgress();
  app.innerHTML = `<section class="panel quiz"><h1 tabindex="-1">${heading}の結果</h1>
    <p class="score">${correct} / ${questions.length} 問正解</p>${expired ? '<p>制限時間に達したため提出しました。</p>' : ''}
    <div class="actions"><button id="retry" type="button" class="button">もう一度設定する</button><a href="#study" class="button secondary">学習に戻る</a></div>
    <h2 class="section">解答と解説</h2>${questions.map((q, i) => `<article class="review">
      <h3><span class="${q.answer === answers[i] ? 'good' : 'bad'}">${q.answer === answers[i] ? '正解' : '×'}</span>　問 ${i + 1}　${escape(q.prompt)}</h3>
      <p>あなたの解答　${escape(answers[i] ?? '未回答')}<br>正答　${escape(q.answer)}</p><p>${escape(q.explanation)}</p>
    </article>`).join('')}</section>`;
  app.querySelector('#retry').addEventListener('click', () => testSetup(mini ? 'mini' : 'mock'));
  app.querySelector('h1').focus();
}

function pdfLink(doc, label) {
  const local = doc.local && '資料/' + doc.local.split('/').map(encodeURIComponent).join('/');
  const url = local || doc.url;
  const suffix = local ? '' : '（公式）';
  return url ? `<a class="button secondary" href="${escape(url)}" target="_blank" rel="noopener">${label}${suffix}</a>` : '';
}

function docTitle(doc) {
  return [doc.year === '年度不明' ? doc.year : doc.year + '年度', doc.season, doc.exam, doc.part, doc.kind].filter(Boolean).join(' ');
}

function showLibrary(papersOnly) {
  const documentExams = [...new Set(docs.map(doc => doc.exam))].sort((a,b) =>
    Number(b === priorityExamName) - Number(a === priorityExamName) || a.localeCompare(b, 'ja'));
  app.innerHTML = title(papersOnly ? '公開問題で模擬テスト' : 'PDF資料室', papersOnly
    ? '問題冊子を開き、時間を計って解答します。' : '試験、年度、資料種別を選ぶか、キーワードで検索できます。') +
    `<div class="toolbar" id="filters"><label>キーワード<input type="search" id="query" placeholder="例：FE 2024 科目B"></label>
    <label>試験<select id="doc-exam">${options(papersOnly && documentExams[0] === priorityExamName
      ? [priorityExamName, ['', 'すべて'], ...documentExams.slice(1)] : [['', 'すべて'], ...documentExams])}</select></label>
    <label>年度<select id="doc-year">${options([...new Set(docs.map(doc => doc.year))].sort().reverse(), 'すべて')}</select></label>
    ${papersOnly ? '' : `<label>種類<select id="doc-kind">${options([...new Set(docs.map(doc => doc.kind))], 'すべて')}</select></label>`}
    </div><p class="muted" id="matches" aria-live="polite"></p><div class="records" id="records"></div>
    <div class="actions section" id="pages"><button type="button" class="button secondary" id="prev-page">前のページ</button>
    <span id="page-number"></span><button type="button" class="button secondary" id="next-page">次のページ</button></div>`;
  let page = 0;
  const perPage = 24;
  const rows = app.querySelector('#records');
  function update(reset = false) {
    if (reset) page = 0;
    const terms = app.querySelector('#query').value.trim().toLowerCase().normalize('NFKC').split(/\s+/).filter(Boolean);
    const exam = app.querySelector('#doc-exam').value;
    const year = app.querySelector('#doc-year').value;
    const kind = papersOnly ? '問題冊子' : app.querySelector('#doc-kind').value;
    const filtered = docs.filter(doc => (!exam || doc.exam === exam) && (!year || doc.year === year) &&
      (!kind || doc.kind === kind) && terms.every(term =>
        (docTitle(doc) + ' ' + doc.filename + ' ' + doc.code).toLowerCase().normalize('NFKC').includes(term)));
    app.querySelector('#matches').textContent = filtered.length.toLocaleString('ja-JP') + '件の資料';
    rows.innerHTML = filtered.length ? filtered.slice(page * perPage, (page + 1) * perPage).map(doc => `
      <article class="record"><div><strong>${escape(docTitle(doc))}</strong><small>${escape(doc.filename)}</small></div><div class="actions">
      ${pdfLink(doc, 'PDFを開く')}
      ${doc.kind === '問題冊子' ? `<button type="button" class="button secondary" data-paper="${escape(doc.filename)}">演習</button>` : ''}
      </div></article>`).join('') : '<p class="panel">条件に一致する資料がありません。</p>';
    const pages = Math.ceil(filtered.length / perPage);
    app.querySelector('#pages').hidden = pages < 2;
    app.querySelector('#page-number').textContent = (page + 1) + ' / ' + pages;
    app.querySelector('#prev-page').disabled = page === 0;
    app.querySelector('#next-page').disabled = page + 1 >= pages;
  }
  app.querySelector('#filters').addEventListener('input', () => update(true));
  app.querySelector('#prev-page').addEventListener('click', () => { page--; update(); });
  app.querySelector('#next-page').addEventListener('click', () => { page++; update(); });
  rows.addEventListener('click', event => {
    const button = event.target.closest('[data-paper]');
    if (button) location.hash = 'paper/' + encodeURIComponent(button.dataset.paper);
  });
  update();
}

function paperSetup(filename) {
  const doc = docs.find(item => item.filename === filename && item.kind === '問題冊子');
  if (!doc) { app.innerHTML = title('問題冊子', '指定の資料が見つかりません。'); return; }
  app.innerHTML = title('公開問題で模擬テスト', escape(docTitle(doc))) +
    `<form id="paper-setup" class="panel setup"><div>${pdfLink(doc, '問題冊子を開く')}</div>
    <label>制限時間<select name="minutes">${minutesOptions([15, 30, 50, 60, 90, 100, 120, 150], 60)}</select></label>
    <p class="muted">PDFを別タブで参照できます。解答はこの画面にメモし、終了後に解答例と照合できます。</p>
    <div><button class="button">演習を開始</button></div></form>`;
  const form = app.querySelector('#paper-setup');
  form.addEventListener('submit', event => {
    event.preventDefault();
    paper = { doc, deadline: Date.now() + Number(form.elements.minutes.value) * 60000 };
    app.innerHTML = `<section class="panel quiz"><div class="quiz-head"><h1>公開問題演習</h1><div class="timer">残り <span id="clock" role="timer"></span></div></div>
      <p>${escape(docTitle(doc))}</p>${pdfLink(doc, '問題冊子を開く')}
      <p><label for="paper-answer">解答メモ（問番号と解答を入力）</label><textarea class="paper-answer" id="paper-answer" placeholder="問1　ア"></textarea></p>
      <button id="finish-paper" class="button" type="button">演習を終了</button>
    </section>`;
    app.querySelector('#finish-paper').addEventListener('click', () => finishPaper());
    startClock(paper, finishPaper);
  });
}

function finishPaper(expired = false) {
  if (!paper) return;
  clearInterval(timer);
  const { doc } = paper;
  paper = null;
  const text = app.querySelector('#paper-answer').value;
  const related = docs.filter(item => item.exam === doc.exam && item.year === doc.year &&
    item.season === doc.season && item.part === doc.part && ['解答例','採点講評','配点割合'].includes(item.kind));
  app.innerHTML = `<section class="panel quiz"><h1>公開問題演習の振り返り</h1><p>${escape(docTitle(doc))}</p>
    ${expired ? '<p>制限時間に達しました。</p>' : ''}
    <div class="actions">${pdfLink(doc, '問題冊子')}${related.map(item => pdfLink(item, item.kind)).join('')}</div>
    ${related.some(item => item.kind === '解答例') ? '' : '<p>この問題冊子に対応する解答例は資料一覧にありません。</p>'}
    <p><label for="paper-review">今回の解答メモ</label><textarea readonly class="paper-answer" id="paper-review"></textarea></p>
    <a class="button" href="#library/papers">問題冊子の一覧に戻る</a></section>`;
  app.querySelector('#paper-review').value = text;
}

function navigate() {
  clearInterval(timer);
  attempt = null;
  paper = null;
  const [page = 'home', raw = ''] = location.hash.slice(1).split('/');
  route = page || 'home';
  let detail = '';
  try { detail = decodeURIComponent(raw); } catch { /* 不正なハッシュは既定の画面に戻す。 */ }
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === '#' + route || (route === 'paper' && link.hash === '#library') ||
      (route === 'term' && link.hash === '#terms')) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (route === 'study') showStudy();
  else if (route === 'terms') showTerms(detail);
  else if (route === 'term') showTerm(detail);
  else if (route === 'mini' || route === 'mock') testSetup(route, detail);
  else if (route === 'library') showLibrary(detail === 'papers');
  else if (route === 'paper') paperSetup(detail);
  else showHome();
  window.scrollTo({ top: 0 });
}

window.addEventListener('hashchange', navigate);
navigate();
