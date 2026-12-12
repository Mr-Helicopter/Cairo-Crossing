import * as THREE from 'three';
import { COLORS, FELUCCA_HALF_LENGTHS } from './constants.js';

function box(w, h, d, color) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color })
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createMicrobusMesh(variant = 0) {
  const group = new THREE.Group();

  // Main white body
  const body = box(2.04, 0.72, 0.78, COLORS.microbusBody);
  body.position.set(0, 0.5, 0);
  group.add(body);

  // Cairo stripe
  const stripeColor =
    COLORS.microbusStripes[Math.abs(variant) % COLORS.microbusStripes.length];
  const stripe = box(2.06, 0.14, 0.8, stripeColor);
  stripe.position.set(0, 0.44, 0);
  group.add(stripe);

  // Roof rack
  const rack = box(1.25, 0.08, 0.62, COLORS.lampPole);
  rack.position.set(-0.1, 0.9, 0);
  group.add(rack);

  // Windshield & side windows
  const windshield = box(0.1, 0.28, 0.68, COLORS.windowDark);
  windshield.position.set(0.98, 0.66, 0);
  group.add(windshield);

  const sideWin = box(1.35, 0.22, 0.8, COLORS.windowDark);
  sideWin.position.set(-0.15, 0.66, 0);
  group.add(sideWin);

  // Wheels
  const wheelCoords = [
    [-0.62, 0.14, 0.38],
    [0.62, 0.14, 0.38],
    [-0.62, 0.14, -0.38],
    [0.62, 0.14, -0.38],
  ];
  for (const [x, y, z] of wheelCoords) {
    const w = box(0.28, 0.28, 0.1, COLORS.wheel);
    w.position.set(x, y, z);
    group.add(w);
  }

  // Headlights (+X front)
  for (const z of [-0.24, 0.24]) {
    const hl = box(0.06, 0.12, 0.14, COLORS.headlight);
    hl.position.set(1.03, 0.3, z);
    group.add(hl);
  }

  // Brake lights (-X rear)
  const brakeOffMat = new THREE.MeshLambertMaterial({ color: COLORS.brakeOff });
  const brakeOnMat = new THREE.MeshLambertMaterial({
    color: COLORS.brakeOn,
    emissive: 0xaa0000,
  });
  const brakeGeo = new THREE.BoxGeometry(0.06, 0.14, 0.14);
  const brakeLights = [];
  for (const z of [-0.26, 0.26]) {
    const bl = new THREE.Mesh(brakeGeo, brakeOffMat);
    bl.position.set(-1.03, 0.32, z);
    group.add(bl);
    brakeLights.push(bl);
  }

  group.userData.setBraking = (isBraking) => {
    const mat = isBraking ? brakeOnMat : brakeOffMat;
    for (const bl of brakeLights) {
      bl.material = mat;
    }
  };

  return group;
}

export function createCarMesh(variant = 0) {
  const group = new THREE.Group();
  const bodyColor =
    COLORS.carBodies[Math.abs(variant) % COLORS.carBodies.length];

  // Lower body
  const lower = box(1.56, 0.36, 0.74, bodyColor);
  lower.position.set(0, 0.3, 0);
  group.add(lower);

  // Cabin
  const cabin = box(0.86, 0.28, 0.66, bodyColor);
  cabin.position.set(-0.08, 0.6, 0);
  group.add(cabin);

  // Front/rear windshields & side windows (roof stays bodyColor)
  const frontRearGlass = box(0.9, 0.18, 0.56, COLORS.windowDark);
  frontRearGlass.position.set(-0.08, 0.59, 0);
  group.add(frontRearGlass);

  const sideGlass = box(0.68, 0.18, 0.68, COLORS.windowDark);
  sideGlass.position.set(-0.08, 0.59, 0);
  group.add(sideGlass);

  // Wheels
  const wheelCoords = [
    [-0.48, 0.13, 0.36],
    [0.48, 0.13, 0.36],
    [-0.48, 0.13, -0.36],
    [0.48, 0.13, -0.36],
  ];
  for (const [x, y, z] of wheelCoords) {
    const w = box(0.26, 0.26, 0.1, COLORS.wheel);
    w.position.set(x, y, z);
    group.add(w);
  }

  // Headlights (+X front) & taillights (-X rear)
  for (const z of [-0.22, 0.22]) {
    const hl = box(0.06, 0.1, 0.14, COLORS.headlight);
    hl.position.set(0.79, 0.3, z);
    group.add(hl);

    const tl = box(0.06, 0.1, 0.14, COLORS.carTaillight);
    tl.position.set(-0.79, 0.3, z);
    group.add(tl);
  }

  return group;
}

