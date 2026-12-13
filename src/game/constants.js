export const TILE_SIZE = 1;

export const PLAYABLE_MIN_COL = -6;
export const PLAYABLE_MAX_COL = 6;
export const LANE_VISUAL_HALF_WIDTH = 26;

export const MAX_BACKTRACK_ROWS = 4;
export const LANES_BEHIND = 14;
export const LANES_AHEAD = 34;

export const HOP_DURATION = 0.13;
export const HOP_HEIGHT = 0.55;
export const SWIPE_THRESHOLD_PX = 28;

export const CAMERA_OFFSET = { x: 4.5, y: 11, z: 8.5 };
export const CAMERA_MIN_HALF_W = 6.2;
export const CAMERA_MIN_HALF_H = 5.6;
export const CAMERA_MOBILE_ZOOM = 1.15;

export const PLAYER_HALF_WIDTH = 0.3;
export const VEHICLE_HALF_LENGTHS = {
  microbus: 1.02,
  car: 0.78,
  police: 0.82,
  tuktuk: 0.55,
  motorbike: 0.45,
};

export const FELUCCA_HALF_LENGTHS = {
  short: 1.05,
  medium: 1.45,
  long: 1.9,
};

export const TRAIN_HALF_LENGTH = 5.5;
export const TRAIN_SPEED = 24;
export const TRAIN_WARNING_SECONDS = 1.6;

export const IDLE_WARN_SECONDS = 5.5;
export const IDLE_LIMIT_SECONDS = 7.5;

export const COIN_CONFIG = {
  value: 1,
  maxPerRun: 200,
  pickupRadius: 0.48,
  spawnRates: {
    pavement: 0.12,
    road: 0.3,
    rail: 0.45,
  },
};

export const COLORS = {
  sky: 0xf2d7b6,
  sun: 0xfff3dc,
  hemiSky: 0xffe8c2,
  hemiGround: 0xc99c6b,

  // Sidewalk & curbs
  pavementA: 0xe4cda3,
  pavementB: 0xd9be90,
  sidewalkEdge: 0xc2a273,
  curbWhite: 0xf4efe6,
  curbDark: 0x2a2826,
  bollard: 0xd9b382,

  // Asphalt roads
  asphaltA: 0x3b3d42,
  asphaltB: 0x42444a,
  laneDash: 0xede6d6,

  // Roadside Cairo buildings & streetlamps
  buildingA: 0xd9a875,
  buildingB: 0xc98b63,
  buildingC: 0xe5cca0,
  windowDark: 0x2c353d,
  awningRed: 0xb84232,
  awningTeal: 0x2a7b88,
  lampPole: 0x47494f,
  lampGlow: 0xffe49e,

  // Sidewalk props
  trunk: 0x7a5230,
  palmLeaf: 0x4f7d3a,
  crate: 0xa66e38,
  pot: 0xb5633f,

  // Player
  playerTunic: 0xfaf0dc,
  playerVest: 0xc85a32,
  playerSkin: 0xd8a47f,
  playerFez: 0x9e2a2b,
  playerDetail: 0x2b2118,

  // Vehicles
  microbusBody: 0xf4f1ea,
  microbusStripe: 0x1f8a9c,
  microbusStripes: [0x1f8a9c, 0xc85a32, 0x2e7d5b, 0x3b5998, 0xb83227],
  carBodies: [0xc83e37, 0x2f6ea8, 0xe2a832, 0x3f8f6b, 0xe8e2d5, 0x7b4f7a, 0x4b5563],
  carTaillight: 0xb82222,
  brakeOff: 0x5c1111,
  brakeOn: 0xff2222,
  headlight: 0xfff0a8,
  wheel: 0x1e1f22,
  tuktukBody: 0x1f1f24,
  tuktukCanopy: 0xf2b705,
  tuktukCanopies: [0xf2b705, 0xe05a33, 0x2c9c8c, 0x4a7cc7],
  bikeFrame: 0xb83227,
  bikeFrames: [0xb83227, 0x2c6eb5, 0x2d8a5e, 0xd9822b],
  bikeRider: 0x3b6e8c,
  bikeRiders: [0x3b6e8c, 0x7a4b3a, 0x4f6d4a, 0x5c4b7a],
  policeWhite: 0xf4f5f7,
  policeNavy: 0x1a2639,
  sirenRedOn: 0xff2a2a,
  sirenRedOff: 0x5c1111,
  sirenBlueOn: 0x2b8cff,
  sirenBlueOff: 0x112b5c,

  // Microbus conductor
  conductorShirt: 0x2b59c3,
  conductorPants: 0x2b2118,

  // Nile river & feluccas
  waterA: 0x1e6f8c,
  waterB: 0x1a637d,
  feluccaHull: 0x7c4a27,
  feluccaTrim: 0xc98d4b,
  feluccaSail: 0xf7f2e4,
  feluccaMast: 0x5c361b,

  // Rail tracks, warning signals & trains
  gravelA: 0x6e675f,
  gravelB: 0x645e56,
  railSleeper: 0x4f3a2a,
  railSteel: 0xb8bec4,
  signalPost: 0x2f3238,
  signalRedOn: 0xff2222,
  signalRedOff: 0x521212,
  trainBody: 0x1e4d7b,
  trainStripe: 0xe6a825,
  trainRoof: 0xcfd6dc,
  trainNose: 0xb83227,

  // Coins
  coinGold: 0xf5c542,
  coinRim: 0xd49b1a,
  coinShine: 0xfff3b0,
};
