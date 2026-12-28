// index.html を変更せず、CDN参照を同梱ファイルに差し替えた app/ を作る
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'app');
const nm = path.join(root, 'node_modules');

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'vendor'), { recursive: true });
const copy = (from, to) => fs.cpSync(path.join(nm, from), path.join(out, 'vendor', to), { recursive: true });

copy('katex/dist', 'katex');
copy('mathlive', 'mathlive');
copy('docx/dist', 'docx');

const fonts = [['biz-udpgothic', [400, 700]], ['biz-udpmincho', [400, 700]], ['klee-one', [400, 600]]];
let fontLinks = '';
for (const [name, weights] of fonts) {
  copy(`@fontsource/${name}`, `fonts/${name}`);
  for (const w of weights) fontLinks += `<link rel="stylesheet" href="vendor/fonts/${name}/${w}.css">\n`;
}

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
// 見つからなければ失敗させる（index.html 更新時の差し替え漏れを防ぐ）
const replace = (pattern, value) => {
  if (!pattern.test(html)) throw new Error(`index.html に見つかりません: ${pattern}`);
  html = html.replace(pattern, () => value);
};
replace(/<link href="https:\/\/fonts\.googleapis\.com\/css2[^>]*>/, fontLinks);
html = html.replace(/<link rel="preconnect" href="https:\/\/fonts\.[^>]*>/g, '');
// 先頭の1件だけ差し替える（「配布用HTML書き出し」内のCDN参照は残す）
replace(/<link rel="stylesheet" href="https:\/\/cdn\.jsdelivr\.net\/npm\/katex@[^"]*">/, '<link rel="stylesheet" href="vendor/katex/katex.min.css">');
replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/katex@[^"]*katex\.min\.js/, 'vendor/katex/katex.min.js');
replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/mathlive@[^"]*/, 'vendor/mathlive/mathlive.min.js');
replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/docx@[^"]*/, 'vendor/docx/index.iife.js');
// Electron は prompt() 非対応のため、画面内ダイアログに置き換える
replace(/function builderAddFromLibrary\(\)\{/, `function mpPrompt(message){return new Promise(resolve=>{
    const d=document.createElement('dialog');d.style.cssText='max-width:560px;width:90%';
    const f=document.createElement('form');f.method='dialog';
    const p=document.createElement('div');p.textContent=message;p.style.cssText='white-space:pre-wrap;max-height:50vh;overflow:auto;margin-bottom:12px';
    const i=document.createElement('input');i.type='text';i.style.cssText='width:100%;margin-bottom:12px';
    const ok=document.createElement('button');ok.value='ok';ok.textContent='OK';
    const ng=document.createElement('button');ng.value='';ng.textContent='キャンセル';ng.formNoValidate=true;
    f.append(p,i,ok,' ',ng);d.append(f);document.body.append(d);
    d.addEventListener('close',()=>{const v=d.returnValue==='ok'?i.value:null;d.remove();resolve(v)});
    d.showModal();i.focus();
  })}
  async function builderAddFromLibrary(){`);
replace(/const q=prompt\('追加する問題/, "const q=await mpPrompt('追加する問題");
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log('app/ を作成しました');
