import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import sharp from "sharp";

// Источники до сжатия лежат в исходном монтаже. Меняем только встроенные карты,
// сохраняя блоки Meshopt, авторскую анимацию, имена узлов и привязки материалов.
const maps = {
  'asset-redesign/benthos-colonies': 448, 'asset-redesign/bridge-fittings': 384,
  'asset-redesign/gull-flight': 640, 'asset-redesign/iceberg': 768,
  'asset-redesign/rift-foundation': 640,
  'cinematic/silver-fish-field': 128, 'cinematic/silver-fish-lod0': 512,
  'cinematic/polar-cod-lod0': 384, 'coastal-shelf': 512,
  'weight-of-silence/monoliths': 448,
};
const pad = (b,byte=0) => Buffer.concat([b,Buffer.alloc((4-b.length%4)%4,byte)]);
for (const [name, size] of Object.entries(maps)) {
  const path = 'public/models/'+name+'.glb';
  const original = execFileSync('git',['show','7b073f6:'+path],{maxBuffer: 8*1024*1024});
  const end = 20 + original.readUInt32LE(12);
  const doc = JSON.parse(original.subarray(20,end));
  const bin = original.subarray(end+8);
  const edits = [];
  for(const image of doc.images) {
    const view = doc.bufferViews[image.bufferView];
    if(view.buffer !== 0) throw Error(name);
    const start = view.byteOffset ?? 0;
    const raw = bin.subarray(start,start+view.byteLength);
    const pipeline = sharp(raw).resize({width:size,height:size,fit:'inside',withoutEnlargement:true});
    const options = {quality:86};
    const out = await (image.mimeType==='image/jpeg'?pipeline.jpeg(options):
      image.mimeType==='image/png'?pipeline.png():pipeline.webp(options)).toBuffer();
    if (out.length<raw.length) edits.push({start, size:Math.ceil(raw.length/4)*4, data:pad(out),view,length:out.length});
  }
  let previous=0;
  const pieces=[];
  for(const {start,size,data,view,length} of edits.sort((a,b)=>a.start-b.start)){
    if(start<previous)throw Error('Повторная ссылка на одну карту');
    pieces.push(bin.subarray(previous,start),data);
    previous=start+size;
    view.byteLength=length;
  }
  pieces.push(bin.subarray(previous));
  for (const v of doc.bufferViews) {
    for(const entry of [v,v.extensions?.EXT_meshopt_compression]) {
      if(entry?.buffer!==0 || !entry.byteOffset)continue;
      entry.byteOffset += edits.filter(e=>e.start<entry.byteOffset).reduce((s,e)=>s+e.data.length-e.size,0);
    }
  }
  const bytes = Buffer.concat(pieces);
  doc.buffers[0].byteLength=bytes.length;
  const json=pad(Buffer.from(JSON.stringify(doc)),32);
  const header=Buffer.from(original.subarray(0,20));
  const block=Buffer.from(original.subarray(end,end+8));
  block.writeUInt32LE(bytes.length);
  header.writeUInt32LE(28+json.length+bytes.length,8);
  header.writeUInt32LE(json.length,12);
  console.log(name,original.length,header.readUInt32LE(8));
  await writeFile(path,Buffer.concat([header,json,block,bytes]));
}
