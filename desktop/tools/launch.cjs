'use strict';
const {join,dirname}=require('node:path');
const fs=require('node:fs');
const {spawn}=require('node:child_process');
const electron=require('electron');
const version=require('electron/package.json').version;
// On Windows, a Documents folder with a package-specific ACL can prevent the
// Chromium sandbox from starting. Keep the runtime in the user's app directory.
function executable(){
  if(process.platform!=='win32'||!process.env.LOCALAPPDATA)return electron;
  const base=join(process.env.LOCALAPPDATA,'Programs','Ilmoa','electron-'+version);
  const file=join(base,'electron.exe');
  if(fs.existsSync(file)&&fs.existsSync(join(base,'version'))&&
    fs.readFileSync(join(base,'version'),'utf8').trim()===version)return file;
  fs.mkdirSync(dirname(base),{recursive:true});
  const temp=fs.mkdtempSync(join(dirname(base),'runtime-'));
  fs.cpSync(dirname(electron),temp,{recursive:true});
  fs.renameSync(temp,base);
  return file;
}
const args=process.argv.slice(2);
if(args.length>1||args.some(x=>!['--ilmoa-smoke','--ilmoa-bench','--ilmoa-request'].includes(x)))throw Error('지원하지 않는 시작 옵션입니다.');
const child=spawn(executable(),[join(__dirname,'../..'),...args],{stdio:'inherit',windowsHide:args.length>0});
child.on('exit',code=>{process.exitCode=code??1});
process.on('SIGINT',()=>child.kill());
