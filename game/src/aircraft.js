// Senja Flight — the aircraft.
// A small sunset-orange prop plane built from primitives: capsule fuselage,
// tapered nose, glass canopy, swept wings with orange tips, tail feathers,
// a spinning propeller and fixed landing gear. It reads as a built machine,
// not a box, from chase distance and from the cockpit.
import * as THREE from 'three';
import { PALETTE } from './config.js';

function lambert(color) {
  return new THREE.MeshLambertMaterial({ color });
}

export function buildAircraft() {
  const group = new THREE.Group();
  const orange = lambert(PALETTE.planeOrange);
  const cream = lambert(PALETTE.planeCream);
  const white = lambert(PALETTE.planeWhite);
  const dark = lambert(0x2a2f36);
  const glass = new THREE.MeshPhongMaterial({
    color: 0x18242e, shininess: 140, specular: 0x9fc4dd,
  });

  // Fuselage: capsule along Z, nose toward -Z.
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.05, 4.6, 6, 12), orange);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.1;
  group.add(body);
  // Cream cheatline stripe along the side.
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.07, 1.07, 4.4, 12, 1, true), cream);
  stripe.rotation.x = Math.PI / 2;
  stripe.position.y = 0.1;
  stripe.scale.set(1, 1, 0.42);
  group.add(stripe);
  // Tapered nose cone.
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.6, 12), orange);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 0.1, -3.9);
  group.add(nose);
  // Glass canopy over the cockpit.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), glass);
  canopy.scale.set(0.92, 0.72, 1.7);
  canopy.position.set(0, 0.85, -1.2);
  group.add(canopy);
  // Main wing: long, thin, slight dihedral, orange tips.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.22, 2.3), white);
  wing.position.set(0, 0.05, -0.4);
  wing.rotation.z = 0.05;
  group.add(wing);
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.24, 2.3), orange);
    tip.position.set(side * 5.35, 0.32, -0.4);
    tip.rotation.z = side * 0.05;
    group.add(tip);
    // Navigation lights: red left, green right.
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 6),
      new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff2a2a : 0x2aff66 }),
    );
    lamp.position.set(side * 5.85, 0.34, -0.4);
    group.add(lamp);
  }
  // Tail: horizontal stabiliser and a tall fin with an orange flash.
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 1.3), white);
  tailplane.position.set(0, 0.25, 3.2);
  group.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.7, 1.5), orange);
  fin.position.set(0, 0.95, 3.25);
  fin.rotation.x = 0.25;
  group.add(fin);
  // Propeller: spinner cone plus two blades that spin around Z.
  const prop = new THREE.Group();
  prop.position.set(0, 0.1, -4.75);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 10), cream);
  spinner.rotation.x = -Math.PI / 2;
  prop.add(spinner);
  for (const angle of [0, Math.PI]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.4, 0.08), dark);
    blade.rotation.z = angle;
    blade.position.z = 0.15;
    prop.add(blade);
  }
  group.add(prop);
  // Fixed landing gear: two mains and a tail wheel.
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 6), dark);
    leg.position.set(side * 0.85, -0.95, -0.6);
    group.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 0.85, -1.5, -0.6);
    group.add(wheel);
  }
  const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 10), dark);
  tailWheel.rotation.z = Math.PI / 2;
  tailWheel.position.set(0, -1.35, 3.1);
  group.add(tailWheel);

  group.traverse((obj) => {
    if (obj.isMesh) obj.castShadow = false;
  });
  return { group, prop, canopy };
}
