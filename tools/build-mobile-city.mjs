// Run from the site root with Node 22+. Repack the static meshopt city without
// touching encoded vertex data. Keep the same anchors, routes and near geometry.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';

const src = readFileSync('assets/city/pastel-moon-city.glb');
const end = 20 + src.readUInt32LE(12);
const doc = JSON.parse(src.subarray(20, end));
assert(!doc.animations && !doc.skins && !doc.images);
assert.equal(doc.nodes.filter(n => n.mesh != null).length, doc.meshes.length);
const align = n => (n + 3) & ~3;
const views = [], accessors = [], meshes = [], chunks = [];
let offset = 0, decoded = 0;
const remap = new Map();
function keep(index) {
  if (remap.has(index)) return remap.get(index);
  const acc = structuredClone(doc.accessors[index]);
  const view = structuredClone(doc.bufferViews[acc.bufferView]);
  const enc = view.extensions.EXT_meshopt_compression;
  assert.equal(enc.buffer, 0);
  assert.equal(view.buffer, 1);
  const start = end + 8 + (enc.byteOffset || 0);
  chunks.push(src.subarray(start, start + enc.byteLength), Buffer.alloc(align(enc.byteLength) - enc.byteLength));
  enc.byteOffset = offset;
  offset += align(enc.byteLength);
  view.byteOffset = decoded;
  decoded += align(view.byteLength);
  acc.bufferView = views.push(view) - 1;
  remap.set(index, accessors.push(acc) - 1);
  return remap.get(index);
}
for (const node of doc.nodes) {
  if (node.mesh == null) continue;
  // Omit the lower level under the fog and windows already hidden by skinCity.
  if (node.name === 'City_Lower') { delete node.mesh; continue; }
  const mesh = structuredClone(doc.meshes[node.mesh]);
  const far = node.name === 'City_Far';
  if (far) mesh.primitives = mesh.primitives.filter(p => !/M_W_/.test(doc.materials[p.material].name));
  for (const p of mesh.primitives) {
    // Only the facade shader uses model UVs. Floor tiles use world coordinates.
    if (!far || /^M_(N_|ROAD$)/.test(doc.materials[p.material].name)) delete p.attributes.TEXCOORD_0;
    for (const key in p.attributes) p.attributes[key] = keep(p.attributes[key]);
    p.indices = keep(p.indices);
  }
  node.mesh = meshes.push(mesh) - 1;
}
Object.assign(doc, {meshes, accessors, bufferViews: views});
doc.buffers[0].byteLength = offset;
doc.buffers[1].byteLength = decoded;
const json = Buffer.from(JSON.stringify(doc));
const header = Buffer.alloc(20 + align(json.length) + 8, 32);
src.copy(header, 0, 0, 20);
header.writeUInt32LE(header.length + offset, 8);
header.writeUInt32LE(align(json.length), 12);
json.copy(header, 20);
header.writeUInt32LE(offset, header.length - 8);
header.write('BIN\0', header.length - 4);
const result = Buffer.concat([header, ...chunks]);
assert.equal(result.length, header.length + offset);
mkdirSync('assets/mobile/city', {recursive:true});
writeFileSync('assets/mobile/city/pastel-moon-city.glb', result);
console.log(src.length, '->', result.length);
