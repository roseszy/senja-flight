// Senja Flight — shared tuning constants, mission data and palette.
// One place for every number the rest of the game reads, so balancing is a
// single edit here instead of a hunt through the flight model and the HUD.
export const WORLD = {
  islandRadius: 1000,
  oceanLevel: 0,
  runwayElevation: 6,
  runway: { x: 0, z: 420, length: 620, width: 34, headingDeg: 90 },
  mountain: { x: 700, z: -600, height: 130, radius: 150 },
  seed: 20261126,
};

export const PLANE = {
  maxSpeed: 95, // m/s at full throttle, level flight
  stallSpeed: 24, // below this the wing stops flying
  rotateSpeed: 30, // speed where the nose can lift off the runway
  accel: 0.32, // throttle response, fraction of speed gap per second
  drag: 0.05, // extra drag, fraction of speed per second
  climbFactor: 0.9, // how much of pitch becomes vertical speed
  sinkRate: 9, // m/s lost when stalled and airborne
  rollRate: 1.7, // rad/s toward the target bank
  maxBank: 1.05, // rad, about 60 degrees
  pitchRate: 1.1, // rad/s toward the target pitch
  maxPitchUp: 0.55,
  maxPitchDown: -0.45,
  turnFactor: 0.9, // banked-turn coordination
  rudderRate: 0.25, // rad/s of heading from rudder alone
  gearHeight: 1.6, // wheels below the aircraft origin
  fuelDrain: 0.55, // percent per second at full throttle
  fuelIdle: 0.06, // percent per second at idle
  fuelStart: 100,
};

export const SCORE = {
  takeoff: 50,
  ring: 100,
  landing: 200,
  fuelBonusPerPercent: 2, // times remaining fuel percent at landing
  timeBonusMax: 300, // seconds counted down from this for the bonus
  timeBonusPerSecond: 1,
};

// The ring course: six glowing gates around the island, flown in order.
// Altitudes clear the local ground by a wide margin; the third gate swings
// wide of the mountain, and the last lines the pilot up with the runway.
export const RING_COURSE = [
  { x: 520, y: 60, z: 420 },
  { x: 700, y: 85, z: 0 },
  { x: 150, y: 130, z: -550 },
  { x: -250, y: 90, z: -550 },
  { x: -650, y: 70, z: -50 },
  { x: -500, y: 55, z: 420 },
];

export const RING_RADIUS = 16;

export const PALETTE = {
  skyTop: 0x2a2350, // deep indigo dusk
  skyMid: 0x8a4a6b, // mauve band
  skyHorizon: 0xff9a52, // burning orange sunset
  fog: 0xe08a5a, // warm haze between island and sky
  sun: 0xffb347,
  ocean: 0x1d4e6b, // deep teal water
  sand: 0xe8cf9a,
  grass: 0x5d8a4a,
  rock: 0x7a6a58,
  runway: 0x3a3f46,
  runwayLine: 0xf2f0e4,
  planeOrange: 0xe86a2c,
  planeCream: 0xf7ead2,
  planeWhite: 0xf4f1e8,
  ringNext: 0xffb02e, // amber, the gate to fly through now
  ringDone: 0x46d17c, // green, already flown
};

export const CAMERA = {
  chaseDistance: 15,
  chaseHeight: 4.6,
  chaseLag: 5.5, // how fast the chase camera catches up
  cockpitForward: 0.9, // over the canopy, clear of the spinning prop
  cockpitUp: 1.35,
};
