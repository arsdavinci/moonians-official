// Run from the site root. node tools/build-pyonpy.mjs original.glb path/to/gltfpack/cli.js
// Requires FFmpeg and gltfpack 1.3.0. The artist's original stays outside the website.
import {existsSync,readFileSync,writeFileSync,mkdirSync,mkdtempSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

const [source,packer]=process.argv.slice(2);
const master=readFileSync(source);
const jsonEnd=20+master.readUInt32LE(12);
const src=JSON.parse(master.subarray(20,jsonEnd));
const bytes=master.subarray(jsonEnd+8);
assert.equal(src.images.length,9);
assert.equal(src.meshes.length,4);
assert.equal(src.buffers.length,1);
const first=Math.min(...src.images.map(image=>src.bufferViews[image.bufferView].byteOffset));
const aligned=n=>(n+3)&~3;
const scratch=mkdtempSync(join(tmpdir(),'pyonpy-'));
const intermediate=join(scratch,'repacked.glb');

function build(mobile){
  const doc=structuredClone(src), data=[bytes.subarray(0,first)];
  let offset=first;
  // This export places the nine large images after all geometry and animation data.
  for (const accessor of doc.accessors) {
    const v=doc.bufferViews[accessor.bufferView];
    assert((v.byteOffset??0)+v.byteLength<=first);
  }
  const widths=mobile ? [0,512,0,1024,0,0,384,0,1024] : [256,1024,512,2048,512,256,512,512,1536];
  for(const material of doc.materials){
    if(!mobile) continue;
    delete material.normalTexture;
    const pbr=material.pbrMetallicRoughness;
    delete pbr.metallicRoughnessTexture;
    pbr.metallicFactor=0;
    pbr.roughnessFactor=.65;
  }
  for(const [i,img] of doc.images.entries()){
    const view=doc.bufferViews[img.bufferView];
    const png=bytes.subarray(view.byteOffset,view.byteOffset+view.byteLength);
    const end=png.lastIndexOf(Buffer.from('49454e44ae426082','hex'));
    assert(end>0);
    const input=png.subarray(0,end+8);

    const jpg=widths[i] ? execFileSync('ffmpeg',['-v','error','-i','pipe:0','-frames:v','1',
      '-vf','scale='+widths[i]+':-1:flags=lanczos','-c:v','mjpeg','-q:v',mobile?'4':'3','-f','image2pipe','pipe:1'],
      {input,windowsHide:true,maxBuffer:8*1024*1024}) : input;
    if(widths[i])img.mimeType='image/jpeg';
    view.byteOffset=offset;
    view.byteLength=jpg.length;
    data.push(jpg,Buffer.alloc(aligned(jpg.length)-jpg.length));
    offset+=aligned(jpg.length);
  }
  if(mobile){
    const keep = widths.flatMap((w,i)=>w?[i]:[]);
    doc.images=keep.map(i=>doc.images[i]);
    doc.textures=keep.map((i,source)=>({...doc.textures[i],source}));
    for (const m of doc.materials) {
      const color=m.pbrMetallicRoughness.baseColorTexture;
      color.index=keep.indexOf(color.index);
      assert(color.index>=0);
    }
  }
  doc.buffers[0].byteLength=offset;
  const json=Buffer.from(JSON.stringify(doc));
  const header=Buffer.alloc(28+aligned(json.length),32);
  master.copy(header,0,0,20);
  header.writeUInt32LE(header.length+offset,8);
  header.writeUInt32LE(aligned(json.length),12);
  json.copy(header,20);
  header.writeUInt32LE(offset,header.length-8);
  header.write('BIN\0',header.length-4);
  writeFileSync(intermediate,Buffer.concat([header,...data]));
  const folder=mobile?'assets/mobile/models':'assets/models';
  mkdirSync(folder,{recursive:true});
  const output=folder+'/pyonpy-hat.glb';
  const simplify=mobile?['-si','0.007','-se','0.005','-sp']:['-si','0.014','-se','0.002'];
  execFileSync(process.execPath,[packer,'-i',intermediate,'-o',output,'-cc','-vp','16',...simplify,'-v'],{stdio:'inherit',windowsHide:true});
  const file=readFileSync(output);
  const result=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));
  assert.deepEqual(result.animations.map(c=>c.name),src.animations.map(c=>c.name));
  assert.equal(result.images.length,mobile?4:9);
  console.log(output,file.length);
}
try {build(true);build(false);}
finally {if (existsSync(intermediate)) unlinkSync(intermediate);rmdirSync(scratch);}
