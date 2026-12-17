// 휴대용 HTML 한 개를 생성한다. 빌드 시 외부 패키지와 네트워크를 쓰지 않는다.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8').replace(/\r\n?/g,'\n');
const hash=s=>"'sha256-"+crypto.createHash('sha256').update(s).digest('base64')+"'";
const js=['engine.js','files.js','app.js'].map(read).join('\n;\n');
const css=read('style.css');
if(/<\/script/i.test(js)||/<\/style/i.test(css))throw Error('코드 안의 태그를 검토해 주세요.');
const license=read('LICENSE').trim();
if(!license.startsWith('일모아(K-Operator) 비상업적 이용허락 1.0')||!license.includes('상업적 이용을 허용하지 않습니다.'))throw Error('비상업적 이용 조건을 확인하세요.');
const escaped=license.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const original=read('index.html');
const page=original.replace(/(<div tabindex="0" id="licenseText">)[\s\S]*?(<\/div>)/,(_,start,end)=>start+escaped+end);
if(!page.includes(escaped)||!page.includes('id="workspace" inert hidden')||!page.includes('id="acceptTerms"'))throw Error('이용 조건 표시 누락');
if(page!==original)fs.writeFileSync(path.join(__dirname,'index.html'),page);
const html=page
  .replace("script-src 'self'",()=> 'script-src '+hash(js))
  .replace("style-src 'self' 'unsafe-inline'",()=> "style-src "+hash(css)+"; style-src-attr 'unsafe-inline'")
  .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>')
  .replace(/<script src="engine.js"><\/script>[\s\S]*?<\/script>\s*<\/body>/,()=>'<script>'+js+'</script></body>');
if(/<script src|<link rel="stylesheet"/.test(html)||!html.includes(hash(js)))throw Error('독립 실행판 확인 실패');
fs.writeFileSync(path.join(__dirname,'일모아.html'),html);
console.log('일모아.html',Buffer.byteLength(html),'bytes');
