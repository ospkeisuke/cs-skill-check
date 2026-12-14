const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const run = promisify(execFile);
const root = path.resolve(__dirname, '..');
const library = path.join(root, '資料');
const exams = {
  ip: 'ITパスポート', sg: '情報セキュリティマネジメント', fe: '基本情報技術者',
  ap: '応用情報技術者', st: 'ITストラテジスト', sa: 'システムアーキテクト',
  nw: 'ネットワークスペシャリスト', db: 'データベーススペシャリスト',
  es: 'エンベデッドシステムスペシャリスト', sm: 'ITサービスマネージャ',
  au: 'システム監査技術者', pm: 'プロジェクトマネージャ', sc: '情報処理安全確保支援士',
  sc_old: '情報セキュリティスペシャリスト', su: '情報セキュリティアドミニストレータ',
  sw: 'ソフトウェア開発技術者', ad: '初級システムアドミニストレータ',
  koudo: '高度試験 共通', all: '試験共通・その他',
};
const sources = [
  ['ipa.go.jp.html', 'https://www.ipa.go.jp/shiken/mondai-kaiotu/'],
  ['jitec.ipa.go.jp.html', 'https://www3.jitec.ipa.go.jp/JitesCbt/html/openinfo/'],
];
const parts = { am: '午前', am1: '午前Ⅰ', am2: '午前Ⅱ', pm: '午後', pm1: '午後Ⅰ', pm2: '午後Ⅱ',
  kamoku_a: '科目A', kamoku_b: '科目B' };
const kinds = { qs: '問題冊子', ans: '解答例', cmnt: '採点講評', haiten: '配点割合' };
const seasons = { a: '秋期', h: '春期', tokubetsu: '特別', s: '特別' };
const catalog = new Map();
const alternatives = new Map();
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function getEntry(filename, label = '', contextYear = '', url = '') {
  const match = filename.match(/^(\d{4})[hr]\d{2}([a-z]*)[_-](.+)\.pdf$/i);
  const [, year = contextYear || '年度不明', seasonCode = '', stem = ''] = match || [];
  const syllabus = filename.match(/^syllabus_([a-z]+)_/i);
  const examCode = syllabus?.[1]?.toLowerCase() || stem.toLowerCase().split('_')[0];
  const code = Object.hasOwn(exams, examCode) ? examCode : 'all';
  const suffix = stem.toLowerCase().split('_').at(-1);
  const part = parts[stem.toLowerCase().slice(examCode.length + 1, -(suffix.length + 1))] || '';
  const kind = syllabus ? 'シラバス'
    : /^(youkou|shiken_yougo)_/.test(filename) ? '試験要綱'
    : kinds[suffix] || Object.values(kinds).find(item => label.includes(item)) || 'その他資料';
  const season = seasons[seasonCode] || '';
  const yearLabel = /^\d{4}$/.test(year) ? year + '年度' : year;
  const exam = code === 'sc' && Number(year) < 2017 ? exams.sc_old : exams[code];
  const name = [yearLabel, season, exam, part, kind, filename.slice(0, -4)].filter(Boolean).join('_') + '.pdf';
  return { filename, year, season, code, exam, part, kind, name,
    relative: [exam, yearLabel, season || '期別なし', name].join('/'), urls: url ? [url] : [] };
}

