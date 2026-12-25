/* 《AI指挥官》官网 · 工作进度门禁
 *
 * 把「干完活要写工作进度」从口头约定变成流水线上的硬拦截。
 *
 * 用法：node tools/check-progress.cjs [--self-test]
 *
 * 规则 A（形式校验，必过）
 *   1. docs/进度/ 下每个文件名匹配：YYYY年M月D号工作进度-NN[-主题].md
 *   2. 每个进度文件必须含五个必需段落：目标 / 做了什么 / 改了哪些文件 / 验证 / 遗留与下一步
 *   3. 同一日期的编号必须从 01 起连续、不得重复
 *
 * 规则 B（内容校验，必过）
 *   若本次改动（HEAD 提交 + 工作区未提交）触及「发布面」文件，
 *   却没有任何进度文件被同时新增或修改 → 失败，提示补写进度。
 *   发布面 = 根目录 *.html/*.css/*.js、robots.txt/sitemap.xml/CNAME、
 *            素材/、supply-chain/、release-manifest.json
 *   豁免：提交信息含 [skip-progress]
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const PROGRESS_DIR = path.join('docs', '进度');
const NAME_RE = /^(\d{4})年(\d{1,2})月(\d{1,2})号工作进度-(\d{2})(?:-[^/\\]+)?\.md$/;
const REQUIRED = ['目标', '做了什么', '改了哪些文件', '验证', '遗留与下一步'];
const SECTION_RE = {
  目标: /^(?:#{1,4}\s*|\*\*)\s*目标\s*(?:\*\*)?\s*[:：]?/m,
  做了什么: /^(?:#{1,4}\s*|\*\*)\s*做了什么\s*(?:\*\*)?\s*[:：]?/m,
  改了哪些文件: /^(?:#{1,4}\s*|\*\*)\s*改了哪些文件\s*(?:\*\*)?\s*[:：]?/m,
  验证: /^(?:#{1,4}\s*|\*\*)\s*验证\s*(?:\*\*)?\s*[:：]?/m,
  遗留与下一步: /^(?:#{1,4}\s*|\*\*)\s*遗留与下一步\s*(?:\*\*)?\s*[:：]?/m
};

const errors = [];
const err = (m) => errors.push(m);

function git(args) {
  try {
    // core.quotepath=false：中文路径必须原样输出，否则会被转义成八进制而匹配不上
    return execFileSync('git', ['-c', 'core.quotepath=false', ...args], {
      cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024
    });
  } catch {
    return '';
  }
}

/* ---------- 规则 A：形式校验 ---------- */
function checkForm() {
  const dir = path.join(ROOT, PROGRESS_DIR);
  if (!fs.existsSync(dir)) {
    err('缺少进度目录：' + PROGRESS_DIR + '（应至少有一个进度文件）');
    return;
  }
  const names = fs.readdirSync(dir).filter((n) => n.toLowerCase().endsWith('.md')).sort();
  if (!names.length) {
    err('进度目录为空：' + PROGRESS_DIR);
    return;
  }
  const byDate = new Map();
  for (const name of names) {
    const m = NAME_RE.exec(name);
    if (!m) {
      err('命名不合规：' + PROGRESS_DIR + '/' + name + '（应为 YYYY年M月D号工作进度-NN[-主题].md）');
      continue;
    }
    const date = m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0');
    const seq = Number(m[4]);
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date).push(seq);

    const text = fs.readFileSync(path.join(dir, name), 'utf8');
    for (const key of REQUIRED) {
      if (!SECTION_RE[key].test(text)) {
        err('缺少「' + key + '」段落：' + PROGRESS_DIR + '/' + name);
      }
    }
  }
  for (const [date, seqs] of byDate) {
    const sorted = [...seqs].sort((a, b) => a - b);
    if (new Set(sorted).size !== sorted.length) {
      err('编号重复：' + date + ' → ' + sorted.join(', '));
    }
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i] !== i + 1) {
        err('编号不连续（应从 01 起）：' + date + ' → ' + sorted.join(', '));
        break;
      }
    }
  }
}

