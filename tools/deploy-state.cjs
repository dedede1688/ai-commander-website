/* 《AI指挥官》官网 · 发布内容指纹
 *
 * 用途：判断「线上是否已经是这份内容」。
 * 发布内容没变时，CI 可以跳过耗时 25~72 分钟的 CloudBase 上传（纯文档/纯工具的提交）。
 *
 * 用法：
 *   node tools/deploy-state.cjs fingerprint --dir _site
 *       打印发布包指纹（sha256）
 *   node tools/deploy-state.cjs check --dir _site --state deploy-state.txt
 *       exit 0 = 与记录一致（可跳过上传）；exit 1 = 有变化或无记录（需上传）
 *   node tools/deploy-state.cjs write --dir _site --out deploy-state.txt
 *       写出当前指纹（上传成功后调用）
 *   node tools/deploy-state.cjs --self-test
 *
 * 指纹算法与 tools/build-release-manifest.cjs 保持一致：
 *   遍历目录下所有文件 → 文本文件按 LF 归一化后算 sha256 → 按路径排序 → 拼成
 *   "路径:sha256\n" 逐行喂给一个 sha256。文本归一化保证 Windows/Linux 工作区一致；
 *   排序保证与文件系统返回顺序无关；不含时间戳，所以同一份内容永远得到同一个指纹。
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const TEXT = new Set(['.html', '.css', '.js', '.xml', '.txt', '.json', '.svg']);

function toLF(buf) {
  return Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
}

function hashFile(abs) {
  let buf = fs.readFileSync(abs);
  const ext = path.extname(abs).toLowerCase();
  if (TEXT.has(ext) || path.basename(abs) === 'CNAME') buf = toLF(buf);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function walk(dir, base = dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, base, acc);
    else if (entry.isFile()) acc.push(abs);
  }
  return acc;
}

function fingerprint(dir) {
  const abs = path.resolve(dir);
  if (!fs.existsSync(abs)) {
    console.error('发布目录不存在：' + dir);
    process.exit(2);
  }
  const lines = walk(abs)
    .map((f) => path.relative(abs, f).split(path.sep).join('/') + ':' + hashFile(f))
    .sort();
  return crypto.createHash('sha256').update(lines.join('\n') + '\n').digest('hex');
}

function readState(file) {
  try {
    return fs.readFileSync(path.resolve(file), 'utf8').trim();
  } catch {
    return null;
  }
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) { out[key] = next; i++; }
      else out[key] = true;
    } else out._.push(a);
  }
  return out;
}

function selfTest() {
  let bad = 0;
  const assert = (c, m) => { if (!c) { console.error('自测失败：' + m); bad++; } };
  assert(TEXT.has('.html') && TEXT.has('.css') && TEXT.has('.js'), '文本扩展名集合');
  assert(!TEXT.has('.png') && !TEXT.has('.pdf'), '二进制不进文本集合');
  const fp1 = fingerprint(path.join(__dirname, '..', 'docs'));
  const fp2 = fingerprint(path.join(__dirname, '..', 'docs'));
  assert(fp1 === fp2, '同一目录两次计算指纹一致');
  assert(/^[0-9a-f]{64}$/.test(fp1), '指纹是 64 位十六进制');
  console.log(bad ? '自测：存在失败项' : '自测：全部通过');
  if (bad) process.exit(1);
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--self-test')) return selfTest();

  const args = parseArgs(argv);
  const cmd = args._[0];
  const dir = args.dir || '_site';

  if (cmd === 'fingerprint') {
    console.log(fingerprint(dir));
    return;
  }
  if (cmd === 'write') {
    const out = args.out || 'deploy-state.txt';
    fs.writeFileSync(path.resolve(out), fingerprint(dir) + '\n', 'utf8');
    console.log('已记录指纹：' + path.resolve(out));
    return;
  }
  if (cmd === 'check') {
    const fp = fingerprint(dir);
    const state = readState(args.state || 'deploy-state.txt');
    if (!state) {
      console.log('无上次部署记录 → 需要上传（当前指纹 ' + fp + '）');
      process.exit(1);
    }
    if (state === fp) {
      console.log('发布内容与上次成功部署一致 → 可跳过上传（指纹 ' + fp + '）');
      process.exit(0);
    }
    console.log('发布内容有变化 → 需要上传（记录 ' + state.slice(0, 12) + '… / 当前 ' + fp.slice(0, 12) + '…）');
    process.exit(1);
  }
  console.error('用法：node tools/deploy-state.cjs fingerprint|check|write [--dir _site] [--state file] [--out file]');
  process.exit(2);
}

main();