export function createPoliceCarMesh() {
  const group = new THREE.Group();

  // Lower body
  const lower = box(1.64, 0.36, 0.76, COLORS.policeWhite);
  lower.position.set(0, 0.3, 0);
  group.add(lower);

  // Dark navy side stripe & hood/trunk accents
  const stripe = box(1.66, 0.1, 0.78, COLORS.policeNavy);
  stripe.position.set(0, 0.28, 0);
  group.add(stripe);

  const hoodAccent = box(0.46, 0.04, 0.74, COLORS.policeNavy);
  hoodAccent.position.set(0.56, 0.49, 0);
  group.add(hoodAccent);

  const trunkAccent = box(0.32, 0.04, 0.74, COLORS.policeNavy);
  trunkAccent.position.set(-0.62, 0.49, 0);
  group.add(trunkAccent);

  // Cabin
  const cabin = box(0.86, 0.28, 0.66, COLORS.policeWhite);
  cabin.position.set(-0.08, 0.6, 0);
  group.add(cabin);

  // Front/rear windshields & side windows
  const frontRearGlass = box(0.9, 0.18, 0.56, COLORS.windowDark);
  frontRearGlass.position.set(-0.08, 0.59, 0);
  group.add(frontRearGlass);

  const sideGlass = box(0.68, 0.18, 0.68, COLORS.windowDark);
  sideGlass.position.set(-0.08, 0.59, 0);
  group.add(sideGlass);

  // Wheels
  const wheelCoords = [
    [-0.5, 0.13, 0.37],
    [0.5, 0.13, 0.37],
    [-0.5, 0.13, -0.37],
    [0.5, 0.13, -0.37],
  ];
  for (const [x, y, z] of wheelCoords) {
    const w = box(0.26, 0.26, 0.1, COLORS.wheel);
    w.position.set(x, y, z);
    group.add(w);
  }

  // Headlights (+X front) & taillights (-X rear)
  for (const z of [-0.22, 0.22]) {
    const hl = box(0.06, 0.1, 0.14, COLORS.headlight);
    hl.position.set(0.83, 0.3, z);
    group.add(hl);

    const tl = box(0.06, 0.1, 0.14, COLORS.carTaillight);
    tl.position.set(-0.83, 0.3, z);
    group.add(tl);
  }

  // Roof lightbar
  const barMount = box(0.14, 0.06, 0.52, COLORS.lampPole);
  barMount.position.set(-0.06, 0.77, 0);
  group.add(barMount);

  const beaconGeo = new THREE.BoxGeometry(0.14, 0.09, 0.2);
  const redOnMat = new THREE.MeshLambertMaterial({
    color: COLORS.sirenRedOn,
    emissive: 0xcc1111,
  });
  const redOffMat = new THREE.MeshLambertMaterial({ color: COLORS.sirenRedOff });
  const blueOnMat = new THREE.MeshLambertMaterial({
    color: COLORS.sirenBlueOn,
    emissive: 0x1155cc,
  });
  const blueOffMat = new THREE.MeshLambertMaterial({ color: COLORS.sirenBlueOff });

  const redBeacon = new THREE.Mesh(beaconGeo, redOnMat);
  redBeacon.position.set(-0.06, 0.83, -0.15);
  group.add(redBeacon);

  const blueBeacon = new THREE.Mesh(beaconGeo, blueOffMat);
  blueBeacon.position.set(-0.06, 0.83, 0.15);
  group.add(blueBeacon);

  group.userData.setSirenPhase = (phase) => {
    redBeacon.material = phase ? redOnMat : redOffMat;
    blueBeacon.material = phase ? blueOffMat : blueOnMat;
  };

  return group;
}

export function createTuktukMesh(variant = 0) {
  const group = new THREE.Group();
  const canopyColor =
    COLORS.tuktukCanopies[Math.abs(variant) % COLORS.tuktukCanopies.length];

  // Chassis
  const base = box(1.06, 0.32, 0.66, COLORS.tuktukBody);
  base.position.set(0, 0.26, 0);
  group.add(base);

  // Canopy & front shield
  const canopy = box(0.86, 0.42, 0.62, canopyColor);
  canopy.position.set(-0.08, 0.63, 0);
  group.add(canopy);

  const frontShield = box(0.24, 0.45, 0.56, canopyColor);
  frontShield.position.set(0.4, 0.52, 0);
  group.add(frontShield);

  const windshield = box(0.08, 0.24, 0.46, COLORS.windowDark);
  windshield.position.set(0.49, 0.66, 0);
  group.add(windshield);

  // 3 wheels
  const frontWheel = box(0.24, 0.24, 0.1, COLORS.wheel);
  frontWheel.position.set(0.4, 0.12, 0);
  group.add(frontWheel);

  for (const z of [-0.32, 0.32]) {
    const rw = box(0.24, 0.24, 0.1, COLORS.wheel);
    rw.position.set(-0.34, 0.12, z);
    group.add(rw);
  }

  const hl = box(0.06, 0.1, 0.14, COLORS.headlight);
  hl.position.set(0.53, 0.34, 0);
  group.add(hl);

  return group;
}