/* ---------- 规则 B：内容校验 ---------- */
function isPublishSurface(rel) {
  const p = rel.split('\\').join('/');
  if (p === 'release-manifest.json') return true;
  if (p === 'robots.txt' || p === 'sitemap.xml' || p === 'CNAME') return true;
  if (p.startsWith('素材/') || p.startsWith('supply-chain/')) return true;
  if (p.includes('/')) return false; // 只有根目录的 html/css/js 属于发布面
  return /\.(html|css|js)$/i.test(p);
}

function changedFiles() {
  const set = new Set();
  // HEAD 提交改动的文件（浅克隆下也可用）
  for (const line of git(['show', '--name-only', '--pretty=format:', 'HEAD']).split('\n')) {
    const p = line.trim();
    if (p) set.add(p);
  }
  // 工作区未提交改动（含未跟踪）
  const raw = git(['status', '--porcelain', '-z']);
  for (const rec of raw.split('\0')) {
    if (!rec) continue;
    const p = rec.slice(3).trim();
    if (!p) continue;
    const arrow = p.indexOf(' -> ');
    set.add(arrow >= 0 ? p.slice(arrow + 4).trim() : p);
  }
  return [...set];
}

function checkContent() {
  const msg = git(['log', '-1', '--pretty=%B']);
  if (msg.includes('[skip-progress]')) {
    console.log('提交信息含 [skip-progress]，跳过内容校验。');
    return;
  }
  const changed = changedFiles();
  const touched = changed.filter(isPublishSurface);
  const progressTouched = changed.some((p) => {
    const n = p.split('\\').join('/');
    return n.startsWith(PROGRESS_DIR.split(path.sep).join('/') + '/');
  });
  if (!touched.length) return;
  if (progressTouched) return;
  err(
    '本次改动了发布面文件，但没有同步写工作进度：\n' +
      touched.slice(0, 12).map((p) => '  - ' + p).join('\n') +
      '\n请在 ' + PROGRESS_DIR + '/ 下新增或更新进度文件（命名 YYYY年M月D号工作进度-NN[-主题].md），' +
      '或在本次提交信息里加 [skip-progress] 显式豁免。'
  );
}

/* ---------- 自测 ---------- */
function selfTest() {
  const assert = (cond, msg) => {
    if (!cond) {
      console.error('自测失败：' + msg);
      process.exitCode = 1;
    }
  };
  assert(NAME_RE.test('2026年12月25号工作进度-01-工作区清理归档.md'), '命名匹配');
  assert(NAME_RE.test('2026年1月5号工作进度-02.md'), '不补零的月份日期');
  assert(!NAME_RE.test('工作进度.md'), '拒绝无日期命名');
  assert(!NAME_RE.test('2026年12月25号工作进度-1.md'), '拒绝未补零的编号');
  assert(isPublishSurface('index.html'), '根页面属发布面');
  assert(isPublishSurface('素材/广告/a.webp'), '素材属发布面');
  assert(isPublishSurface('supply-chain/index.html'), '子站属发布面');
  assert(isPublishSurface('release-manifest.json'), '发布锁属发布面');
  assert(isPublishSurface('robots.txt'), 'robots.txt 属发布面');
  assert(isPublishSurface('sitemap.xml'), 'sitemap.xml 属发布面');
  assert(isPublishSurface('CNAME'), 'CNAME 属发布面');
  assert(!isPublishSurface('tools/check-progress.cjs'), '工具不是发布面');
  assert(!isPublishSurface('docs/进度/x.md'), '文档不是发布面');
  assert(!isPublishSurface('AGENTS.md'), 'AGENTS.md 不是发布面');
  console.log(process.exitCode ? '自测：存在失败项' : '自测：全部通过');
}

if (process.argv.includes('--self-test')) {
  selfTest();
} else {
  checkForm();
  checkContent();
  console.log('工作进度门禁');
  console.log('='.repeat(56));
  if (errors.length) {
    for (const e of errors) console.log('  ✗ ' + e);
    console.log('\n门禁失败：进度未按规范记录，或改了发布面却没写进度。');
    process.exit(1);
  }
  console.log('通过：进度文件命名、结构、编号与本次改动记录均合规。');
}