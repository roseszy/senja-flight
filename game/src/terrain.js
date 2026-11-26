// Senja Flight — the island, the sea, the runway and the sunset sky.
// heightAt is the single source of truth: the mesh is displaced with it and
// the flight model reads the very same function for ground collisions, so
// what you see is exactly what you can land on.
import * as THREE from 'three';
import { WORLD, PALETTE } from './config.js';
import { fbm, mulberry32 } from './random.js';

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Ground height in metres at world (x, z). Negative means open water.
export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  // Island body: low rolling hills in the middle, falling away to the sea.
  // Kept low on purpose: the runway and the ring course sit above it, and
  // only the mountain is tall.
  const falloff = 1 - smoothstep(520, WORLD.islandRadius, r);
  let h = 34 * falloff + 10 * fbm(x, z, WORLD.seed) * falloff;
  // The mountain: one tall peak on the north-east side.
  const dm = Math.hypot(x - WORLD.mountain.x, z - WORLD.mountain.z);
  h += WORLD.mountain.height * Math.exp(-(dm * dm) / (2 * WORLD.mountain.radius * WORLD.mountain.radius));
  // The runway is a flat shelf on the south shore, blended at its edges.
  const rw = WORLD.runway;
  // Flatten the runway strip and its western approach corridor, so the
  // final approach flies over level ground instead of the island's rising
  // dome. Fully flat from x=-1000 to x=+290, tapering out by x=-1100
  // (island edge) and x=+370; |z-420| fully flat to 60 m, tapering to
  // open ground by 120 m. The corridor reads as the airfield clearing.
  const edgeWest = smoothstep(-1100, -1000, x);
  const edgeEast = smoothstep(rw.length / 2 + 60, rw.length / 2 - 20, x - rw.x);
  const edgeX = Math.min(edgeWest, edgeEast);
  const edgeZ = smoothstep(rw.width / 2 + 103, rw.width / 2 + 43, Math.abs(z - rw.z));
  const blend = edgeX * edgeZ;
  h = h * (1 - blend) + WORLD.runwayElevation * blend;
  // Below the shoreline the seabed drops away.
  if (r > WORLD.islandRadius) h -= (r - WORLD.islandRadius) * 0.08;
  return h;
}

function groundColor(h, slope, out) {
  // Sand near the water, grass on the flats, rock on the steep and high.
  if (h < 3.5) out.setHex(PALETTE.sand);
  else if (h > 78 || slope > 0.55) out.setHex(PALETTE.rock);
  else out.setHex(PALETTE.grass);
  // Slight variation so the island does not read as flat colour.
  const v = 0.92 + ((h * 7.13) % 1) * 0.14;
  out.multiplyScalar(v);
  return out;
}

function buildTerrainMesh() {
  const size = 2600;
  const segments = 110;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const color = new THREE.Color();
  const tmp = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    // Slope from a small forward sample, for the rock/grass split.
    const ahead = heightAt(x + 6, z + 6);
    const slope = Math.abs(ahead - h) / 8.5;
    groundColor(h, slope, color);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
    tmp.set(x, h, z);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = false;
  return mesh;
}

function runwayTexture() {
  // Asphalt with a dashed centreline and threshold bars, drawn once.
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#3a3f46';
  g.fillRect(0, 0, 128, 1024);
  g.fillStyle = '#454b54';
  for (let i = 0; i < 400; i += 1) {
    g.fillRect(Math.random() * 128, Math.random() * 1024, 2, 2);
  }
  g.fillStyle = '#f2f0e4';
  g.fillRect(4, 0, 5, 1024);
  g.fillRect(119, 0, 5, 1024);
  for (let y = 40; y < 1024; y += 96) g.fillRect(61, y, 6, 48);
  g.fillRect(14, 24, 100, 14);
  g.fillRect(14, 986, 100, 14);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

function buildRunway() {
  const rw = WORLD.runway;
  const geo = new THREE.PlaneGeometry(rw.width, rw.length);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshLambertMaterial({ map: runwayTexture() });
  const mesh = new THREE.Mesh(geo, mat);
  // Runway runs along X (heading east), so rotate the plane to match.
  mesh.rotation.y = Math.PI / 2;
  mesh.position.set(rw.x, WORLD.runwayElevation + 0.25, rw.z);
  return mesh;
}

function buildOcean() {
  const geo = new THREE.PlaneGeometry(6000, 6000);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshPhongMaterial({
    color: PALETTE.ocean,
    transparent: true,
    opacity: 0.94,
    shininess: 120,
    specular: 0xff9a52,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WORLD.oceanLevel;
  return mesh;
}

function buildSky(scene) {
  // A gradient dome: indigo overhead, mauve mid-band, burning orange at
  // the horizon, so the whole world sits inside one sunset.
  const geo = new THREE.SphereGeometry(4200, 24, 16);
  const top = new THREE.Color(PALETTE.skyTop);
  const mid = new THREE.Color(PALETTE.skyMid);
  const hor = new THREE.Color(PALETTE.skyHorizon);
  const colors = new Float32Array(geo.attributes.position.count * 3);
  const pos = geo.attributes.position;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i) / 4200; // -1 .. 1
    if (y > 0.25) c.copy(mid).lerp(top, (y - 0.25) / 0.75);
    else if (y > -0.05) c.copy(hor).lerp(mid, (y + 0.05) / 0.3);
    else c.copy(hor);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false });
  const dome = new THREE.Mesh(geo, mat);
  scene.add(dome);
  scene.fog = new THREE.Fog(PALETTE.fog, 700, 3800);
}

