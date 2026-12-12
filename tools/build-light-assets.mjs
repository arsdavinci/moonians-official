// Run from the site root with Node 22+ and FFmpeg. Keep the original media.
import { globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

function encode(input, width, ...options) {
  return execFileSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-frames:v', '1', '-vf',
    'scale=' + width + ':-1:flags=lanczos', ...options, '-f', 'image2pipe', 'pipe:1'],
    { input, maxBuffer: 8 * 1024 * 1024, windowsHide: true });
}
function save(file, data) {
  mkdirSync(dirname(file), {recursive: true});
  writeFileSync(file, data);
}
function webp(file, output, width, quality) {
  save(output, encode(readFileSync(file), width, '-c:v', 'libwebp', '-quality', String(quality)));
}
webp('assets/moon-city.png', 'assets/moon-city.webp', 1915, 95);
for (const file of globSync('assets/friends/*.jpg')) {
  const name = basename(file, '.jpg');
  webp(file, 'assets/friends/thumb/' + name + '.webp', name.endsWith('-sheet') ? 360 : 600, 88);
}

// These GLBs have one JPEG at the start of buffer 0. Keep all meshopt and
// animation data byte for byte. Shift only references to the physical buffer.
const align = n => (n + 3) & ~3;
function mobileModel(file, size) {
  const src = readFileSync(file);
  const jsonEnd = 20 + src.readUInt32LE(12);
  const doc = JSON.parse(src.subarray(20, jsonEnd));
  const bin = src.subarray(jsonEnd + 8);
  assert.equal(doc.images.length, 1);
  assert.equal(doc.images[0].mimeType, 'image/jpeg');
  const view = doc.bufferViews[doc.images[0].bufferView];
  assert.equal(view.buffer, 0);
  assert.equal(view.byteOffset || 0, 0);
  assert.equal(bin.length, doc.buffers[0].byteLength);
  const oldEnd = align(view.byteLength);
  const jpg = encode(bin.subarray(0, view.byteLength), size, '-c:v', 'mjpeg', '-q:v', '3');
  const delta = align(jpg.length) - oldEnd;
  assert(delta < 0, file);
  view.byteLength = jpg.length;
  doc.buffers[0].byteLength += delta;
  for (const item of doc.bufferViews) {
    for (const ref of [item, item.extensions?.EXT_meshopt_compression]) {
      if (ref?.buffer !== 0 || ref === view) continue;
      assert(ref.byteOffset >= oldEnd);
      ref.byteOffset += delta;
    }
  }
  const json = Buffer.from(JSON.stringify(doc));
  const header = Buffer.alloc(20 + align(json.length) + 8, 32);
  src.copy(header, 0, 0, 20);
  header.writeUInt32LE(header.length + bin.length + delta, 8);
  header.writeUInt32LE(align(json.length), 12);
  json.copy(header, 20);
  header.writeUInt32LE(bin.length + delta, header.length - 8);
  header.write('BIN\0', header.length - 4);
  save(file.replace(/^assets[\\/]/, 'assets/mobile/'), Buffer.concat([header, jpg, Buffer.alloc(align(jpg.length) - jpg.length), bin.subarray(oldEnd)]));
}
for (const file of globSync('assets/city/{lm,cast,cars}/*.glb')) {
  if (basename(file) === 'zombie.glb') continue;
  mobileModel(file, basename(file) === 'anime.glb' ? 1024 : 512);
}
mobileModel('assets/models/pyonpy.glb', 1024);

execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', 'assets/game/play.mp4', '-an',
  '-vf', 'scale=640:360:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '26',
  '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'assets/game/play-mobile.mp4'], {windowsHide: true});
