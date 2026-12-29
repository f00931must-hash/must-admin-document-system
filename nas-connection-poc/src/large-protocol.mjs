export const sizes = [262144, 1048576];
export const chunkSize = 16384;
export const isLarge = type => ['large_begin','large_chunk','large_finish','large_read'].includes(type);
const hex = (value,n) => typeof value === 'string' && new RegExp('^[a-f0-9]{'+n+'}$').test(value);
const offset = n => Number.isInteger(n) && n >= 0 && n < 1048576 && n % chunkSize === 0;
export function largeRequest(m) {
 if(!isLarge(m.type)||typeof m.id!=='string'||!/^\w{1,64}$/.test(m.id))throw Error('Invalid request');
 const out={type:m.type,id:m.id};
 if(m.type==='large_begin'){
  if(!sizes.includes(m.size)||!hex(m.sha256,64))throw Error('Invalid size or hash');
  return {...out,size:m.size,sha256:m.sha256};
 }
 if(!hex(m.fileid,32))throw Error('Invalid file ID');out.fileid=m.fileid;
 if(m.type==='large_chunk'||m.type==='large_read'){
  if(!offset(m.offset))throw Error('Invalid offset');out.offset=m.offset;
 }
 if(m.type==='large_chunk'){
  if(typeof m.data!=='string'||m.data.length!==21848||!/^[A-Za-z0-9+/]*={0,2}$/.test(m.data)||atob(m.data).length!==chunkSize)throw Error('Invalid chunk');out.data=m.data;
 }
 return out;
}
export function largeResult(m,op){
 if(m.type!=='large_result'||m.op!==op||!hex(m.fileid,32)||!hex(m.sha256,64)||!sizes.includes(m.size))throw Error('Invalid result');
 const out={type:m.type,id:m.id,op,fileid:m.fileid,sha256:m.sha256,size:m.size};
 if(op==='large_read'){
  if(!offset(m.offset)||m.offset>=m.size||typeof m.data!=='string'||m.data.length!==21848||!/^[A-Za-z0-9+/]*={0,2}$/.test(m.data)||atob(m.data).length!==chunkSize)throw Error('Invalid read');
  out.offset=m.offset;out.data=m.data;
 }else if(op==='large_chunk'){
  if(!Number.isInteger(m.received)||m.received<chunkSize||m.received>m.size||m.received%chunkSize)throw Error('Invalid progress');out.received=m.received;
 }
 return out;
}
