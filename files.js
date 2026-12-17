'use strict';
// HWPX에서 문단 텍스트만 읽는다. 스크립트와 외부 관계, 첨부 개체는 열지 않는다.
async function readLocal(file,kind) {
  if(!file || !file.size || file.size>8*1024*1024)throw Error('비어 있지 않은 8MB 이하 파일을 선택하세요.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(kind==='doc'&&/\.hwpx$/i.test(file.name))return readHwpx(bytes);
  if(!/\.(txt|md)$/i.test(file.name))throw Error('TXT 또는 HWPX 문서를 선택하세요. 구형 HWP는 한글에서 HWPX로 다시 저장하세요.');
  let result;
  try {result=new TextDecoder(bytes[0]===255&&bytes[1]===254?'utf-16le':'utf-8',{fatal:true}).decode(bytes)}
  catch {result=new TextDecoder('euc-kr',{fatal:true}).decode(bytes)}
  if(result.includes('\0')||!result.trim())throw Error('텍스트를 읽지 못했습니다.');
  return result;
}
async function readHwpx(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
  const fail=()=>{throw Error('지원하지 않는 HWPX 구조입니다. 본문을 복사해 붙여 넣어 주세요.')};
  let end=bytes.length-22;
  while(end>=0&&end>=bytes.length-65557&&u32(end)!==0x06054b50)end--;
  if(end<0||u32(end)!==0x06054b50||u16(end+10)>1200)fail();
  let p=u32(end+16),total=0;
  const parts=[];
  for(let i=0;i<u16(end+10);i++){
    if(p+46>end||u32(p)!==0x02014b50)fail();
    const len=u16(p+28);
    const path=new TextDecoder().decode(bytes.slice(p+46,p+46+len));
    const m=path.match(/^Contents\/section(\d+)\.xml$/);
    if(m){
      const method=u16(p+10),size=u32(p+24),compressed=u32(p+20),offset=u32(p+42);
      total+=size;
      if(total>10*1024*1024||parts.length>=64||(u16(p+8)&1)||![0,8].includes(method)||u32(offset)!==0x04034b50)fail();
      const start=offset+30+u16(offset+26)+u16(offset+28);
      if(start+compressed>u32(end+16))fail();
      parts.push({n:Number(m[1]),start,compressed,size,method,crc:u32(p+16)});
    }
    p+=46+len+u16(p+30)+u16(p+32);
  }
  if(!parts.length)fail();
  const lines=[];
  let count=0;
  for(const [i,part] of parts.sort((a,b)=>a.n-b.n).entries()){
    if(part.n!==i)fail();
    let data=bytes.subarray(part.start,part.start+part.compressed);
    if(part.method===8){
      const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      data=new Uint8Array(part.size);
      let pos=0;
      for await(const chunk of stream){
        if(pos+chunk.length>part.size)fail();
        data.set(chunk,pos);pos+=chunk.length;
      }
      if(pos!==part.size)fail();
    }
    if(data.length!==part.size)fail();
    let check=-1;
    for(const b of data){check^=b;for(let bit=0;bit<8;bit++)check=(check>>>1)^((check&1)?0xedb88320:0)}
    if((~check>>>0)!==part.crc)fail();
    const xml=new TextDecoder('utf-8',{fatal:true}).decode(data);
    if(/<!DOCTYPE|<!ENTITY|[\0]/i.test(xml))fail();
    const tree=new DOMParser().parseFromString(xml,'application/xml');
    if(tree.querySelector('parsererror'))fail();
    const paragraphs=new Map();
    for(const t of tree.getElementsByTagNameNS('*','t')){
      let parent=t.parentElement;
      while(parent&&parent.localName!=='p')parent=parent.parentElement;
      if(!parent)continue;
      count+=t.textContent.length;
      if(count>120000)throw Error('문서가 깁니다. 필요한 문단만 복사해 주세요.');
      let row=parent,cell=parent;
      while(row&&row.localName!=='tr')row=row.parentElement;
      while(cell&&cell.localName!=='tc')cell=cell.parentElement;
      const block=row||parent;
      if(!paragraphs.has(block))paragraphs.set(block,new Map());
      const cells=paragraphs.get(block),key=cell||parent;
      if(!cells.has(key))cells.set(key,new Map());
      const paras=cells.get(key);
      paras.set(parent,(paras.get(parent)||'')+t.textContent);
    }
    for(const cells of paragraphs.values()){
      const value=[...cells.values()].map(paras=>[...paras.values()].map(s=>s.trim()).filter(Boolean).join(' ')).join(' | ');
      if(value.trim())lines.push(value.trim());
    }
  }
  if(!lines.length)fail();
  return lines.join('\n');
}
