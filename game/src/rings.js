// Senja Flight — the glowing ring course.
// Six gates around the island, flown in order. Each ring is a torus with a
// soft glow; the next one pulses amber, passed ones turn green. A pass is
// counted when the aircraft crosses the ring's plane inside its radius.
import * as THREE from 'three';
import { RING_COURSE, RING_RADIUS, PALETTE, WORLD } from './config.js';

// Round radial glow for the halo sprite, drawn once on a canvas so the
// gate reads as a soft round glow instead of a pale square. Guarded for
// non-DOM runtimes (the headless self-test imports this module in Node).
let glowTex = null;
function glowTexture() {
  if (glowTex || typeof document === 'undefined') return glowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

export class RingCourse {
  constructor(scene) {
    this.rings = RING_COURSE.map((pos, index) => {
      const centre = new THREE.Vector3(pos.x, pos.y, pos.z);
      // The gate faces the previous gate (or the runway for the first one),
      // so the pilot always flies through it, never across it edge-on.
      const from = index === 0
        ? new THREE.Vector3(0, WORLD.runwayElevation, WORLD.runway.z)
        : new THREE.Vector3(RING_COURSE[index - 1].x, RING_COURSE[index - 1].y, RING_COURSE[index - 1].z);
      const normal = centre.clone().sub(from).normalize();
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(RING_RADIUS, 1.6, 10, 40),
        new THREE.MeshBasicMaterial({ color: PALETTE.ringNext, transparent: true, opacity: 0.95 }),
      );
      mesh.position.copy(centre);
      mesh.lookAt(centre.clone().add(normal));
      scene.add(mesh);
      // Soft halo so the gate reads from far away at sunset.
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture(), color: PALETTE.ringNext, transparent: true, opacity: 0.5, depthWrite: false,
      }));
      halo.scale.set(RING_RADIUS * 3.4, RING_RADIUS * 3.4, 1);
      halo.position.copy(centre);
      scene.add(halo);
      return {
        index, centre, normal, mesh, halo,
        passed: false, prevSide: null, pulse: Math.random() * Math.PI * 2,
      };
    });
    this.nextIndex = 0;
  }

  reset() {
    this.nextIndex = 0;
    for (const ring of this.rings) {
      ring.passed = false;
      ring.prevSide = null;
      ring.mesh.material.color.setHex(PALETTE.ringNext);
      ring.halo.material.color.setHex(PALETTE.ringNext);
      ring.halo.material.opacity = 0.5;
    }
  }

  // Call every frame with the aircraft position. Returns the ring just
  // passed, or null. Only the next ring in order can be scored.
  update(position, time) {
    const ring = this.rings[this.nextIndex];
    if (!ring) return null;
    const side = Math.sign(position.clone().sub(ring.centre).dot(ring.normal)) || 1;
    if (ring.prevSide !== null && side !== ring.prevSide) {
      const lateral = position.clone().sub(ring.centre);
      lateral.addScaledVector(ring.normal, -lateral.dot(ring.normal));
      if (lateral.length() < RING_RADIUS) {
        ring.passed = true;
        ring.mesh.material.color.setHex(PALETTE.ringDone);
        ring.halo.material.color.setHex(PALETTE.ringDone);
        ring.halo.material.opacity = 0.12;
        this.nextIndex += 1;
        return ring;
      }
    }
    ring.prevSide = side;
    // Pulse the next gate so it draws the eye.
    const pulse = 0.75 + 0.25 * Math.sin(time * 3 + ring.pulse);
    ring.mesh.scale.setScalar(pulse);
    return null;
  }

  get passedCount() {
    return this.nextIndex;
  }

  get total() {
    return this.rings.length;
  }

  get done() {
    return this.nextIndex >= this.rings.length;
  }
}
