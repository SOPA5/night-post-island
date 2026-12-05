// Poly Haven(CC0) 모델·질감을 받아 웹용으로 줄인다: node tools/assets.mjs [id...]
// 결과: public/models/*.glb (meshopt + webp), public/textures/<id>_{diff,nor,arm}.webp
// 원본은 .cache/ (git 제외)에 둔다.
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

// [id, 질감 크기, 남길 정점 비율, 허용 오차, 블렌더 줄임 비율(무거운 모델만)]
export const MODELS = [
  ['island_tree_01', 512, 1, 0, 0.025],
  ['island_tree_02', 512, 1, 0, 0.025],
  ['shrub_01', 512, 0.12, 0.01],
  ['coast_rocks_01', 512, 1, 0, 0.03],
  ['boulder_01', 256, 1, 0, 0.04],
  ['rock_moss_set_01', 512, 0.5, 0.002],
  ['street_lamp_01', 512, 1, 0],
  ['Lantern_01', 256, 1, 0],
  ['wooden_crate_01', 512, 1, 0],
  ['Barrel_01', 512, 1, 0],
  ['lifebuoy', 256, 0.5, 0.001],
  ['ocean_buoy', 512, 0.5, 0.001],
  ['lateral_sea_marker', 512, 0.5, 0.001],
  ['ship_pinnace', 256, 1, 0, 0.08],
  ['postcard_set_01', 512, 1, 0],
  ['painted_wooden_bench', 512, 1, 0],
  ['standing_chalkboard_01', 512, 1, 0],
  ['korean_public_payphone_01', 256, 1, 0, 0.15],
  ['wicker_basket_01', 256, 0.3, 0.002],
];
// [id, 크기]
export const TEXTURES = [
  ['leafy_grass', 1024],
  ['coast_sand_01', 1024],
  ['stony_dirt_path', 1024],
  ['cliff_side', 512],
  ['weathered_planks', 1024],
  ['white_plaster_rough_01', 512],
  ['weathered_plank_siding', 512],
  ['clay_roof_tiles_02', 512],
  ['roof_slates_02', 512],
  ['dark_wooden_planks', 512],
];

const API = 'https://api.polyhaven.com/files/';
const UA = { 'User-Agent': 'night-post-island-asset-script' };
const get = async (url) => {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return Buffer.from(await r.arrayBuffer());
};
const save = async (path, url) => {
  if (existsSync(path)) return;
  await mkdir(path.replace(/[\\/][^\\/]+$/, ''), { recursive: true });
  await writeFile(path, await get(url));
};

async function model([id, size, ratio, error, blend]) {
  const files = await (await fetch(API + id, { headers: UA })).json();
  const g = files.gltf['1k'].gltf;
  const dir = `.cache/models/${id}`;
  await save(`${dir}/${id}.gltf`, g.url);
  for (const [rel, f] of Object.entries(g.include)) await save(`${dir}/${rel}`, f.url);
  const out = `public/models/${id}.glb`;
  await mkdir('public/models', { recursive: true });
  let src = `${dir}/${id}.gltf`;
  if (blend) {
    // 면마다 정점이 따로 있는 모델은 gltf-transform만으로 안 줄어서 블렌더로 먼저 합치고 줄인다
    await mkdir('.cache/blender', { recursive: true });
    const mid = `.cache/blender/${id}.glb`;
    execFileSync(process.env.BLENDER ?? 'blender', ['-b', '-P', 'tools/decimate.py', '--', src, mid, String(blend)], { stdio: 'pipe', shell: true });
    src = mid;
  }
  const args = ['gltf-transform', 'optimize', src, out, '--compress', 'meshopt', '--texture-compress', 'webp', '--texture-size', String(size)];
  if (ratio < 1) args.push('--simplify', 'true', '--simplify-ratio', String(ratio), '--simplify-error', String(error));
  else args.push('--simplify', 'false');
  execFileSync('npx', args, { stdio: 'pipe', shell: true });
  return (await stat(out)).size;
}

async function texture([id, size]) {
  const files = await (await fetch(API + id, { headers: UA })).json();
  let total = 0;
  for (const [map, key] of [['diff', 'Diffuse'], ['nor', 'nor_gl'], ['arm', 'arm']]) {
    const src = files[key]?.['1k']?.jpg?.url;
    if (!src) throw new Error(`${id}: ${key} 없음`);
    const raw = `.cache/textures/${id}_${map}.jpg`;
    await save(raw, src);
    const out = `public/textures/${id}_${map}.webp`;
    await mkdir('public/textures', { recursive: true });
    const s = map === 'diff' ? size : Math.min(size, 512); // 법선·거칠기는 반 크기로 충분
    await sharp(raw).resize(s, s).webp({ quality: map === 'diff' ? 82 : 75 }).toFile(out);
    total += (await stat(out)).size;
  }
  return total;
}

const only = process.argv.slice(2);
const pick = (list) => list.filter(([id]) => !only.length || only.includes(id));
let sum = 0;
for (const m of pick(MODELS)) {
  const s = await model(m); sum += s;
  console.log(`model ${m[0].padEnd(28)} ${(s / 1024).toFixed(0).padStart(6)} KB`);
}
for (const t of pick(TEXTURES)) {
  const s = await texture(t); sum += s;
  console.log(`tex   ${t[0].padEnd(28)} ${(s / 1024).toFixed(0).padStart(6)} KB`);
}
if (!only.length || only.includes('water')) {
  await save('public/textures/waternormals.jpg', 'https://raw.githubusercontent.com/mrdoob/three.js/r170/examples/textures/waternormals.jpg');
}
console.log(`합계 ${(sum / 1024 / 1024).toFixed(2)} MB`);