for (const [htmlFile, base] of sources) {
  const html = fs.readFileSync(path.join(library, htmlFile), 'utf8');
  let year = '';
  for (const match of html.matchAll(/<h1\b[^>]*>([^<]+)<\/h1>|<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    if (match[1]) {
      year = match[1].match(/\d{4}(?=年度)/)?.[0] || year;
      continue;
    }
    if (!/\.pdf(?:[?#]|$)/i.test(match[2])) continue;
    const url = new URL(match[2].replace(/&amp;/g, '&'), base);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') continue;
    if (url.hostname !== 'ipa.go.jp' && !url.hostname.endsWith('.ipa.go.jp')) continue;
    url.protocol = 'https:';
    url.hash = '';
    const filename = decodeURIComponent(url.pathname.split('/').at(-1));
    const label = match[3].replace(/<[^>]+>/g, '');
    const entry = catalog.get(filename) || getEntry(filename, label, year);
    if (entry.urls.length && !entry.urls.includes(url.href)) {
      alternatives.set(url.href, getEntry(filename, label, year, url.href));
    }
    if (!entry.urls.includes(url.href)) entry.urls.push(url.href);
    catalog.set(filename, entry);
  }
}

function isPdf(file) {
  try {
    const fd = fs.openSync(file, 'r');
    try {
      const bytes = Buffer.alloc(5);
      return fs.readSync(fd, bytes, 0, 5, 0) === 5 && bytes.toString() === '%PDF-';
    } finally { fs.closeSync(fd); }
  } catch { return false; }
}

function preserveCopy(source, entry) {
  const dest = path.join(library, entry.relative);
  if (!fs.existsSync(dest) && isPdf(source)) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.renameSync(source, dest);
    return;
  }
  const identical = isPdf(dest) && hash(source) === hash(dest);
  const folder = path.join(library, identical ? '重複ファイル' : '要確認', entry.exam, String(entry.year));
  fs.mkdirSync(folder, { recursive: true });
  const name = entry.name.replace(/\.pdf$/, '');
  const copy = path.join(folder, name + '_' + path.basename(source));
  if (!fs.existsSync(copy)) fs.renameSync(source, copy);
}

async function download(entry) {
  const dest = path.join(library, entry.relative);
  if (isPdf(dest) || !entry.urls.length) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const temp = dest + '.partial';
  for (const url of entry.urls) {
    try {
      await run('curl.exe', ['--fail', '--location', '--silent', '--show-error', '--connect-timeout',
        '16', '--max-time', '110', '--retry', '1', '--retry-max-time', '110', '--output', temp, url], { windowsHide: true });
      if (!isPdf(temp)) throw new Error('PDFヘッダーが見つかりません');
      fs.renameSync(temp, dest);
      entry.downloadedFrom = url;
      delete entry.error;
      return;
    } catch (error) {
      entry.error = String(error.stderr || error.message).trim();
    } finally {
      if (fs.existsSync(temp)) fs.unlinkSync(temp);
    }
  }
}

async function main() {
  const index = path.join(root, 'catalog.js');
  if (fs.existsSync(index)) {
    const previous = JSON.parse(fs.readFileSync(index, 'utf8').replace(/^window\.examCatalog = /, '').replace(/;\s*$/, ''));
    for (const { local, url, ...entry } of previous) {
      if (local && !catalog.has(entry.filename) && isPdf(path.join(library, local))) {
        catalog.set(entry.filename, { ...entry, relative: local, urls: url ? [url] : [] });
      }
    }
  }
  const local = fs.readdirSync(library).filter(name => /\.pdf$/i.test(name)).sort((a, b) => a.localeCompare(b));
  for (const filename of local) {
    const original = filename.replace(/ \(\d+\)(?=\.pdf$)/, '');
    if (!catalog.has(original)) catalog.set(original, getEntry(original));
  }
  console.log('資料名:', catalog.size, '固有URL:', [...catalog.values()].reduce((n, item) => n + item.urls.length, 0),
    '既存:', local.length);
  if (process.argv.includes('--inspect')) {
    const unusual = [...catalog.values()].filter(item => item.code === 'all' || item.kind === 'その他資料');
    console.log(unusual.slice(0, 100).map(item => [item.filename, item.year, item.kind].join(' ')).join('\n'));
    return;
  }
  for (const filename of local.filter(name => !/ \(\d+\)\.pdf$/i.test(name)).concat(local.filter(name => / \(\d+\)\.pdf$/i.test(name)))) {
    preserveCopy(path.join(library, filename), catalog.get(filename.replace(/ \(\d+\)(?=\.pdf$)/, '')));
  }
  const items = [...catalog.values()];
  const failed = [];
  function writeCatalog() {
    const docs = [];
    failed.length = 0;
    for (const entry of items) {
      const localFile = isPdf(path.join(library, entry.relative));
      const { filename, year, season, code, exam, part, kind, relative, urls, error, downloadedFrom } = entry;
      docs.push({ filename, year, season, code, exam, part, kind, local: localFile ? relative : '', url: downloadedFrom || urls[0] || '' });
      if (!localFile) failed.push({ filename, urls, error });
    }
    const temporary = index + '.tmp';
    fs.writeFileSync(temporary, 'window.examCatalog = ' + JSON.stringify(docs) + ';\n');
    fs.renameSync(temporary, index);
    return docs.length - failed.length;
  }
  console.log('再利用:', writeCatalog());
  if (process.argv.includes('--local-only')) return;
  let cursor = 0;
  let finished = 0;
  const pending = items.filter(item => !isPdf(path.join(library, item.relative)));
  await Promise.all(Array.from({ length: Math.min(pending.length, 8) }, async () => {
    while (cursor < pending.length) {
      const item = pending[cursor++];
      await download(item);
      finished += 1;
      const interval = pending.length < 100 ? 10 : 50;
      if (finished % interval === 0) console.log('取得済み:', writeCatalog(), '処理:', finished, '/', pending.length);
    }
  }));
  const aliasResults = [];
  if (process.argv.includes('--check-aliases')) {
    await Promise.all([...alternatives].map(async ([url, entry]) => {
      const primary = path.join(library, catalog.get(entry.filename).relative);
      const attach = new URL(url).pathname.split('/').at(-2);
      const variant = { ...entry, filename: entry.filename.replace(/\.pdf$/i, '_' + attach + '.pdf'),
        relative: entry.relative.replace(/\.pdf$/i, '_' + attach + '.pdf') };
      const variantFile = path.join(library, variant.relative);
      await download(variant);
      if (!isPdf(variantFile)) {
        aliasResults.push({ filename: entry.filename, url, error: variant.error });
        return;
      }
      if (isPdf(primary) && hash(primary) === hash(variantFile)) {
        fs.unlinkSync(variantFile);
        aliasResults.push({ filename: entry.filename, url, status: '同じ内容を格納済み' });
      } else {
        items.push(variant);
        aliasResults.push({ filename: entry.filename, url, status: '別版を格納', path: variant.relative });
      }
    }));
  }
  const report = path.join(library, 'ダウンロード結果.json');
  console.log('格納:', writeCatalog(), '取得できなかった資料:', failed.length, '別URLの照合:', aliasResults.length);
  fs.writeFileSync(report, JSON.stringify({ failed, aliasResults }, null, 2) + '\n');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
