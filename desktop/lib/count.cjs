'use strict';
// NomaDamas/k-skill (MIT, third-party/k-skill.LICENSE). The UI uses four
// counters. Intl.Segmenter keeps Hangul clusters, emoji and CRLF together.
const segmenter=new Intl.Segmenter('ko',{granularity:'grapheme'});
function counts(text){
  let characters=0,nonspace=0,neis=0;
  for(const {segment:s} of segmenter.segment(text)){
    characters++;
    if(!/^\s+$/u.test(s))nonspace++;
    if(/^(?:\r\n|[\n\r\u2028\u2029])$/u.test(s))neis+=2;
    else if(/^[\x00-\x7F]+$/u.test(s))neis++;
    else if(/^[\p{Script=Hangul}\p{Mark}]+$/u.test(s)&&/\p{Script=Hangul}/u.test(s))neis+=3;
    else neis+=Buffer.byteLength(s);
  }
  return {characters,characters_without_whitespace:nonspace,bytes_utf8:Buffer.byteLength(text),bytes_neis:neis};
}
module.exports={counts};
