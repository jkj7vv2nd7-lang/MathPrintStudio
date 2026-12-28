// 使い方: npm run release [-- patch|minor|major|1.4.0] [--dry-run]
const { execFileSync, execSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
process.chdir(path.join(__dirname, '..'));

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const run = (...a) => execFileSync('git', a, { stdio: 'inherit' });
const fail = m => { console.error('\n中止: ' + m); process.exit(1); };
const version = () => JSON.parse(fs.readFileSync('package.json', 'utf8')).version;

const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const bump = args.find(a => a !== '--dry-run');
if (bump && !/^(patch|minor|major|\d+\.\d+\.\d+)$/.test(bump)) fail('指定できるのは patch / minor / major / 1.4.0 の形式です');

if (git('branch', '--show-current') !== 'main') fail('main ブランチで実行してください');
if (git('status', '--porcelain')) fail('未コミットの変更があります。先にコミットしてください:\n' + git('status', '--short'));
run('fetch', '--quiet', '--tags', 'origin');
if (git('rev-list', '--count', 'HEAD..origin/main') !== '0') fail('GitHub側に新しい変更があります。git pull してください');

// リリース前に、配布用の変換が通るか確認する（npm ci 済みの場合のみ）
if (fs.existsSync('node_modules')) execSync('node desktop/prepare.js', { stdio: 'inherit' });

const tagExists = t => git('tag', '--list', t) !== '';
if (!bump && tagExists('v' + version())) fail(`v${version()} はリリース済みです。npm run release -- patch を使ってください`);

if (dry) {
  console.log(`\n確認のみ: 現在 ${version()}、指定 ${bump || '(現在の版のまま)'}。何も変更していません。`);
  process.exit(0);
}

if (bump && bump !== version()) {
  // bump は上で形式を検査済み
  execSync(`npm version ${bump} --no-git-tag-version`, { stdio: 'inherit' });
  run('add', 'package.json', 'package-lock.json');
  run('commit', '-m', `v${version()}`);
}
const tag = 'v' + version();
if (tagExists(tag)) fail(`${tag} はすでにあります`);
run('tag', '-a', tag, '-m', tag);
try {
  run('push', '--atomic', 'origin', 'main', tag);
} catch {
  git('tag', '-d', tag);
  fail('push に失敗しました。原因を解決してから、引数なしの npm run release で再実行してください');
}

const url = git('remote', 'get-url', 'origin').replace(/^git@github\.com:/, 'https://github.com/').replace(/\.git$/, '');
console.log(`\n${tag} を送信しました。ビルドが始まります。\n進行状況: ${url}/actions\n完成後:   ${url}/releases/tag/${tag}`);

// GitHub CLI (gh) があれば、完了まで表示する
if (spawnSync('gh', ['--version']).status === 0) {
  const sha = git('rev-parse', 'HEAD');
  for (let i = 0; i < 12; i++) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000);
    const r = spawnSync('gh', ['run', 'list', '--workflow', 'release.yml', '--commit', sha, '--branch', tag, '--json', 'databaseId', '--jq', '.[0].databaseId'], { encoding: 'utf8' });
    const id = (r.stdout || '').trim();
    if (id) process.exit(spawnSync('gh', ['run', 'watch', id, '--exit-status'], { stdio: 'inherit' }).status ?? 1);
  }
}