export function createMotorbikeMesh(variant = 0) {
  const group = new THREE.Group();
  const frameColor =
    COLORS.bikeFrames[Math.abs(variant) % COLORS.bikeFrames.length];
  const riderColor =
    COLORS.bikeRiders[Math.abs(variant) % COLORS.bikeRiders.length];

  const frame = box(0.76, 0.24, 0.22, frameColor);
  frame.position.set(0, 0.28, 0);
  group.add(frame);

  for (const x of [-0.28, 0.28]) {
    const w = box(0.26, 0.26, 0.1, COLORS.wheel);
    w.position.set(x, 0.13, 0);
    group.add(w);
  }

  const handlebar = box(0.1, 0.18, 0.44, COLORS.lampPole);
  handlebar.position.set(0.24, 0.48, 0);
  group.add(handlebar);

  const hl = box(0.06, 0.1, 0.1, COLORS.headlight);
  hl.position.set(0.38, 0.42, 0);
  group.add(hl);

  // Rider
  const torso = box(0.28, 0.36, 0.28, riderColor);
  torso.position.set(-0.04, 0.56, 0);
  torso.rotation.z = -0.22;
  group.add(torso);

  const helmet = box(0.24, 0.22, 0.24, COLORS.curbWhite);
  helmet.position.set(0.04, 0.84, 0);
  group.add(helmet);

  return group;
}

export function createVehicleMesh(type, variant = 0) {
  switch (type) {
    case 'microbus':
      return createMicrobusMesh(variant);
    case 'car':
      return createCarMesh(variant);
    case 'police':
      return createPoliceCarMesh();
    case 'tuktuk':
      return createTuktukMesh(variant);
    case 'motorbike':
      return createMotorbikeMesh(variant);
    default:
      return createTuktukMesh(variant);
  }
}

export function createObstacleMesh(variant = 0) {
  const group = new THREE.Group();

  if (variant % 2 === 0) {
    // Potted Cairo palm / street shrub
    const pot = box(0.46, 0.34, 0.46, COLORS.pot);
    pot.position.set(0, 0.17, 0);
    group.add(pot);

    const trunk = box(0.18, 0.58, 0.18, COLORS.trunk);
    trunk.position.set(0, 0.62, 0);
    group.add(trunk);

    const crownA = box(0.76, 0.22, 0.34, COLORS.palmLeaf);
    crownA.position.set(0, 0.96, 0);
    group.add(crownA);

    const crownB = box(0.34, 0.22, 0.76, COLORS.palmLeaf);
    crownB.position.set(0, 0.96, 0);
    group.add(crownB);
  } else {
    // Market wooden crate stack
    const crate1 = box(0.66, 0.44, 0.66, COLORS.crate);
    crate1.position.set(0, 0.22, 0);
    group.add(crate1);

    const crate2 = box(0.46, 0.36, 0.46, COLORS.buildingA);
    crate2.position.set(0.04, 0.62, -0.04);
    group.add(crate2);
  }

  return group;
}

export function createRoadsideBuildingMesh(variant = 0) {
  const group = new THREE.Group();
  const wallColors = [COLORS.buildingA, COLORS.buildingB, COLORS.buildingC];
  const wallColor = wallColors[Math.abs(variant) % wallColors.length];
  const height = 1.9 + (Math.abs(variant) % 3) * 0.65;

  const body = box(2.4, height, 1.8, wallColor);
  body.position.set(0, height / 2, 0);
  group.add(body);

  // Dark window recesses
  for (const xOff of [-0.55, 0.55]) {
    const win = box(0.42, 0.42, 1.84, COLORS.windowDark);
    win.position.set(xOff, height - 0.58, 0);
    group.add(win);
  }

  // Shopfront awning
  const awningColor = variant % 2 === 0 ? COLORS.awningRed : COLORS.awningTeal;
  const awning = box(2.46, 0.2, 0.55, awningColor);
  awning.position.set(0, 0.95, 0.85);
  group.add(awning);

  return group;
}

export function createConductorMesh() {
  const group = new THREE.Group();

  const pants = box(0.42, 0.36, 0.3, COLORS.conductorPants);
  pants.position.set(0, 0.18, 0);
  group.add(pants);

  const shirt = box(0.48, 0.42, 0.34, COLORS.conductorShirt);
  shirt.position.set(0, 0.54, 0);
  group.add(shirt);

  const head = box(0.34, 0.32, 0.32, COLORS.playerSkin);
  head.position.set(0, 0.92, 0);
  group.add(head);

  // Raised grabbing arm
  const arm = box(0.14, 0.44, 0.14, COLORS.conductorShirt);
  arm.position.set(0.3, 0.72, 0);
  arm.rotation.z = -0.45;
  group.add(arm);

  return group;
}