function buildSun(scene) {
  // Low sun disc in the west with a soft glow sprite and a warm light.
  const sunPos = new THREE.Vector3(-2600, 260, -900);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(150, 32),
    new THREE.MeshBasicMaterial({ color: PALETTE.sun, fog: false }),
  );
  disc.position.copy(sunPos);
  disc.lookAt(0, 120, 0);
  scene.add(disc);
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 256;
  glowCanvas.height = 256;
  const g = glowCanvas.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,190,90,0.85)');
  grad.addColorStop(0.4, 'rgba(255,140,70,0.35)');
  grad.addColorStop(1, 'rgba(255,140,70,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glowCanvas), fog: false, depthWrite: false }),
  );
  sprite.position.copy(sunPos);
  sprite.scale.set(1100, 1100, 1);
  scene.add(sprite);
  const light = new THREE.DirectionalLight(0xffb37a, 1.5);
  light.position.set(-1400, 420, -500);
  scene.add(light);
  scene.add(new THREE.HemisphereLight(0x8a6a9a, 0x4a3a2a, 0.85));
  return sunPos;
}

function buildPalms(scene) {
  // A loose grove on the south flats near the runway, plus a few on the
  // north beach. Trunks lean a little; crowns are squashed dark spheres.
  const rng = mulberry32(WORLD.seed + 77);
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 9, 6);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x7a5a3a });
  const crownGeo = new THREE.SphereGeometry(3.4, 8, 6);
  const crownMat = new THREE.MeshLambertMaterial({ color: 0x2f6b34 });
  const spots = [];
  for (let i = 0; i < 26; i += 1) {
    const x = -420 + rng() * 840;
    const z = 480 + rng() * 130;
    if (Math.abs(z - WORLD.runway.z) < 60) continue;
    spots.push([x, z]);
  }
  for (let i = 0; i < 8; i += 1) {
    spots.push([-700 + rng() * 1400, -780 + rng() * 90]);
  }
  for (const [x, z] of spots) {
    const y = heightAt(x, z);
    if (y < 2 || y > 40) continue;
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.set(x, y + 4.5, z);
    trunk.rotation.z = (rng() - 0.5) * 0.22;
    const crown = new THREE.Mesh(crownGeo, crownMat);
    crown.position.set(x + trunk.rotation.z * -8, y + 9.6, z);
    crown.scale.set(1.25, 0.55, 1.25);
    scene.add(trunk);
    scene.add(crown);
  }
}

function buildClouds(scene) {
  // Flat-bottomed sunset clouds: clusters of pale pink-white spheres.
  // Unlit, so they stay soft pink at sunset instead of going dark brown
  // on their shaded side.
  const rng = mulberry32(WORLD.seed + 913);
  const mat = new THREE.MeshBasicMaterial({ color: 0xf9d3b8, transparent: true, opacity: 0.9 });
  for (let i = 0; i < 18; i += 1) {
    const group = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p += 1) {
      const r = 18 + rng() * 26;
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
      s.position.set((rng() - 0.5) * 90, (rng() - 0.5) * 8, (rng() - 0.5) * 36);
      s.scale.y = 0.42;
      group.add(s);
    }
    group.position.set((rng() - 0.5) * 4200, 210 + rng() * 160, (rng() - 0.5) * 4200);
    scene.add(group);
  }
}

// Build the whole world and return handles the flight model needs.
export function buildWorld(scene) {
  buildSky(scene);
  const sunPos = buildSun(scene);
  scene.add(buildTerrainMesh());
  scene.add(buildOcean());
  scene.add(buildRunway());
  buildPalms(scene);
  buildClouds(scene);
  return { sunPos };
}
