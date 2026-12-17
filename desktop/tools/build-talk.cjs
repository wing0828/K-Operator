'use strict';
const {join}=require('node:path');
const {mkdirSync}=require('node:fs');
const {execFileSync}=require('node:child_process');
if(process.platform!=='win32')throw Error('Windows에서만 빌드합니다.');
const root=join(__dirname,'../..'),dir=join(root,'dist','native');
mkdirSync(dir,{recursive:true});
execFileSync(join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319','csc.exe'),[
  '/nologo','/optimize+','/codepage:65001','/platform:x64','/r:System.Web.Extensions.dll',
  '/out:'+join(dir,'TalkWindow.exe'),join(root,'desktop/native/TalkWindow.cs')
],{stdio:'inherit',windowsHide:true});
