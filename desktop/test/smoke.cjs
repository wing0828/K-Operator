'use strict';
// Isolated Electron integration test. Never authorize a real screen, network turn, or microphone.
const {BrowserWindow}=require('electron');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {setTimeout:wait}=require('node:timers/promises');
const out=path.join(__dirname,'output');
async function start(app,boot){
  fs.mkdirSync(out,{recursive:true});
  const win=await boot();
  const web=win.webContents;
  const execute=script=>web.executeJavaScript(script);
  const click=id=>execute("document.getElementById('"+id+"').click()");
  const until=async(expr)=>{
    for(let i=0;i<400;i++){if(await execute(expr))return;await wait(100)}
    throw Error('timeout '+expr);
  };
  const save=async(id)=>{
    await wait(220);
    const image=await web.capturePage(undefined,{stayHidden:true,stayAwake:true});
    fs.writeFileSync(path.join(out,id+'.png'),image.toPNG());
  };
  const finished=async()=>{
    await until("!document.getElementById('run').disabled");
    const answer=await execute('document.getElementById("message").textContent');
    console.log(answer);
    return answer;
  };
  const errors=[];
  web.on('console-message',details=>{if(details.level==='error')errors.push(details.message)});
  try{
    await until("document.getElementById('terms').open && document.getElementById('licenseText').textContent.length>100");
    assert.equal(app.getName(),'코리아시바유즈');
    assert.equal(web.getTitle(),'코리아시바유즈 · 화면 도우미');
    assert.match(await execute("document.querySelector('.eyebrow').textContent"),/코리아시바유즈/);
    await assert.rejects(execute('ilmoa.status()'));
    await save('first');
    await click('accept');
    await until("!document.getElementById('workspace').hidden");
    assert.match(await finished(),/문서함.*찾았습니다/);
    assert.equal(await execute('document.querySelectorAll("#pointer ellipse").length'),1);
    assert.equal(await execute("document.getElementById('approve').hidden"),true);
    assert.match(await execute("document.querySelector('.brand').innerText"),/코리아시바유즈/);
    await save('guide');
    const say=text=>execute(`spoken(${JSON.stringify({text})})`).then(finished);
    const fillName=name=>execute("document.getElementById('callName').value="+JSON.stringify(name)+";document.getElementById('callName').dispatchEvent(new Event('input'))");
    assert.equal(await execute("localStorage.getItem('callName')"),null);
    await click('editName');await fillName('.*');await click('saveName');
    assert.equal(await execute("document.getElementById('nameDialog').open"),true);
    await fillName('보리');
    assert.match(await execute("document.getElementById('nameExample').innerText"),/보리야, 문서함/);
    await save('nickname');
    await click('saveName');
    assert.equal(await execute("localStorage.getItem('callName')"),'보리');
    await web.loadFile(path.join(__dirname,'../ui/index.html'));
    await until("document.getElementById('terms').open");
    await click('accept');await until("!document.getElementById('workspace').hidden");
    await finished();
    assert.match(await execute("document.getElementById('editName').innerText"),/보리/);
    assert.match(await say('보리야, 설정 버튼 찾아줘'),/설정.*찾았습니다/);
    assert.equal(await execute("document.getElementById('ask').value"),'설정 버튼 찾아줘');
    assert.match(await say('보리야, 멈춰'),/중단했습니다/);
    assert.match(await say('부리야 멈춰'),/중단했습니다/);
    assert.match(await say('보리야'),/요청도 함께/);
    assert.equal(await execute("document.getElementById('shot').hidden"),true);
    await click('editName');await fillName('하늘');await click('cancelName');
    assert.equal(await execute("localStorage.getItem('callName')"),'보리');
    await click('editName');await fillName('하늘');await click('saveName');
    assert.equal(await execute("localStorage.getItem('callName')"),'하늘');
    assert.match(await say('하늘아, 문서함 찾아줘'),/문서함.*찾았습니다/);
    await click('editName');await click('clearName');await click('saveName');
    assert.equal(await execute("localStorage.getItem('callName')"),null);
    console.log('PASS optional nickname, reload, voice command, stop, edit, cancel and clear');
    const practice=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/practice.html'));
    const before=await practice.webContents.executeJavaScript('document.getElementById("out").textContent');
    await click('act');await click('run');await finished();
    await until("document.getElementById('closeup').naturalWidth>=160&&!document.getElementById('closeup').hidden");
    await save('review');
    assert.equal(await execute("document.getElementById('approve').hidden"),false);
    assert.equal(await practice.webContents.executeJavaScript('document.getElementById("out").textContent'),before);
    await click('approve');await finished();await save('clicked');
    assert.equal(await execute("document.getElementById('closeup').hasAttribute('src')"),false);
    assert.equal(await practice.webContents.executeJavaScript('document.getElementById("out").textContent'),'선택한 항목 · 문서함');
    await execute("document.getElementById('ask').value='검색 열고 도움말 찾아줘'");
    await click('run');await finished();
    assert.equal(await execute('document.querySelector("#route [aria-current]").textContent'),'1  검색');
    await save('steps');
    await click('approve');await finished();
    assert.equal(await execute("document.getElementById('approve').textContent"),'다음 위치 찾기');
    await click('approve');assert.match(await finished(),/도움말.*찾았습니다/);
    assert.equal(await execute('document.querySelector("#route [aria-current]").textContent'),'2  도움말');
    assert.equal(await execute("document.getElementById('approve').hidden"),true);
    assert.equal(await practice.webContents.executeJavaScript('document.getElementById("out").textContent'),'선택한 항목 · 검색');
    await execute("document.getElementById('ask').value='설정 찾아줘'");
    await click('run');await finished();
    assert.equal(await execute("document.getElementById('approve').hidden"),false);
    await practice.webContents.executeJavaScript('document.querySelector("button").textContent="변경됨"');
    await wait(180);await click('approve');
    assert.match(await finished(),/바뀌어 클릭하지 않았습니다/);
    assert.equal(await practice.webContents.executeJavaScript('document.getElementById("out").textContent'),'선택한 항목 · 검색');
    await execute("document.getElementById('ask').value='일정 확인'");
    await click('run');await finished();
    assert.equal(await execute("document.getElementById('approve').hidden"),true);
    await execute("document.getElementById('provider').value='codex';document.getElementById('provider').dispatchEvent(new Event('change'))");
    await click('run');await finished();
    assert.equal(await execute("document.getElementById('approve').textContent"),'Codex로 보내기');
    await click('stop');
    assert.equal(await execute("document.getElementById('approve').hidden&&document.getElementById('shot').hidden"),true);
    assert.equal(await execute('ilmoa.listen()'),false);
    await assert.rejects(execute("ilmoa.find({text:'설정',id:'1',mode:'guide',provider:'local'})"));
    await assert.rejects(execute("ilmoa.apply('pretend')"));
    await click('tools');
    await execute("document.getElementById('ktext').value='한글\\nA';document.getElementById('ktext').dispatchEvent(new Event('input'))");
    await until("document.getElementById('counts').textContent.includes('나이스 9B')");
    await execute("document.getElementById('month').value='2027-07';document.getElementById('month').dispatchEvent(new Event('change'))");
    await until("document.getElementById('calendar').textContent.includes('19일  대체공휴일')");
    await wait(280);await save('tools');
    await click('document');
    let docs;
    for(let i=0;i<60&&!docs;i++){
      await wait(100);
      docs=BrowserWindow.getAllWindows().find(w=>decodeURI(w.webContents.getURL()).endsWith('/일모아.html')&&!w.webContents.isLoading());
    }
    assert.ok(docs,'document edition opened');
    assert.equal(await docs.webContents.executeJavaScript("document.getElementById('terms').open&&typeof window.ilmoa==='undefined'"),true);
    docs.close();
    const frames=await execute(`(async()=>{
      const ctx=new OfflineAudioContext(1,16000,16000);
      await ctx.audioWorklet.addModule('mic.js');
      const source=ctx.createOscillator(),node=new AudioWorkletNode(ctx,'ilmoa-mic');
      const blocks=[];
      node.port.onmessage=({data})=>blocks.push([data.length,data.some(x=>Math.abs(x)>.2)]);
      source.connect(node);node.connect(ctx.destination);source.start();
      await ctx.startRendering();await new Promise(resolve=>setTimeout(resolve,120));
      return blocks;
    })()`);
    assert.ok(frames.length>=32&&frames.every(([n,sound])=>n===480&&sound),'16 kHz audio blocks');
    const dir=process.env.ILMOA_BENCH_AUDIO;
    if(dir){
      for(const phrase of ['멈춰','설정 버튼 찾아줘']){
        const audio=fs.readFileSync(path.join(dir,phrase+'.f32')).toString('base64');
        const result=await execute("ilmoa.transcribe(new Float32Array(Uint8Array.from(atob('"+audio+"'),x=>x.charCodeAt(0)).buffer))");
        assert.equal(require('../lib/perception.cjs').clean(result.text),phrase.replaceAll(' ',''));
        assert.equal(result.control,phrase==='멈춰'?'stop':null);
      }
      console.log('PASS Korean speech through renderer, IPC, worker and command parser');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS isolated Electron practice and safeguards');
    app.exit(0);
  }catch(e){
    await save('failure').catch(()=>{});
    console.error(e.stack,errors);
    app.exit(1);
  }
}
module.exports={start};