export function createFeluccaMesh(size = 'medium') {
  const group = new THREE.Group();
  const halfLen = FELUCCA_HALF_LENGTHS[size] ?? 1.45;
  const length = halfLen * 2;

  // Wooden hull & deck trim
  const hull = box(length, 0.24, 0.78, COLORS.feluccaHull);
  hull.position.set(0, 0.04, 0);
  group.add(hull);

  const deck = box(length - 0.16, 0.08, 0.64, COLORS.feluccaTrim);
  deck.position.set(0, 0.18, 0);
  group.add(deck);

  // Mast & angled lateen sail
  const mast = box(0.08, 1.18, 0.08, COLORS.feluccaMast);
  mast.position.set(0.1, 0.75, 0);
  group.add(mast);

  const sail = box(length * 0.68, 0.65, 0.07, COLORS.feluccaSail);
  sail.position.set(-0.08, 0.88, 0);
  sail.rotation.z = -0.22;
  group.add(sail);

  return group;
}

export function createTrainMesh() {
  const group = new THREE.Group();

  // Lead engine (+3.6)
  const engineBody = box(3.4, 0.96, 0.86, COLORS.trainBody);
  engineBody.position.set(3.6, 0.56, 0);
  group.add(engineBody);

  const engineNose = box(0.56, 0.82, 0.84, COLORS.trainNose);
  engineNose.position.set(5.2, 0.49, 0);
  group.add(engineNose);

  const engineStripe = box(3.42, 0.14, 0.88, COLORS.trainStripe);
  engineStripe.position.set(3.6, 0.44, 0);
  group.add(engineStripe);

  const engineRoof = box(3.1, 0.1, 0.78, COLORS.trainRoof);
  engineRoof.position.set(3.55, 1.09, 0);
  group.add(engineRoof);

  const cabWindow = box(0.12, 0.3, 0.72, COLORS.windowDark);
  cabWindow.position.set(5.05, 0.74, 0);
  group.add(cabWindow);

  for (const z of [-0.24, 0.24]) {
    const hl = box(0.08, 0.14, 0.14, COLORS.headlight);
    hl.position.set(5.5, 0.34, z);
    group.add(hl);
  }

  // Two passenger cars (0, -3.6)
  for (const x of [0, -3.6]) {
    const carBody = box(3.3, 0.92, 0.84, COLORS.trainBody);
    carBody.position.set(x, 0.54, 0);
    group.add(carBody);

    const carStripe = box(3.32, 0.14, 0.86, COLORS.trainStripe);
    carStripe.position.set(x, 0.44, 0);
    group.add(carStripe);

    const carRoof = box(3.18, 0.08, 0.76, COLORS.trainRoof);
    carRoof.position.set(x, 1.04, 0);
    group.add(carRoof);

    const win = box(2.5, 0.24, 0.86, COLORS.windowDark);
    win.position.set(x, 0.72, 0);
    group.add(win);

    // Coupler
    const coupler = box(0.36, 0.16, 0.28, COLORS.signalPost);
    coupler.position.set(x + 1.8, 0.26, 0);
    group.add(coupler);
  }

  return group;
}

export function createRailSignalMesh() {
  const group = new THREE.Group();

  const post = box(0.12, 1.55, 0.12, COLORS.signalPost);
  post.position.set(0, 0.775, 0);
  group.add(post);

  const crossbeam = box(0.64, 0.12, 0.14, COLORS.signalPost);
  crossbeam.position.set(0, 1.45, 0);
  group.add(crossbeam);

  const lampGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  const redOnMat = new THREE.MeshLambertMaterial({
    color: COLORS.signalRedOn,
    emissive: 0xcc1111,
  });
  const redOffMat = new THREE.MeshLambertMaterial({ color: COLORS.signalRedOff });

  const leftLamp = new THREE.Mesh(lampGeo, redOffMat);
  leftLamp.position.set(-0.22, 1.45, 0.06);
  group.add(leftLamp);

  const rightLamp = new THREE.Mesh(lampGeo, redOffMat);
  rightLamp.position.set(0.22, 1.45, 0.06);
  group.add(rightLamp);

  group.userData.setWarningLights = (warningOn, blinkState) => {
    if (!warningOn) {
      leftLamp.material = redOffMat;
      rightLamp.material = redOffMat;
      return;
    }
    leftLamp.material = blinkState ? redOnMat : redOffMat;
    rightLamp.material = blinkState ? redOffMat : redOnMat;
  };

  return group;
}
