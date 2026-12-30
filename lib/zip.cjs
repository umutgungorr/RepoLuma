'use strict';
const {inflateRawSync, crc32} = require('node:zlib');

// A deliberately small subset of ZIP. Never create files or follow archive links.
// Unknown formats, inconsistencies and budgets cause an incomplete scan.
function visitZip(data, visit) {
  const u16 = i => data.readUInt16LE(i);
  const u32 = i => data.readUInt32LE(i);
  function check(ok) { if (!ok) throw Error('unsupported archive'); }
  let end = data.length-22;
  const last = Math.max(0,end-65535);
  while (end>=last && (u32(end)!==0x06054b50 || end+22+u16(end+20)!==data.length)) end--;
  check(end>=last && u32(end+4)===0);
  const count=u16(end+10), central=u32(end+16);
  check(count>0 && count<=2000 && count===u16(end+8) && central+u32(end+12)===end);
  let pos=central, expanded=0, packed=0;
  const seen=new Set();
  const decoder=new TextDecoder('utf-8',{fatal:true});
  for(let i=0;i<count;i++){
    check(pos+46<=end && u32(pos)===0x02014b50);
    const method=u16(pos+10), flags=u16(pos+8), length=u32(pos+20), size=u32(pos+24);
    const offset=u32(pos+42), nameLen=u16(pos+28);
    const next=pos+46+nameLen+u16(pos+30)+u16(pos+32);
    check(next<=end && nameLen>0 && nameLen<=1024 && u16(pos+34)===0);
    check(!(flags & ~0x080e) && [0,8].includes(method));
    const mode=(u32(pos+38)>>>16)&0xf000;
    check([0,0x4000,0x8000].includes(mode));
    const raw=data.subarray(pos+46,pos+46+nameLen);
    const name=decoder.decode(raw).replaceAll('\\','/');
    check(!/[\x00-\x1f:]/.test(name) && !name.startsWith('/') && !name.split('/').some(s=>s==='.' || s==='..'));
    check(!seen.has(name.toLowerCase()));
    seen.add(name.toLowerCase());
    check(offset+30<=central && u32(offset)===0x04034b50 && u16(offset+8)===method &&
      u16(offset+6)===flags && u16(offset+26)===nameLen && data.subarray(offset+30,offset+30+nameLen).equals(raw));
    const start=offset+30+nameLen+u16(offset+28);
    packed+=length;expanded+=size;
    check(start+length<=central && packed<=data.length && size<=2097152 && expanded<=20*1024*1024);
    const bytes=data.subarray(start,start+length);
    const result=method===0 ? bytes : inflateRawSync(bytes,{maxOutputLength:Math.max(1,size)});
    check(result.length===size && crc32(result)===u32(pos+16));
    if (name.endsWith('/')) check(size===0);
    else visit(name,result);
    pos=next;
  }
  check(pos===end);
}
module.exports={visitZip};
