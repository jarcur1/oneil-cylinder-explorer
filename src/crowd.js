import * as THREE from "three";
import { RADIUS } from "./habitat.js";
import { wrappedDeltaTheta } from "./cylinder-math.js";
import { nodes, edges, spots, JOG_LOOPS, DISTRICTS, RESIDENTIAL_DISTRICTS } from "./crowd-paths.js";

// =============================================================================
// Instanced Low-Poly Pedestrian Crowd System (Meridian, Greenway & Midtown)
// -----------------------------------------------------------------------------
// - 55 Meridian + 35 Greenway + 30 Midtown deterministic seeded agents (configurable)
// - At most 14 InstancedMeshes total (body parts + props + dogs/leashes)
// - Curved O'Neill cylinder orientation: X = right, Y = forward, Z = inward UP
// - Archetypes: walking pairs, parent+child, joggers, dog walkers, sitters,
//   chat groups, tram waiters, and solo strollers
// - Daily schedules: all active/inactive transitions happen ONLY at doors/stops
// - Zero per-frame heap allocations; full freeze on invalid/nonpositive dt
// =============================================================================

const TWO_PI = Math.PI * 2;
const FOOT_OFFSET = 0.05;
const MAX_SUBSTEP_DT = 0.25;
const MAX_TOTAL_DT = 60.0;
const SIT_TRANSITION_DURATION = 0.8;
const DOOR_TAPER_DIST = 1.6;
const DOOR_FADE_DIST = 0.45;
const PLAYER_AVOID_RADIUS = 1.75;
const MAX_PATH_NODES = Math.max(256, nodes.length);
const OFFSET_BLEND_RATE = 6.0;
const MAX_OFFSET_BLEND_SPEED = 1.0;
const DOG_BLEND_RATE = 5.5;
const MAX_DOG_BLEND_SPEED = 1.3;

// Shared geometry & material (created once, reused across instances)
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const CROWD_MAT = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.84,
  metalness: 0.04,
});

// Deterministic palettes
const SKIN_PALETTE = [
  0xf8d9c0, // fair
  0xf0c095, // peach
  0xdba574, // olive
  0xc08250, // golden
  0x965e38, // bronze
  0x6b3f26, // deep brown
];

const HAIR_PALETTE = [
  0x1d1a18, // jet black
  0x3b281c, // dark brown
  0x633c22, // chestnut
  0x8b4a26, // auburn
  0xc49c5a, // warm blonde
  0x90949a, // silver grey
  0x264b4d, // civic teal cap
  0xd8bd7c, // straw hat
];

const MERIDIAN_TOPS = [
  0x34495a, // slate coat
  0x22384c, // navy blazer
  0x2a6668, // civic teal
  0x7c3442, // burgundy
  0xc47b3c, // warm amber
  0xd9d2c2, // linen cream
  0x573957, // plum jacket
  0x3a5b46, // spruce
  0x4b4e54, // charcoal
  0xb55942, // rust terracotta
];

const MERIDIAN_BOTTOMS = [
  0x23272c, // charcoal
  0x1c2838, // navy
  0x3c342e, // espresso
  0x7d7461, // khaki
  0x2d3a3a, // dark slate
  0x9b9280, // stone twill
];

// Meridian-only neckwear accents: scarves and collars read against winter coats.
const MERIDIAN_ACCENTS = [
  0x8c3d34, // brick scarf
  0xb88945, // ochre knit
  0x3c6870, // deep teal
  0x6a4a63, // plum
  0xcfc2a6, // oat linen
  0x2f4356, // slate blue
];

const GREENWAY_TOPS = [
  0x456b46, // moss green
  0xbc613f, // terracotta
  0xc9933c, // harvest ochre
  0xe4dcc8, // oat linen
  0x36626a, // pond teal
  0x7e4234, // russet
  0x5f745c, // sage
  0x3d546e, // work denim
  0x8c5c3a, // cedar
];

const GREENWAY_BOTTOMS = [
  0x483b2d, // dungaree brown
  0x4c593c, // olive
  0x85785d, // warm khaki
  0x324152, // indigo denim
  0x3a3732, // loam grey
];

const JOGGER_TOPS = [
  0x2b7a9b, // cobalt
  0xd95a3e, // coral
  0x2e9482, // mint teal
  0xd9a12e, // gold
  0xc94262, // berry
];

const CHILD_TOPS = [
  0xd96b43, // bright coral
  0x3a8d8c, // bright teal
  0xdca63c, // sunflower
  0x6a8d48, // apple green
  0x5d72a6, // sky blue
];

const SHOE_PALETTE = [
  0x1e1d1c, // black
  0x3f2a1d, // brown leather
  0x2d3238, // dark slate
  0x5a4c3f, // work boot
  0xd8d2c6, // athletic light
];

const PROP_PALETTE = [
  0x6b3e24, // leather satchel
  0x294b4d, // teal backpack
  0x8a6d4b, // canvas tote
  0x3a3f46, // commuter pack
  0xa44b36, // market bag
];

const DOG_PALETTE = [
  0xc9954c, // golden retriever
  0x6e4328, // chestnut
  0x2e2b29, // charcoal lab
  0xdcc9a6, // cream terrier
  0x8f5d38, // warm hound
];

// Deterministic PRNG (Mulberry32)
function createRng(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalizeHour(hour) {
  if (typeof hour !== "number" || !Number.isFinite(hour)) return 12;
  const mod = hour % 24;
  return mod < 0 ? mod + 24 : mod;
}

function isHourInWindows(hour, windows) {
  for (let i = 0; i < windows.length; i++) {
    const start = windows[i][0];
    const end = windows[i][1];
    if (start <= end) {
      if (hour >= start && hour < end) return true;
    } else {
      if (hour >= start || hour < end) return true;
    }
  }
  return false;
}

function smoothstep(t) {
  const c = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

function shortestAngleDiff(target, current) {
  let d = (target - current) % TWO_PI;
  if (d > Math.PI) d -= TWO_PI;
  if (d < -Math.PI) d += TWO_PI;
  return d;
}

// =============================================================================
// Precomputed Network Graph (Module-level immutable topology)
// =============================================================================
const NODE_COUNT = nodes.length;
const nodeIndexById = new Map(nodes.map((n, idx) => [n.id, idx]));
const adj = Array.from({ length: NODE_COUNT }, () => []);
const isTransitionNode = new Uint8Array(NODE_COUNT);

for (let i = 0; i < NODE_COUNT; i++) {
  if (nodes[i].portal || nodes[i].kind === "door" || nodes[i].kind === "stop") {
    isTransitionNode[i] = 1;
  }
}

for (let eIdx = 0; eIdx < edges.length; eIdx++) {
  const edge = edges[eIdx];
  const a = nodeIndexById.get(edge.from);
  const b = nodeIndexById.get(edge.to);
  if (a === undefined || b === undefined) continue;
  adj[a].push({ edgeIdx: eIdx, next: b, length: edge.length, width: edge.width });
  adj[b].push({ edgeIdx: eIdx, next: a, length: edge.length, width: edge.width });
}

const RESIDENTIAL_SET = new Set(RESIDENTIAL_DISTRICTS);
const RESIDENTIAL_DEFAULT_COUNTS = Object.freeze({
  "orchard-row": 8,
  "canal-terraces": 8,
  "vesper-gardens": 10,
  "vesper-mews": 8,
});

const DISTRICT_DATA = {};
for (const district of DISTRICTS) {
  const doorNodes = [];
  const stopNodes = [];
  const transitionNodes = [];
  const walkNodes = [];
  for (let i = 0; i < NODE_COUNT; i++) {
    if (nodes[i].district !== district) continue;
    if (isTransitionNode[i]) {
      if (nodes[i].kind === "door") {
        doorNodes.push(i);
      } else if (nodes[i].kind === "stop") {
        stopNodes.push(i);
      }
      transitionNodes.push(i);
    } else {
      walkNodes.push(i);
    }
  }
  const benchSpots = [];
  const chatSpots = [];
  const tramSpots = [];
  const playSpots = [];
  const gardenSpots = [];
  for (let i = 0; i < spots.length; i++) {
    const sp = spots[i];
    if (sp.district !== district) continue;
    const entry = {
      spotIndex: i,
      spot: sp,
      nodeIdx: nodeIndexById.get(sp.nodeId),
      approachS: sp.s + Math.sin(sp.heading) * 0.8,
      approachY: sp.y + Math.cos(sp.heading) * 0.8,
    };
    if (sp.kind === "bench") benchSpots.push(entry);
    else if (sp.kind === "chat") chatSpots.push(entry);
    else if (sp.kind === "tram") tramSpots.push(entry);
    else if (sp.kind === "play") playSpots.push(entry);
    else if (sp.kind === "garden") gardenSpots.push(entry);
  }
  const jogLoopIndices = (JOG_LOOPS[district] ?? [])
    .map((id) => nodeIndexById.get(id))
    .filter((idx) => idx !== undefined);
  DISTRICT_DATA[district] = {
    doorNodes,
    stopNodes,
    transitionNodes,
    walkNodes,
    benchSpots,
    chatSpots,
    tramSpots,
    playSpots,
    gardenSpots,
    jogLoopIndices,
  };
}

// Preallocated matrix & vector scratch (zero per-frame allocations)
const _mAgent = new THREE.Matrix4();
const _mLocal = new THREE.Matrix4();
const _mPart = new THREE.Matrix4();
const _mZero = new THREE.Matrix4();
const _vPos = new THREE.Vector3();
const _vScale = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vFwd = new THREE.Vector3();
const _vUp = new THREE.Vector3();
const _qRot = new THREE.Quaternion();
const _eRot = new THREE.Euler(0, 0, 0, "ZYX");
const _vHandWorld = new THREE.Vector3();
const _vCollarWorld = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vZAxis = new THREE.Vector3(0, 0, 1);
const _tmpColor = new THREE.Color();
const _playerExtract = { valid: false, s: 0, y: 0 };
const _moveResult = { arrived: false, moved: 0 };
const _blendOut = { x: 0, y: 0 };

function blendOffset2D(curS, curY, targetS, targetY, rate, maxSpeed, dt) {
  const ds = targetS - curS;
  const dy = targetY - curY;
  const dist = Math.hypot(ds, dy);
  if (dist <= 1e-6) {
    _blendOut.x = targetS;
    _blendOut.y = targetY;
    return;
  }
  const alpha = 1 - Math.exp(-rate * dt);
  const step = Math.min(dist, Math.min(dist * alpha, maxSpeed * dt));
  const ratio = step / dist;
  _blendOut.x = curS + ds * ratio;
  _blendOut.y = curY + dy * ratio;
}

function extractPlayerPos(playerPos, out) {
  out.valid = false;
  if (!playerPos || typeof playerPos !== "object") return;
  let s;
  let y;
  let h = 0;
  if (typeof playerPos.theta === "number" && typeof playerPos.y === "number") {
    s = wrappedDeltaTheta(playerPos.theta, 0) * RADIUS;
    y = playerPos.y;
    h = typeof playerPos.height === "number" ? playerPos.height : 0;
  } else if (typeof playerPos.s === "number" && typeof playerPos.y === "number") {
    s = playerPos.s;
    y = playerPos.y;
    h = typeof playerPos.height === "number" ? playerPos.height : 0;
  } else if (
    typeof playerPos.x === "number" &&
    typeof playerPos.y === "number" &&
    typeof playerPos.z === "number"
  ) {
    const theta = Math.atan2(playerPos.x, -playerPos.z);
    s = wrappedDeltaTheta(theta, 0) * RADIUS;
    y = playerPos.y;
    h = RADIUS - Math.hypot(playerPos.x, playerPos.z);
  } else {
    return;
  }
  if (!Number.isFinite(s) || !Number.isFinite(y) || !Number.isFinite(h)) return;
  if (Math.abs(h) > 2.5) return;
  out.valid = true;
  out.s = s;
  out.y = y;
}

function buildAgentFrame(s, y, height, heading) {
  const theta = s / RADIUS;
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const r = RADIUS - (height + FOOT_OFFSET);
  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);
  _vRight.set(cosH * cosT, -sinH, cosH * sinT);
  _vFwd.set(sinH * cosT, cosH, sinH * sinT);
  _vUp.set(-sinT, 0, cosT);
  _mAgent.makeBasis(_vRight, _vFwd, _vUp);
  _mAgent.setPosition(r * sinT, y, -r * cosT);
}

function setHiddenMatrix(mesh, index, x, y, z) {
  _mZero.set(
    0, 0, 0, x,
    0, 0, 0, y,
    0, 0, 0, z,
    0, 0, 0, 1,
  );
  mesh.setMatrixAt(index, _mZero);
}

function setPartMatrix(mesh, index, lx, ly, lz, rx, ry, rz, sx, sy, sz) {
  _eRot.set(rx, ry, rz, "ZYX");
  _qRot.setFromEuler(_eRot);
  _vPos.set(lx, ly, lz);
  _vScale.set(sx, sy, sz);
  _mLocal.compose(_vPos, _qRot, _vScale);
  _mPart.multiplyMatrices(_mAgent, _mLocal);
  mesh.setMatrixAt(index, _mPart);
}

function buildArchetypePlan(count, district) {
  // Exact canonical breakdown for 55 Meridian, 35 Greenway, and scaled urban mix for Midtown (30).
  const plan = [];
  if (count <= 0) return plan;

  if (RESIDENTIAL_SET.has(district)) {
    let rem = count;
    if (rem >= 2) {
      plan.push({ archetype: "parent", groupKind: "family", slot: 0, groupSlotCount: 2 });
      plan.push({ archetype: "child", groupKind: "family", slot: 1, groupSlotCount: 2 });
      rem -= 2;
    }
    if (rem >= 1) {
      plan.push({ archetype: "sitter", groupKind: "solo", slot: 0, groupSlotCount: 1 });
      rem -= 1;
    }
    if (rem >= 2) {
      plan.push({ archetype: "chat", groupKind: "chat", slot: 0, groupSlotCount: 2, chatGroupIdx: 0 });
      plan.push({ archetype: "chat", groupKind: "chat", slot: 1, groupSlotCount: 2, chatGroupIdx: 0 });
      rem -= 2;
    }
    if (rem >= 1) {
      plan.push({ archetype: "dog_walker", groupKind: "solo", slot: 0, groupSlotCount: 1 });
      rem -= 1;
    }
    if (rem >= 1) {
      plan.push({ archetype: "walker", groupKind: "solo", slot: 0, groupSlotCount: 1, isGardener: true });
      rem -= 1;
    }
    if (rem >= 3) {
      plan.push({ archetype: "pair", groupKind: "pair", slot: 0, groupSlotCount: 2 });
      plan.push({ archetype: "pair", groupKind: "pair", slot: 1, groupSlotCount: 2 });
      rem -= 2;
    }
    for (let i = 0; i < rem; i++) {
      plan.push({ archetype: "walker", groupKind: "solo", slot: 0, groupSlotCount: 1 });
    }
    return plan;
  }

  const isUrban = district === "meridian" || district === "midtown";
  const scale = count / (isUrban ? 55 : 35);

  const pairCount = Math.min(Math.floor(count / 2), Math.max(0, Math.round((isUrban ? 6 : 3) * scale)));
  const familyCount = Math.min(
    Math.floor((count - pairCount * 2) / 2),
    Math.max(0, Math.round((isUrban ? 3 : 2) * scale)),
  );
  let rem = count - pairCount * 2 - familyCount * 2;
  const joggerCount = Math.min(rem, Math.max(0, Math.round((isUrban ? 6 : 4) * scale)));
  rem -= joggerCount;
  const dogCount = Math.min(rem, Math.max(0, Math.round((isUrban ? 4 : 3) * scale)));
  rem -= dogCount;
  const sitterCount = Math.min(rem, Math.max(0, Math.round((isUrban ? 8 : 4) * scale)));
  rem -= sitterCount;
  const tramCount = Math.min(rem, Math.max(0, Math.round((isUrban ? 5 : 3) * scale)));
  rem -= tramCount;
  const chatTarget = Math.min(rem, Math.max(0, Math.round((isUrban ? 10 : 7) * scale)));
  const chatCount = chatTarget >= 2 ? chatTarget : 0;
  rem -= chatCount;
  const walkerCount = Math.max(0, rem);

  for (let i = 0; i < pairCount; i++) {
    plan.push({ archetype: "pair", groupKind: "pair", slot: 0, groupSlotCount: 2 });
    plan.push({ archetype: "pair", groupKind: "pair", slot: 1, groupSlotCount: 2 });
  }
  for (let i = 0; i < familyCount; i++) {
    plan.push({ archetype: "parent", groupKind: "family", slot: 0, groupSlotCount: 2 });
    plan.push({ archetype: "child", groupKind: "family", slot: 1, groupSlotCount: 2 });
  }
  for (let i = 0; i < joggerCount; i++) {
    plan.push({ archetype: "jogger", groupKind: "solo", slot: 0, groupSlotCount: 1 });
  }
  for (let i = 0; i < dogCount; i++) {
    plan.push({ archetype: "dog_walker", groupKind: "solo", slot: 0, groupSlotCount: 1 });
  }
  for (let i = 0; i < sitterCount; i++) {
    plan.push({ archetype: "sitter", groupKind: "solo", slot: 0, groupSlotCount: 1 });
  }
  // Group chat agents into pairs/trios
  let chatLeft = chatCount;
  let chatGroupIdx = 0;
  while (chatLeft > 0) {
    const size = chatLeft === 3 || (chatLeft >= 5 && chatGroupIdx % 2 === 1) ? 3 : Math.min(2, chatLeft);
    for (let s = 0; s < size; s++) {
      plan.push({
        archetype: "chat",
        groupKind: "chat",
        slot: s,
        groupSlotCount: size,
        chatGroupIdx,
      });
    }
    chatLeft -= size;
    chatGroupIdx++;
  }
  for (let i = 0; i < tramCount; i++) {
    plan.push({ archetype: "tram_waiter", groupKind: "solo", slot: 0, groupSlotCount: 1 });
  }
  for (let i = 0; i < walkerCount; i++) {
    plan.push({ archetype: "walker", groupKind: "solo", slot: 0, groupSlotCount: 1 });
  }
  return plan;
}

function buildSchedule(archetype, index, rng) {
  // Produces realistic 24h activity distribution:
  // ~10-14% active at deep night (02:00), strong morning/evening rush, ~82-92% active midday (12:00).
  const jitter = (rng() - 0.5) * 0.8;
  if (archetype === "jogger") {
    if (index % 3 === 0) {
      // Morning + evening runner
      return [
        [5.5 + jitter * 0.4, 9.8 + jitter * 0.4],
        [16.5 + jitter * 0.4, 20.5 + jitter * 0.4],
      ];
    }
    if (index % 3 === 1) {
      // Morning + midday runner
      return [[6.0 + jitter * 0.4, 14.5 + jitter * 0.4]];
    }
    return [
      [6.5 + jitter * 0.4, 10.5 + jitter * 0.4],
      [15.0 + jitter * 0.4, 19.8 + jitter * 0.4],
    ];
  }
  if (archetype === "dog_walker") {
    if (index % 2 === 0) {
      return [
        [6.2 + jitter * 0.4, 13.0 + jitter * 0.4],
        [16.0 + jitter * 0.4, 21.0 + jitter * 0.4],
      ];
    }
    return [[7.0 + jitter * 0.4, 19.5 + jitter * 0.4]];
  }
  if (archetype === "parent" || archetype === "child") {
    return [[8.2 + jitter * 0.5, 18.8 + jitter * 0.5]];
  }
  if (archetype === "tram_waiter") {
    if (index === 0) {
      // Night-shift commuter active across midnight
      return [[21.0, 5.0], [10.0, 16.0]];
    }
    return [[6.4 + jitter * 0.5, 21.2 + jitter * 0.5]];
  }
  if (archetype === "sitter") {
    if (index === 0) {
      // Quiet night bench sitter
      return [[19.5, 3.8], [10.5, 16.5]];
    }
    return [[7.8 + jitter * 0.6, 21.5 + jitter * 0.6]];
  }
  if (archetype === "chat") {
    return [[8.5 + jitter * 0.6, 21.8 + jitter * 0.6]];
  }
  if (archetype === "pair") {
    if (index === 0) {
      return [[18.5, 3.2], [9.5, 15.5]];
    }
    return [[8.0 + jitter * 0.7, 22.0 + jitter * 0.7]];
  }
  // Solo walkers: 1 night-owl walker per district, rest daytime/evening
  if (index === 0) {
    return [[20.5, 4.5], [10.0, 17.0]];
  }
  return [[7.2 + jitter * 0.7, 21.6 + jitter * 0.7]];
}

export function createCrowd(parent, options = {}) {
  const seed = options.seed ?? 0xc0ffee51;
  const meridianCount = options.meridianCount ?? 50;
  const greenwayCount = options.greenwayCount ?? 30;
  const midtownCount = options.midtownCount ?? 30;
  const residentialCounts = options.residentialCounts ?? {};
  const initialHour = normalizeHour(options.initialHour ?? 12.0);
  const rng = createRng(seed);

  const group = new THREE.Group();
  group.name = "pedestrian_crowd";
  group.userData.atmosphereDynamic = true;
  if (parent && typeof parent.add === "function") {
    parent.add(group);
  }

  // Preallocated BFS scratch buffers (zero allocation pathfinding)
  const bfsQueue = new Int16Array(NODE_COUNT);
  const bfsParent = new Int16Array(NODE_COUNT);
  const bfsVisited = new Int32Array(NODE_COUNT);
  let bfsStamp = 0;

  function planPathBetween(agent, startIdx, targetIdx) {
    agent.pathLen = 0;
    agent.pathCursor = 0;
    if (startIdx === targetIdx) return true;
    bfsStamp++;
    let head = 0;
    let tail = 0;
    bfsVisited[startIdx] = bfsStamp;
    bfsParent[startIdx] = -1;
    bfsQueue[tail++] = startIdx;

    let found = false;
    while (head < tail) {
      const curr = bfsQueue[head++];
      if (curr === targetIdx) {
        found = true;
        break;
      }
      const neighbors = adj[curr];
      for (let i = 0; i < neighbors.length; i++) {
        const next = neighbors[i].next;
        if (next !== targetIdx && isTransitionNode[next]) continue;
        if (bfsVisited[next] !== bfsStamp) {
          bfsVisited[next] = bfsStamp;
          bfsParent[next] = curr;
          bfsQueue[tail++] = next;
        }
      }
    }
    if (!found) return false;

    // Reconstruct path (excluding startIdx) into agent.pathNodes
    let count = 0;
    let cur = targetIdx;
    while (cur !== -1 && cur !== startIdx && count < MAX_PATH_NODES) {
      agent.pathNodes[count++] = cur;
      cur = bfsParent[cur];
    }
    // Reverse in-place
    for (let i = 0; i < count >> 1; i++) {
      const tmp = agent.pathNodes[i];
      agent.pathNodes[i] = agent.pathNodes[count - 1 - i];
      agent.pathNodes[count - 1 - i] = tmp;
    }
    agent.pathLen = count;
    agent.pathCursor = 0;
    return count > 0;
  }

  function planPathToNearestTransition(agent, startIdx) {
    agent.pathLen = 0;
    agent.pathCursor = 0;
    if (isTransitionNode[startIdx]) return startIdx;
    bfsStamp++;
    let head = 0;
    let tail = 0;
    bfsVisited[startIdx] = bfsStamp;
    bfsParent[startIdx] = -1;
    bfsQueue[tail++] = startIdx;

    let targetIdx = -1;
    while (head < tail) {
      const curr = bfsQueue[head++];
      if (isTransitionNode[curr]) {
        targetIdx = curr;
        break;
      }
      const neighbors = adj[curr];
      for (let i = 0; i < neighbors.length; i++) {
        const next = neighbors[i].next;
        if (bfsVisited[next] !== bfsStamp) {
          bfsVisited[next] = bfsStamp;
          bfsParent[next] = curr;
          bfsQueue[tail++] = next;
        }
      }
    }
    if (targetIdx === -1) return -1;

    let count = 0;
    let cur = targetIdx;
    while (cur !== -1 && cur !== startIdx && count < MAX_PATH_NODES) {
      agent.pathNodes[count++] = cur;
      cur = bfsParent[cur];
    }
    for (let i = 0; i < count >> 1; i++) {
      const tmp = agent.pathNodes[i];
      agent.pathNodes[i] = agent.pathNodes[count - 1 - i];
      agent.pathNodes[count - 1 - i] = tmp;
    }
    agent.pathLen = count;
    agent.pathCursor = 0;
    return targetIdx;
  }

  function findEdgeBetween(aIdx, bIdx) {
    const neighbors = adj[aIdx];
    for (let i = 0; i < neighbors.length; i++) {
      if (neighbors[i].next === bIdx) return neighbors[i];
    }
    return null;
  }

  // =========================================================================
  // Create Agents Roster
  // =========================================================================
  const agents = [];
  let dogIndexCounter = 0;

  function pick(arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  let garmentCount = 0;
  function createDistrictAgents(district, count) {
    const dData = DISTRICT_DATA[district];
    const plan = buildArchetypePlan(count, district);
    const archetypeCounters = Object.create(null);
    let currentLeaderIndex = -1;
    let currentChatGroupId = -1;
    let currentChatSpotEntry = null;
    let currentChatSchedule = null;
    let currentChatHomeNodeIdx = -1;

    for (let i = 0; i < plan.length; i++) {
      const spec = plan[i];
      const archetype = spec.archetype;
      const archIdx = archetypeCounters[archetype] ?? 0;
      archetypeCounters[archetype] = archIdx + 1;

      const agentIndex = agents.length;
      const isChild = archetype === "child";
      const isJogger = archetype === "jogger";
      const hasDog = archetype === "dog_walker";
      const dogIndex = hasDog ? dogIndexCounter++ : -1;

      // Determine home door/stop node & shared schedule for linked pairs/groups
      let homeNodeIdx;
      let schedule;
      let isLeader = true;
      let partnerIndex = -1;
      let sideOffset = 0;
      let chatSpotEntry = null;
      let chatSlot = 0;
      let chatSize = 1;

      if (spec.groupKind === "pair" || spec.groupKind === "family") {
        if (spec.slot === 0) {
          currentLeaderIndex = agentIndex;
          homeNodeIdx = dData.doorNodes[archIdx % dData.doorNodes.length];
          schedule = buildSchedule(archetype, archIdx, rng);
          sideOffset = spec.groupKind === "family" ? -0.34 : -0.38;
        } else {
          isLeader = false;
          partnerIndex = currentLeaderIndex;
          const leader = agents[currentLeaderIndex];
          leader.partnerIndex = agentIndex;
          homeNodeIdx = leader.homeNodeIndex;
          schedule = leader.schedule;
          sideOffset = spec.groupKind === "family" ? 0.34 : 0.38;
        }
      } else if (spec.groupKind === "chat") {
        chatSlot = spec.slot;
        chatSize = spec.groupSlotCount;
        if (spec.slot === 0) {
          currentChatGroupId = spec.chatGroupIdx;
          currentChatSpotEntry = dData.chatSpots[spec.chatGroupIdx % dData.chatSpots.length];
          currentChatHomeNodeIdx = dData.doorNodes[(spec.chatGroupIdx + 2) % dData.doorNodes.length];
          currentChatSchedule = buildSchedule("chat", spec.chatGroupIdx, rng);
        }
        chatSpotEntry = currentChatSpotEntry;
        homeNodeIdx = currentChatHomeNodeIdx;
        schedule = currentChatSchedule;
      } else if (archetype === "tram_waiter") {
        homeNodeIdx = dData.stopNodes[archIdx % dData.stopNodes.length];
        schedule = buildSchedule(archetype, archIdx, rng);
      } else {
        homeNodeIdx = dData.doorNodes[(archIdx * 3 + 1) % dData.doorNodes.length];
        schedule = buildSchedule(archetype, archIdx, rng);
      }

      // Deterministic seeded appearance & colors
      const skinHex = pick(SKIN_PALETTE);
      const hairHex = pick(HAIR_PALETTE);
      const topHex = isJogger
        ? pick(JOGGER_TOPS)
        : isChild
          ? pick(CHILD_TOPS)
          : district === "greenway"
            ? pick(GREENWAY_TOPS)
            : pick(MERIDIAN_TOPS);
      const bottomHex = isJogger
        ? 0x20242a
        : district === "greenway"
          ? pick(GREENWAY_BOTTOMS)
          : pick(MERIDIAN_BOTTOMS);
      const shoeHex = isJogger ? 0xe0dad0 : pick(SHOE_PALETTE);
      const propHex = pick(PROP_PALETTE);
      const dogHex = hasDog ? pick(DOG_PALETTE) : 0x8f5d38;

      const scale = isChild ? 0.62 + rng() * 0.04 : 0.94 + rng() * 0.12;
      const hairStyle = Math.floor(rng() * 4); // 0: hair cap, 1: tall hair/beanie, 2: brim hat, 3: short crop
      const propStyle =
        isJogger || isChild
          ? 0
          : archetype === "tram_waiter" || rng() < 0.45
            ? rng() < 0.55
              ? 1 // backpack
              : 2 // side satchel
            : 0;

      // Meridian-only clothing details, chosen from stable roster indices (no extra RNG draws).
      const pilot = district === "meridian" && i % 3 === 0 && !isChild && !isJogger && archetype !== "sitter";
      const yokeSlot = pilot ? garmentCount++ : -1;
      const coatSlot = pilot && i % 2 === 0 ? garmentCount++ : -1;
      const meridianCollar = pilot && propStyle === 0;

      const baseSpeed = isJogger
        ? 2.85 + rng() * 0.4
        : isChild
          ? 1.08
          : archetype === "parent"
            ? 1.08 + rng() * 0.1
            : archetype === "pair"
              ? 1.15 + rng() * 0.14
              : archetype === "dog_walker"
                ? 1.1 + rng() * 0.14
                : 1.18 + rng() * 0.24;

      const strideLength = isChild ? 0.82 : isJogger ? 1.85 : 1.32;

      const homeNode = nodes[homeNodeIdx];
      const agent = {
        id: `${district}-${archetype}-${agentIndex}`,
        index: agentIndex,
        district,
        archetype,
        isChild,
        isJogger,
        hasDog,
        dogIndex,
        isLeader,
        partnerIndex,
        sideOffset,
        scale,
        hairStyle,
        propStyle,
        yokeSlot,
        coatSlot,
        meridianCollar,
        baseSpeed,
        speed: baseSpeed,
        strideLength,
        schedule,
        colors: Object.freeze({
          skin: skinHex,
          hair: hairHex,
          top: topHex,
          bottom: bottomHex,
          shoe: shoeHex,
          prop: propHex,
          dog: dogHex,
        }),
        homeNodeIndex: homeNodeIdx,
        homeNodeId: homeNode.id,
        currentNodeIndex: homeNodeIdx,
        currentNodeId: homeNode.id,
        nextNodeIndex: homeNodeIdx,
        prevNodeIndex: -1,
        edgeWidth: 4.0,
        edgeLength: 0,
        edgeProgress: 0,
        lastTransitionNodeId: homeNode.id,
        lastTransitionKind: homeNode.kind,

        // Live spatial & animation state
        active: false,
        state: "indoors", // indoors | walking | to_spot | dwelling | from_spot | retiring
        retirePending: false,
        s: homeNode.s,
        y: homeNode.y,
        baseS: homeNode.s,
        baseY: homeNode.y,
        offsetS: 0,
        offsetY: 0,
        height: 0,
        heading: 0,
        targetHeading: 0,
        gaitPhase: rng() * TWO_PI,
        gaitWeight: 0,
        sitBlend: 0,
        portalFade: 1,
        poseTimer: rng() * 10,
        dwellTimer: 0,
        dwellDuration: 0,
        lateralShift: 0,

        // Spot & jog loop tracking
        targetSpotEntry: chatSpotEntry,
        chatGroupId: currentChatGroupId,
        chatSlot,
        chatSize,
        spotStage: 0, // 0: align Y on street, 1: approach front, 2: spot anchor
        spotOriginS: homeNode.s,
        spotOriginY: homeNode.y,
        spotDestS: homeNode.s,
        spotDestY: homeNode.y,
        jogLoopPos: archIdx % Math.max(1, dData.jogLoopIndices.length),
        jogDir: archIdx % 2 === 0 ? 1 : -1,
        legsRemaining: 2 + Math.floor(rng() * 3),

        // Preallocated path buffer (zero allocations)
        pathNodes: new Int16Array(MAX_PATH_NODES),
        pathLen: 0,
        pathCursor: 0,

        // Dog live state
        dogS: homeNode.s,
        dogY: homeNode.y,
        dogOffsetS: 0,
        dogOffsetY: 0,
        dogHeading: 0,
        dogPhase: rng() * TWO_PI,
      };

      // Match follower speed to leader
      if (!isLeader && partnerIndex >= 0) {
        agent.baseSpeed = agents[partnerIndex].baseSpeed;
        agent.speed = agent.baseSpeed;
      }

      agent.isGardener = Boolean(spec.isGardener);
      agents.push(agent);
    }
  }

  createDistrictAgents("meridian", meridianCount);
  createDistrictAgents("greenway", greenwayCount);
  createDistrictAgents("midtown", midtownCount);
  for (const district of RESIDENTIAL_DISTRICTS) {
    const resCount = residentialCounts[district] ?? RESIDENTIAL_DEFAULT_COUNTS[district] ?? 8;
    createDistrictAgents(district, resCount);
  }
  const totalAgents = agents.length;
  const totalDogs = dogIndexCounter;

  // =========================================================================
  // Build InstancedMeshes (Strictly <= 14 meshes total!)
  // =========================================================================
  function makeInstanced(name, count) {
    const mesh = new THREE.InstancedMesh(UNIT_BOX, CROWD_MAT, Math.max(1, count));
    mesh.name = name;
    mesh.count = count;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    if (count === 0) {
      setHiddenMatrix(mesh, 0, 0, 0, 0);
      mesh.instanceMatrix.needsUpdate = true;
    }
    group.add(mesh);
    return mesh;
  }

  // Extra torso instances add Meridian-only shoulder yokes and coat hems without a new draw call.
  const meshes = {
    heads: makeInstanced("crowd_heads", totalAgents),
    hair: makeInstanced("crowd_hair", totalAgents),
    torsos: makeInstanced("crowd_torsos", totalAgents + garmentCount),
    pelvises: makeInstanced("crowd_pelvises", totalAgents),
    thighs: makeInstanced("crowd_thighs", totalAgents * 2),
    shins: makeInstanced("crowd_shins", totalAgents * 2),
    feet: makeInstanced("crowd_feet", totalAgents * 2),
    upperArms: makeInstanced("crowd_upper_arms", totalAgents * 2),
    forearms: makeInstanced("crowd_forearms", totalAgents * 2),
    props: makeInstanced("crowd_props", totalAgents),
    dogBodies: totalDogs > 0 ? makeInstanced("crowd_dog_bodies", totalDogs) : null,
    dogHeads: totalDogs > 0 ? makeInstanced("crowd_dog_heads", totalDogs) : null,
    dogLegs: totalDogs > 0 ? makeInstanced("crowd_dog_legs", totalDogs * 4) : null,
    dogLeashes: totalDogs > 0 ? makeInstanced("crowd_dog_leashes", totalDogs) : null,
  };

  const activeMeshList = [
    meshes.heads,
    meshes.hair,
    meshes.torsos,
    meshes.pelvises,
    meshes.thighs,
    meshes.shins,
    meshes.feet,
    meshes.upperArms,
    meshes.forearms,
    meshes.props,
  ];
  if (meshes.dogBodies) {
    activeMeshList.push(
      meshes.dogBodies,
      meshes.dogHeads,
      meshes.dogLegs,
      meshes.dogLeashes,
    );
  }

  // Assign deterministic instance colors once
  for (let i = 0; i < totalAgents; i++) {
    const c = agents[i].colors;
    meshes.heads.setColorAt(i, _tmpColor.setHex(c.skin));
    meshes.hair.setColorAt(i, _tmpColor.setHex(c.hair));
    meshes.torsos.setColorAt(i, _tmpColor.setHex(c.top));
    const { yokeSlot, coatSlot } = agents[i];
    if (yokeSlot >= 0) meshes.torsos.setColorAt(totalAgents + yokeSlot, _tmpColor);
    if (coatSlot >= 0) meshes.torsos.setColorAt(totalAgents + coatSlot, _tmpColor.multiplyScalar(0.82));
    meshes.pelvises.setColorAt(i, _tmpColor.setHex(c.bottom));
    meshes.props.setColorAt(
      i,
      _tmpColor.setHex(
        agents[i].meridianCollar ? MERIDIAN_ACCENTS[yokeSlot % MERIDIAN_ACCENTS.length] : c.prop,
      ),
    );

    const lIdx = i * 2;
    const rIdx = lIdx + 1;
    meshes.thighs.setColorAt(lIdx, _tmpColor.setHex(c.bottom));
    meshes.thighs.setColorAt(rIdx, _tmpColor.setHex(c.bottom));
    meshes.shins.setColorAt(lIdx, _tmpColor.setHex(c.bottom));
    meshes.shins.setColorAt(rIdx, _tmpColor.setHex(c.bottom));
    meshes.feet.setColorAt(lIdx, _tmpColor.setHex(c.shoe));
    meshes.feet.setColorAt(rIdx, _tmpColor.setHex(c.shoe));
    meshes.upperArms.setColorAt(lIdx, _tmpColor.setHex(c.top));
    meshes.upperArms.setColorAt(rIdx, _tmpColor.setHex(c.top));
    meshes.forearms.setColorAt(lIdx, _tmpColor.setHex(c.skin));
    meshes.forearms.setColorAt(rIdx, _tmpColor.setHex(c.skin));

    if (agents[i].hasDog && meshes.dogBodies) {
      const d = agents[i].dogIndex;
      meshes.dogBodies.setColorAt(d, _tmpColor.setHex(c.dog));
      meshes.dogHeads.setColorAt(d, _tmpColor.setHex(c.dog));
      for (let leg = 0; leg < 4; leg++) {
        meshes.dogLegs.setColorAt(d * 4 + leg, _tmpColor.setHex(c.dog));
      }
      meshes.dogLeashes.setColorAt(d, _tmpColor.setHex(0x3a2a1d));
    }
  }

  for (let i = 0; i < activeMeshList.length; i++) {
    const m = activeMeshList[i];
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }

  // =========================================================================
  // Movement, Transitions & Behavior Helpers
  // =========================================================================
  function startEdge(agent, fromIdx, toIdx) {
    const fromNode = nodes[fromIdx];
    const toNode = nodes[toIdx];
    const edgeInfo = findEdgeBetween(fromIdx, toIdx);
    if (agent.currentNodeIndex !== fromIdx) {
      agent.prevNodeIndex = agent.currentNodeIndex;
    }
    agent.currentNodeIndex = fromIdx;
    agent.currentNodeId = fromNode.id;
    agent.nextNodeIndex = toIdx;
    agent.edgeLength = edgeInfo ? edgeInfo.length : Math.hypot(toNode.s - fromNode.s, toNode.y - fromNode.y);
    agent.edgeWidth = edgeInfo ? edgeInfo.width : 3.0;
    agent.edgeProgress = 0;
    agent.baseS = fromNode.s;
    agent.baseY = fromNode.y;
    const ds = toNode.s - fromNode.s;
    const dy = toNode.y - fromNode.y;
    if (ds * ds + dy * dy > 1e-8) {
      agent.targetHeading = Math.atan2(ds, dy);
    }
  }

  function pickNextRandomNeighbor(agent) {
    const neighbors = adj[agent.currentNodeIndex];
    if (!neighbors || neighbors.length === 0) return agent.currentNodeIndex;

    // Keep strolling agents on routing nodes (never wander into dead-end spawn/despawn portals)
    let forwardRoutingCount = 0;
    let totalRoutingCount = 0;
    for (let i = 0; i < neighbors.length; i++) {
      const next = neighbors[i].next;
      if (isTransitionNode[next]) continue;
      totalRoutingCount++;
      if (next !== agent.prevNodeIndex) forwardRoutingCount++;
    }

    if (forwardRoutingCount > 0) {
      let pickIdx = Math.floor(rng() * forwardRoutingCount);
      for (let i = 0; i < neighbors.length; i++) {
        const next = neighbors[i].next;
        if (isTransitionNode[next] || next === agent.prevNodeIndex) continue;
        if (pickIdx === 0) return next;
        pickIdx--;
      }
    }

    if (totalRoutingCount > 0) {
      let pickIdx = Math.floor(rng() * totalRoutingCount);
      for (let i = 0; i < neighbors.length; i++) {
        const next = neighbors[i].next;
        if (isTransitionNode[next]) continue;
        if (pickIdx === 0) return next;
        pickIdx--;
      }
    }

    return neighbors[0].next;
  }

  function assignNextTask(agent) {
    const dData = DISTRICT_DATA[agent.district];

    if (agent.archetype === "jogger" && dData.jogLoopIndices.length >= 3) {
      const loop = dData.jogLoopIndices;
      // Find if already on the loop
      let loopIdx = -1;
      for (let i = 0; i < loop.length; i++) {
        if (loop[i] === agent.currentNodeIndex) {
          loopIdx = i;
          break;
        }
      }
      if (loopIdx >= 0) {
        const nextPos = (loopIdx + agent.jogDir + loop.length) % loop.length;
        agent.jogLoopPos = nextPos;
        startEdge(agent, agent.currentNodeIndex, loop[nextPos]);
        return;
      }
      // Route to loop entry node
      const target = loop[agent.jogLoopPos % loop.length];
      if (planPathBetween(agent, agent.currentNodeIndex, target) && agent.pathLen > 0) {
        startEdge(agent, agent.currentNodeIndex, agent.pathNodes[agent.pathCursor++]);
        return;
      }
    }

    if (agent.archetype === "sitter" && dData.benchSpots.length > 0 && agent.legsRemaining <= 0) {
      const entry = dData.benchSpots[Math.floor(rng() * dData.benchSpots.length)];
      agent.targetSpotEntry = entry;
      if (agent.currentNodeIndex === entry.nodeIdx) {
        beginSpotApproach(agent, entry);
        return;
      }
      if (planPathBetween(agent, agent.currentNodeIndex, entry.nodeIdx) && agent.pathLen > 0) {
        startEdge(agent, agent.currentNodeIndex, agent.pathNodes[agent.pathCursor++]);
        return;
      }
    }

    if (agent.archetype === "chat" && dData.chatSpots.length > 0 && agent.legsRemaining <= 0) {
      const entry = agent.targetSpotEntry ?? dData.chatSpots[agent.chatGroupId % dData.chatSpots.length];
      agent.targetSpotEntry = entry;
      if (agent.currentNodeIndex === entry.nodeIdx) {
        beginSpotApproach(agent, entry);
        return;
      }
      if (planPathBetween(agent, agent.currentNodeIndex, entry.nodeIdx) && agent.pathLen > 0) {
        startEdge(agent, agent.currentNodeIndex, agent.pathNodes[agent.pathCursor++]);
        return;
      }
    }

    if (agent.archetype === "tram_waiter" && dData.tramSpots.length > 0 && agent.legsRemaining <= 0) {
      const entry = dData.tramSpots[Math.floor(rng() * dData.tramSpots.length)];
      agent.targetSpotEntry = entry;
      if (agent.currentNodeIndex === entry.nodeIdx) {
        beginSpotApproach(agent, entry);
        return;
      }
      if (planPathBetween(agent, agent.currentNodeIndex, entry.nodeIdx) && agent.pathLen > 0) {
        startEdge(agent, agent.currentNodeIndex, agent.pathNodes[agent.pathCursor++]);
        return;
      }
    }

    if (agent.archetype === "parent" && dData.playSpots.length > 0 && agent.legsRemaining <= 0) {
      const entry = dData.playSpots[Math.floor(rng() * dData.playSpots.length)];
      agent.targetSpotEntry = entry;
      if (agent.currentNodeIndex === entry.nodeIdx) {
        beginSpotApproach(agent, entry);
        return;
      }
      if (planPathBetween(agent, agent.currentNodeIndex, entry.nodeIdx) && agent.pathLen > 0) {
        startEdge(agent, agent.currentNodeIndex, agent.pathNodes[agent.pathCursor++]);
        return;
      }
    }

    if (agent.isGardener && dData.gardenSpots.length > 0 && agent.legsRemaining <= 0) {
      const entry = dData.gardenSpots[Math.floor(rng() * dData.gardenSpots.length)];
      agent.targetSpotEntry = entry;
      if (agent.currentNodeIndex === entry.nodeIdx) {
        beginSpotApproach(agent, entry);
        return;
      }
      if (planPathBetween(agent, agent.currentNodeIndex, entry.nodeIdx) && agent.pathLen > 0) {
        startEdge(agent, agent.currentNodeIndex, agent.pathNodes[agent.pathCursor++]);
        return;
      }
    }

    const nextIdx = pickNextRandomNeighbor(agent);
    startEdge(agent, agent.currentNodeIndex, nextIdx);
  }

  function getSpotTargetCoords(agent, entry, outCoords) {
    const sp = entry.spot;
    if (sp.kind === "chat") {
      const angle = (agent.chatSlot / Math.max(1, agent.chatSize)) * TWO_PI + 0.4;
      const radius = 0.52;
      outCoords.s = sp.s + Math.sin(angle) * radius;
      outCoords.y = sp.y + Math.cos(angle) * radius;
      outCoords.heading = Math.atan2(sp.s - outCoords.s, sp.y - outCoords.y);
      return;
    }
    outCoords.s = sp.s;
    outCoords.y = sp.y;
    outCoords.heading = sp.heading;
  }

  const _spotCoords = { s: 0, y: 0, heading: 0 };

  function beginSpotApproach(agent, entry) {
    agent.targetSpotEntry = entry;
    agent.state = "to_spot";
    agent.portalFade = 1;
    agent.spotOriginS = agent.s;
    agent.spotOriginY = agent.y;
    if (entry.spot.kind === "bench" && entry.spot.residentialRole !== "porch") {
      // 3-stage clean front approach: align Y along street, shift S to bench front, step to seat
      agent.spotStage = 0;
      agent.spotDestS = nodes[entry.nodeIdx].s;
      agent.spotDestY = entry.approachY;
    } else {
      agent.spotStage = 2;
      getSpotTargetCoords(agent, entry, _spotCoords);
      agent.spotDestS = _spotCoords.s;
      agent.spotDestY = _spotCoords.y;
    }
  }

  function beginSpotLeave(agent) {
    const entry = agent.targetSpotEntry;
    if (!entry) {
      agent.state = "walking";
      return;
    }
    agent.state = "from_spot";
    agent.spotOriginS = agent.s;
    agent.spotOriginY = agent.y;
    if (entry.spot.kind === "bench" && entry.spot.residentialRole !== "porch") {
      agent.spotStage = 2; // reverse: step forward to approach front -> shift S to node -> align Y to node
      agent.spotDestS = entry.approachS;
      agent.spotDestY = entry.approachY;
    } else {
      agent.spotStage = 0;
      const node = nodes[entry.nodeIdx];
      agent.spotDestS = node.s;
      agent.spotDestY = node.y;
    }
  }

  function activateAgentAtNode(agent, nodeIdx) {
    const node = nodes[nodeIdx];
    agent.active = true;
    agent.state = "walking";
    agent.retirePending = false;
    agent.currentNodeIndex = nodeIdx;
    agent.currentNodeId = node.id;
    agent.nextNodeIndex = nodeIdx;
    agent.prevNodeIndex = -1;
    agent.s = node.s;
    agent.y = node.y;
    agent.baseS = node.s;
    agent.baseY = node.y;
    agent.offsetS = 0;
    agent.offsetY = 0;
    agent.sitBlend = 0;
    agent.portalFade = node.kind === "door" ? 0 : 1;
    agent.gaitWeight = 0;
    agent.lateralShift = 0;
    agent.pathLen = 0;
    agent.pathCursor = 0;
    agent.legsRemaining = 1 + Math.floor(rng() * 3);
    agent.lastTransitionNodeId = node.id;
    agent.lastTransitionKind = node.kind;
    agent.dogS = node.s;
    agent.dogY = node.y;
    agent.dogOffsetS = 0;
    agent.dogOffsetY = 0;
    if (agent.isLeader) {
      assignNextTask(agent);
      agent.heading = agent.targetHeading;
      agent.dogHeading = agent.heading;
    }
    if (agent.isLeader && agent.partnerIndex >= 0) {
      const follower = agents[agent.partnerIndex];
      activateAgentAtNode(follower, nodeIdx);
      follower.heading = agent.heading;
      follower.targetHeading = agent.targetHeading;
    }
  }

  function deactivateAgentAtNode(agent, nodeIdx) {
    const node = nodes[nodeIdx];
    agent.active = false;
    agent.state = "indoors";
    agent.retirePending = false;
    agent.currentNodeIndex = nodeIdx;
    agent.currentNodeId = node.id;
    agent.nextNodeIndex = nodeIdx;
    agent.s = node.s;
    agent.y = node.y;
    agent.baseS = node.s;
    agent.baseY = node.y;
    agent.offsetS = 0;
    agent.offsetY = 0;
    agent.gaitWeight = 0;
    agent.sitBlend = 0;
    agent.portalFade = 0;
    agent.lateralShift = 0;
    agent.pathLen = 0;
    agent.pathCursor = 0;
    agent.lastTransitionNodeId = node.id;
    agent.lastTransitionKind = node.kind;
    agent.dogS = node.s;
    agent.dogY = node.y;
    agent.dogOffsetS = 0;
    agent.dogOffsetY = 0;
    if (agent.isLeader && agent.partnerIndex >= 0) {
      const follower = agents[agent.partnerIndex];
      deactivateAgentAtNode(follower, nodeIdx);
    }
  }

  function beginRetire(agent) {
    if (agent.state === "retiring" || !agent.active) return;
    if (agent.state === "dwelling" || agent.state === "to_spot") {
      agent.dwellTimer = agent.dwellDuration;
      beginSpotLeave(agent);
      agent.retirePending = true;
      return;
    }
    if (agent.state === "from_spot") {
      agent.retirePending = true;
      return;
    }
    agent.retirePending = false;
    agent.state = "retiring";
    // If already essentially at a transition node, retire immediately at that door/stop
    if (isTransitionNode[agent.currentNodeIndex] && agent.edgeProgress < 0.25) {
      deactivateAgentAtNode(agent, agent.currentNodeIndex);
      return;
    }
    // Plan from nextNodeIndex (finish current edge smoothly, then follow shortest path to nearest door/stop)
    if (isTransitionNode[agent.nextNodeIndex]) {
      agent.pathLen = 0;
      agent.pathCursor = 0;
      return;
    }
    planPathToNearestTransition(agent, agent.nextNodeIndex);
  }

  function cancelRetire(agent) {
    agent.retirePending = false;
    if (agent.state === "retiring") {
      agent.state = "walking";
      agent.pathLen = 0;
      agent.pathCursor = 0;
      if (agent.legsRemaining < 1) {
        agent.legsRemaining = 1;
      }
    }
  }

  // =========================================================================
  // Initial Distribution at initialHour (active agents placed cleanly on network)
  // =========================================================================
  for (let i = 0; i < totalAgents; i++) {
    const agent = agents[i];
    if (!agent.isLeader) continue;
    const dData = DISTRICT_DATA[agent.district];
    const shouldBeActive = isHourInWindows(initialHour, agent.schedule);

    if (!shouldBeActive) {
      deactivateAgentAtNode(agent, agent.homeNodeIndex);
      continue;
    }

    agent.active = true;
    agent.retirePending = false;

    if (agent.archetype === "sitter" && dData.benchSpots.length > 0 && rng() < 0.65) {
      const entry = dData.benchSpots[i % dData.benchSpots.length];
      agent.targetSpotEntry = entry;
      agent.currentNodeIndex = entry.nodeIdx;
      agent.currentNodeId = nodes[entry.nodeIdx].id;
      agent.nextNodeIndex = entry.nodeIdx;
      agent.state = "dwelling";
      agent.s = entry.spot.s;
      agent.y = entry.spot.y;
      agent.baseS = entry.spot.s;
      agent.baseY = entry.spot.y;
      agent.offsetS = 0;
      agent.offsetY = 0;
      agent.heading = entry.spot.heading;
      agent.targetHeading = entry.spot.heading;
      agent.sitBlend = 1;
      agent.gaitWeight = 0;
      agent.dwellDuration = 16 + rng() * 20;
      agent.dwellTimer = rng() * agent.dwellDuration;
      continue;
    }

    if (agent.archetype === "chat" && agent.targetSpotEntry) {
      const entry = agent.targetSpotEntry;
      agent.currentNodeIndex = entry.nodeIdx;
      agent.currentNodeId = nodes[entry.nodeIdx].id;
      agent.nextNodeIndex = entry.nodeIdx;
      agent.state = "dwelling";
      getSpotTargetCoords(agent, entry, _spotCoords);
      agent.s = _spotCoords.s;
      agent.y = _spotCoords.y;
      agent.baseS = _spotCoords.s;
      agent.baseY = _spotCoords.y;
      agent.offsetS = 0;
      agent.offsetY = 0;
      agent.heading = _spotCoords.heading;
      agent.targetHeading = _spotCoords.heading;
      agent.sitBlend = 0;
      agent.gaitWeight = 0;
      agent.dwellDuration = 14 + rng() * 18;
      agent.dwellTimer = rng() * agent.dwellDuration;
      continue;
    }

    if (agent.archetype === "tram_waiter" && dData.tramSpots.length > 0 && rng() < 0.65) {
      const entry = dData.tramSpots[i % dData.tramSpots.length];
      agent.targetSpotEntry = entry;
      agent.currentNodeIndex = entry.nodeIdx;
      agent.currentNodeId = nodes[entry.nodeIdx].id;
      agent.nextNodeIndex = entry.nodeIdx;
      agent.state = "dwelling";
      agent.s = entry.spot.s;
      agent.y = entry.spot.y;
      agent.baseS = entry.spot.s;
      agent.baseY = entry.spot.y;
      agent.offsetS = 0;
      agent.offsetY = 0;
      agent.heading = entry.spot.heading;
      agent.targetHeading = entry.spot.heading;
      agent.sitBlend = 0;
      agent.gaitWeight = 0;
      agent.dwellDuration = 15 + rng() * 15;
      agent.dwellTimer = rng() * agent.dwellDuration;
      continue;
    }

    if (agent.isGardener && dData.gardenSpots.length > 0 && rng() < 0.75) {
      const entry = dData.gardenSpots[i % dData.gardenSpots.length];
      agent.targetSpotEntry = entry;
      agent.currentNodeIndex = entry.nodeIdx;
      agent.currentNodeId = nodes[entry.nodeIdx].id;
      agent.nextNodeIndex = entry.nodeIdx;
      agent.state = "dwelling";
      agent.s = entry.spot.s;
      agent.y = entry.spot.y;
      agent.baseS = entry.spot.s;
      agent.baseY = entry.spot.y;
      agent.offsetS = 0;
      agent.offsetY = 0;
      agent.heading = entry.spot.heading;
      agent.targetHeading = entry.spot.heading;
      agent.sitBlend = 0;
      agent.gaitWeight = 0;
      agent.dwellDuration = 16 + rng() * 18;
      agent.dwellTimer = rng() * agent.dwellDuration;
      continue;
    }

    if (agent.archetype === "jogger" && dData.jogLoopIndices.length >= 3) {
      const loop = dData.jogLoopIndices;
      const startPos = agent.jogLoopPos % loop.length;
      const nextPos = (startPos + agent.jogDir + loop.length) % loop.length;
      agent.state = "walking";
      startEdge(agent, loop[startPos], loop[nextPos]);
      const t = rng() * 0.85;
      agent.edgeProgress = agent.edgeLength * t;
      const a = nodes[agent.currentNodeIndex];
      const b = nodes[agent.nextNodeIndex];
      agent.baseS = a.s + (b.s - a.s) * t;
      agent.baseY = a.y + (b.y - a.y) * t;
      agent.s = agent.baseS;
      agent.y = agent.baseY;
      agent.offsetS = 0;
      agent.offsetY = 0;
      agent.heading = agent.targetHeading;
      agent.gaitWeight = 1;
      continue;
    }

    // Place walking agents along a random valid routing edge in their district
    const startNodeIdx = dData.walkNodes[Math.floor(rng() * dData.walkNodes.length)];
    const neighbors = adj[startNodeIdx];
    let routingNeighborCount = 0;
    for (let k = 0; k < neighbors.length; k++) {
      if (!isTransitionNode[neighbors[k].next]) routingNeighborCount++;
    }
    let nextIdx = startNodeIdx;
    if (routingNeighborCount > 0) {
      let pickIdx = Math.floor(rng() * routingNeighborCount);
      for (let k = 0; k < neighbors.length; k++) {
        if (isTransitionNode[neighbors[k].next]) continue;
        if (pickIdx === 0) {
          nextIdx = neighbors[k].next;
          break;
        }
        pickIdx--;
      }
    } else if (neighbors.length > 0) {
      nextIdx = neighbors[0].next;
    }
    agent.state = "walking";
    startEdge(agent, startNodeIdx, nextIdx);
    const frac = 0.15 + rng() * 0.7;
    agent.edgeProgress = agent.edgeLength * frac;
    const fromN = nodes[agent.currentNodeIndex];
    const toN = nodes[agent.nextNodeIndex];
    const baseS = fromN.s + (toN.s - fromN.s) * frac;
    const baseY = fromN.y + (toN.y - fromN.y) * frac;
    agent.baseS = baseS;
    agent.baseY = baseY;
    agent.heading = agent.targetHeading;
    agent.gaitWeight = 1;
    let initTaper = 1.0;
    if (isTransitionNode[agent.currentNodeIndex] && agent.edgeProgress < DOOR_TAPER_DIST) {
      initTaper = Math.min(initTaper, agent.edgeProgress / DOOR_TAPER_DIST);
    }
    const initDistNext = agent.edgeLength - agent.edgeProgress;
    if (isTransitionNode[agent.nextNodeIndex] && initDistNext < DOOR_TAPER_DIST) {
      initTaper = Math.min(initTaper, initDistNext / DOOR_TAPER_DIST);
    }
    const rightS = Math.cos(agent.heading);
    const rightY = -Math.sin(agent.heading);
    const leaderOff = Math.max(
      -agent.edgeWidth * 0.35,
      Math.min(agent.edgeWidth * 0.35, agent.sideOffset * initTaper),
    );
    agent.offsetS = rightS * leaderOff;
    agent.offsetY = rightY * leaderOff;
    agent.s = baseS + agent.offsetS;
    agent.y = baseY + agent.offsetY;
    agent.dogOffsetS = Math.sin(agent.heading) * (0.88 * initTaper) + rightS * (0.34 * initTaper);
    agent.dogOffsetY = Math.cos(agent.heading) * (0.88 * initTaper) + rightY * (0.34 * initTaper);
    agent.dogS = agent.s + agent.dogOffsetS;
    agent.dogY = agent.y + agent.dogOffsetY;
    agent.dogHeading = agent.heading;

    if (agent.partnerIndex >= 0) {
      const follower = agents[agent.partnerIndex];
      follower.active = true;
      follower.state = "walking";
      follower.retirePending = false;
      follower.currentNodeIndex = agent.currentNodeIndex;
      follower.currentNodeId = agent.currentNodeId;
      follower.nextNodeIndex = agent.nextNodeIndex;
      follower.heading = agent.heading;
      follower.targetHeading = agent.targetHeading;
      follower.gaitWeight = 1;
      const followerOff = Math.max(
        -agent.edgeWidth * 0.35,
        Math.min(agent.edgeWidth * 0.35, follower.sideOffset * initTaper),
      );
      follower.baseS = baseS;
      follower.baseY = baseY;
      follower.offsetS = rightS * followerOff;
      follower.offsetY = rightY * followerOff;
      follower.s = baseS + follower.offsetS;
      follower.y = baseY + follower.offsetY;
    }
  }

  // =========================================================================
  // Simulation Step (Zero Allocations)
  // =========================================================================
  function moveTowardPoint(agent, destS, destY, stepDist) {
    const ds = destS - agent.s;
    const dy = destY - agent.y;
    const dist = Math.hypot(ds, dy);
    if (dist <= 1e-6 || dist <= stepDist) {
      agent.s = destS;
      agent.y = destY;
      _moveResult.arrived = true;
      _moveResult.moved = dist;
      return _moveResult;
    }
    const ratio = stepDist / dist;
    agent.s += ds * ratio;
    agent.y += dy * ratio;
    agent.targetHeading = Math.atan2(ds, dy);
    _moveResult.arrived = false;
    _moveResult.moved = stepDist;
    return _moveResult;
  }

  function advanceLeader(agent, dt, hour, hasPlayer, playerS, playerY) {
    const scheduled = isHourInWindows(hour, agent.schedule);

    if (!agent.active) {
      if (scheduled) {
        activateAgentAtNode(agent, agent.homeNodeIndex);
      }
      return;
    }

    if (scheduled) {
      if (agent.retirePending || agent.state === "retiring") {
        cancelRetire(agent);
      }
    } else if (agent.state !== "retiring") {
      beginRetire(agent);
      if (!agent.active) return;
    }

    agent.poseTimer += dt;

    // Handle seated blend smoothly
    const wantsSeated =
      agent.state === "dwelling" &&
      agent.targetSpotEntry !== null &&
      agent.targetSpotEntry.spot.kind === "bench";
    if (wantsSeated) {
      agent.sitBlend = Math.min(1, agent.sitBlend + dt / SIT_TRANSITION_DURATION);
    } else if (agent.sitBlend > 0) {
      agent.sitBlend = Math.max(0, agent.sitBlend - dt / SIT_TRANSITION_DURATION);
      // Finish standing before walking off bench
      if (agent.sitBlend > 0.05 && agent.state === "from_spot") {
        agent.gaitWeight = Math.max(0, agent.gaitWeight - dt * 3);
        return;
      }
    }

    // DWELLING AT BENCH / CHAT / TRAM SPOT
    if (agent.state === "dwelling") {
      agent.baseS = agent.s;
      agent.baseY = agent.y;
      agent.gaitWeight = Math.max(0, agent.gaitWeight - dt * 3.0);
      const dH = shortestAngleDiff(agent.targetHeading, agent.heading);
      agent.heading += dH * Math.min(1, dt * 6.0);
      agent.dwellTimer += dt;
      if (agent.dwellTimer >= agent.dwellDuration || agent.retirePending) {
        beginSpotLeave(agent);
      }
      return;
    }

    // APPROACHING SPOT
    if (agent.state === "to_spot") {
      const entry = agent.targetSpotEntry;
      const move = moveTowardPoint(agent, agent.spotDestS, agent.spotDestY, agent.baseSpeed * dt);
      agent.baseS = agent.s;
      agent.baseY = agent.y;
      agent.offsetS = 0;
      agent.offsetY = 0;
      agent.gaitWeight = Math.min(1, agent.gaitWeight + dt * 3.5);
      agent.gaitPhase = (agent.gaitPhase + (move.moved / agent.strideLength) * TWO_PI) % TWO_PI;
      const dH = shortestAngleDiff(agent.targetHeading, agent.heading);
      agent.heading += dH * Math.min(1, dt * 8.0);
      if (move.arrived) {
        if (entry.spot.kind === "bench" && agent.spotStage === 0) {
          agent.spotStage = 1;
          agent.spotDestS = entry.approachS;
          agent.spotDestY = entry.approachY;
        } else if (entry.spot.kind === "bench" && agent.spotStage === 1) {
          agent.spotStage = 2;
          agent.spotDestS = entry.spot.s;
          agent.spotDestY = entry.spot.y;
        } else {
          agent.state = "dwelling";
          agent.dwellTimer = 0;
          agent.dwellDuration = 15 + rng() * 18;
          getSpotTargetCoords(agent, entry, _spotCoords);
          agent.targetHeading = _spotCoords.heading;
          if (agent.retirePending) {
            beginSpotLeave(agent);
          }
        }
      }
      return;
    }

    // LEAVING SPOT BACK TO NODE
    if (agent.state === "from_spot") {
      const entry = agent.targetSpotEntry;
      const move = moveTowardPoint(agent, agent.spotDestS, agent.spotDestY, agent.baseSpeed * dt);
      agent.baseS = agent.s;
      agent.baseY = agent.y;
      agent.offsetS = 0;
      agent.offsetY = 0;
      agent.gaitWeight = Math.min(1, agent.gaitWeight + dt * 3.5);
      agent.gaitPhase = (agent.gaitPhase + (move.moved / agent.strideLength) * TWO_PI) % TWO_PI;
      const dH = shortestAngleDiff(agent.targetHeading, agent.heading);
      agent.heading += dH * Math.min(1, dt * 8.0);
      if (move.arrived) {
        if (entry.spot.kind === "bench" && agent.spotStage === 2) {
          agent.spotStage = 1;
          agent.spotDestS = nodes[entry.nodeIdx].s;
          agent.spotDestY = entry.approachY;
        } else if (entry.spot.kind === "bench" && agent.spotStage === 1) {
          agent.spotStage = 0;
          agent.spotDestS = nodes[entry.nodeIdx].s;
          agent.spotDestY = nodes[entry.nodeIdx].y;
        } else {
          agent.currentNodeIndex = entry.nodeIdx;
          agent.currentNodeId = nodes[entry.nodeIdx].id;
          agent.nextNodeIndex = entry.nodeIdx;
          agent.prevNodeIndex = -1;
          agent.baseS = nodes[entry.nodeIdx].s;
          agent.baseY = nodes[entry.nodeIdx].y;
          agent.offsetS = 0;
          agent.offsetY = 0;
          agent.legsRemaining = 2 + Math.floor(rng() * 3);
          if (agent.retirePending || !scheduled) {
            agent.retirePending = false;
            agent.state = "retiring";
            if (isTransitionNode[agent.currentNodeIndex]) {
              deactivateAgentAtNode(agent, agent.currentNodeIndex);
              return;
            }
            const destDoor = planPathToNearestTransition(agent, agent.currentNodeIndex);
            if (destDoor >= 0 && agent.pathLen > 0) {
              startEdge(agent, agent.currentNodeIndex, agent.pathNodes[agent.pathCursor++]);
            } else {
              deactivateAgentAtNode(agent, agent.homeNodeIndex);
            }
          } else {
            agent.state = "walking";
            assignNextTask(agent);
          }
        }
      }
      return;
    }

    // WALKING OR RETIRING ALONG GRAPH EDGES
    if (agent.edgeLength <= 1e-5) {
      if (agent.state === "retiring" && isTransitionNode[agent.currentNodeIndex]) {
        deactivateAgentAtNode(agent, agent.currentNodeIndex);
        return;
      }
      assignNextTask(agent);
      return;
    }

    // Optional bounded player avoidance (stays strictly inside safe edge lane)
    let speedFactor = 1.0;
    let desiredLateral = 0;
    if (hasPlayer) {
      const pds = playerS - agent.s;
      const pdy = playerY - agent.y;
      const pDistSq = pds * pds + pdy * pdy;
      if (pDistSq < PLAYER_AVOID_RADIUS * PLAYER_AVOID_RADIUS && pDistSq > 1e-6) {
        const pDist = Math.sqrt(pDistSq);
        const fwdS = Math.sin(agent.heading);
        const fwdY = Math.cos(agent.heading);
        const rightS = Math.cos(agent.heading);
        const rightY = -Math.sin(agent.heading);
        const along = pds * fwdS + pdy * fwdY;
        const side = pds * rightS + pdy * rightY;
        if (along > -0.25) {
          const maxShift = Math.min(0.65, agent.edgeWidth * 0.25);
          desiredLateral = (side >= 0 ? -1 : 1) * maxShift * (1 - pDist / PLAYER_AVOID_RADIUS);
          if (pDist < 0.85 && Math.abs(side) < 0.45) {
            speedFactor = 0.25;
          }
        }
      }
    }
    agent.lateralShift += (desiredLateral - agent.lateralShift) * Math.min(1, dt * 4.0);

    const stepSpeed = (agent.state === "retiring" ? Math.max(agent.baseSpeed, 1.35) : agent.baseSpeed) * speedFactor;
    agent.speed = stepSpeed;
    const step = stepSpeed * dt;
    agent.edgeProgress += step;
    agent.gaitWeight = Math.min(1, agent.gaitWeight + dt * 4.0) * (speedFactor < 0.35 ? 0.5 : 1);
    agent.gaitPhase = (agent.gaitPhase + (step / agent.strideLength) * TWO_PI) % TWO_PI;

    let hops = 0;
    while (agent.edgeProgress >= agent.edgeLength && hops < 4) {
      hops++;
      const overshoot = agent.edgeProgress - agent.edgeLength;
      const prevFromIdx = agent.currentNodeIndex;
      const arrivedIdx = agent.nextNodeIndex;
      agent.prevNodeIndex = prevFromIdx;
      agent.currentNodeIndex = arrivedIdx;
      agent.currentNodeId = nodes[arrivedIdx].id;
      agent.baseS = nodes[arrivedIdx].s;
      agent.baseY = nodes[arrivedIdx].y;
      agent.edgeProgress = 0;

      if (agent.state === "retiring") {
        if (isTransitionNode[arrivedIdx]) {
          deactivateAgentAtNode(agent, arrivedIdx);
          return;
        }
        if (agent.pathCursor < agent.pathLen) {
          startEdge(agent, arrivedIdx, agent.pathNodes[agent.pathCursor++]);
        } else {
          const doorIdx = planPathToNearestTransition(agent, arrivedIdx);
          if (doorIdx === arrivedIdx) {
            deactivateAgentAtNode(agent, arrivedIdx);
            return;
          }
          if (doorIdx >= 0 && agent.pathLen > 0) {
            startEdge(agent, arrivedIdx, agent.pathNodes[agent.pathCursor++]);
          } else {
            deactivateAgentAtNode(agent, agent.homeNodeIndex);
            return;
          }
        }
      } else if (agent.pathCursor < agent.pathLen) {
        startEdge(agent, arrivedIdx, agent.pathNodes[agent.pathCursor++]);
      } else {
        agent.legsRemaining--;
        if (
          agent.targetSpotEntry &&
          agent.legsRemaining <= 0 &&
          arrivedIdx === agent.targetSpotEntry.nodeIdx &&
          (agent.archetype === "sitter" ||
            agent.archetype === "chat" ||
            agent.archetype === "tram_waiter" ||
            agent.archetype === "parent" ||
            agent.isGardener)
        ) {
          beginSpotApproach(agent, agent.targetSpotEntry);
          return;
        }
        assignNextTask(agent);
        if (agent.state !== "walking") {
          return;
        }
      }

      if (agent.edgeLength <= 1e-5) break;
      agent.edgeProgress = overshoot;
    }

    const fromNode = nodes[agent.currentNodeIndex];
    const toNode = nodes[agent.nextNodeIndex];
    const clampedProg = agent.edgeLength > 1e-5 ? Math.min(agent.edgeProgress, agent.edgeLength) : 0;
    const t = agent.edgeLength > 1e-5 ? clampedProg / agent.edgeLength : 0;
    const baseS = fromNode.s + (toNode.s - fromNode.s) * t;
    const baseY = fromNode.y + (toNode.y - fromNode.y) * t;
    agent.baseS = baseS;
    agent.baseY = baseY;

    const dirS = agent.edgeLength > 1e-5 ? (toNode.s - fromNode.s) / agent.edgeLength : Math.sin(agent.heading);
    const dirY = agent.edgeLength > 1e-5 ? (toNode.y - fromNode.y) / agent.edgeLength : Math.cos(agent.heading);
    agent.targetHeading = Math.atan2(dirS, dirY);
    const dH = shortestAngleDiff(agent.targetHeading, agent.heading);
    agent.heading += dH * Math.min(1, dt * 8.0);

    // Taper side offset cleanly to 0 near transition doors/stops so pairs enter/exit through the door
    let taper = 1.0;
    if (isTransitionNode[agent.currentNodeIndex] && clampedProg < DOOR_TAPER_DIST) {
      taper = Math.min(taper, clampedProg / DOOR_TAPER_DIST);
    }
    const distToNext = agent.edgeLength - clampedProg;
    if (isTransitionNode[agent.nextNodeIndex] && distToNext < DOOR_TAPER_DIST) {
      taper = Math.min(taper, distToNext / DOOR_TAPER_DIST);
    }

    let doorFade = 1.0;
    if (nodes[agent.currentNodeIndex].kind === "door" && clampedProg < DOOR_FADE_DIST) {
      doorFade = Math.min(doorFade, smoothstep(clampedProg / DOOR_FADE_DIST));
    }
    if (
      agent.state === "retiring" &&
      nodes[agent.nextNodeIndex].kind === "door" &&
      distToNext < DOOR_FADE_DIST
    ) {
      doorFade = Math.min(doorFade, smoothstep(distToNext / DOOR_FADE_DIST));
    }
    agent.portalFade = doorFade;

    const clampedOffset = Math.max(
      -agent.edgeWidth * 0.35,
      Math.min(agent.edgeWidth * 0.35, (agent.sideOffset + agent.lateralShift) * taper),
    );
    // Right perpendicular to (dirS, dirY) is (dirY, -dirS); continuously blend 2D world offset across junctions
    const targetOffsetS = dirY * clampedOffset;
    const targetOffsetY = -dirS * clampedOffset;
    blendOffset2D(
      agent.offsetS,
      agent.offsetY,
      targetOffsetS,
      targetOffsetY,
      OFFSET_BLEND_RATE,
      MAX_OFFSET_BLEND_SPEED,
      dt,
    );
    agent.offsetS = _blendOut.x;
    agent.offsetY = _blendOut.y;
    agent.s = baseS + agent.offsetS;
    agent.y = baseY + agent.offsetY;

    // Update companion dog position smoothly across junctions if dog walker
    if (agent.hasDog) {
      const dogForward = 0.88 * taper;
      const dogRight = 0.34 * taper;
      const targetDogOffS = dirS * dogForward + dirY * dogRight;
      const targetDogOffY = dirY * dogForward - dirS * dogRight;
      blendOffset2D(
        agent.dogOffsetS,
        agent.dogOffsetY,
        targetDogOffS,
        targetDogOffY,
        DOG_BLEND_RATE,
        MAX_DOG_BLEND_SPEED,
        dt,
      );
      agent.dogOffsetS = _blendOut.x;
      agent.dogOffsetY = _blendOut.y;
      const prevDogS = agent.dogS;
      const prevDogY = agent.dogY;
      agent.dogS = agent.s + agent.dogOffsetS;
      agent.dogY = agent.y + agent.dogOffsetY;
      const dDogS = agent.dogS - prevDogS;
      const dDogY = agent.dogY - prevDogY;
      const desiredDogHeading =
        dDogS * dDogS + dDogY * dDogY > 1e-8 ? Math.atan2(dDogS, dDogY) : agent.heading;
      agent.dogHeading += shortestAngleDiff(desiredDogHeading, agent.dogHeading) * Math.min(1, dt * 8.0);
      agent.dogPhase = (agent.dogPhase + (step / 0.65) * TWO_PI) % TWO_PI;
    }
  }

  function syncFollower(follower, leader, dt) {
    follower.active = leader.active;
    follower.state = leader.state;
    follower.retirePending = leader.retirePending;
    follower.currentNodeIndex = leader.currentNodeIndex;
    follower.currentNodeId = leader.currentNodeId;
    follower.nextNodeIndex = leader.nextNodeIndex;
    follower.lastTransitionNodeId = leader.lastTransitionNodeId;
    follower.lastTransitionKind = leader.lastTransitionKind;
    follower.poseTimer += dt;

    if (!leader.active) {
      follower.s = leader.s;
      follower.y = leader.y;
      follower.baseS = leader.baseS;
      follower.baseY = leader.baseY;
      follower.offsetS = 0;
      follower.offsetY = 0;
      follower.gaitWeight = 0;
      follower.portalFade = 0;
      return;
    }

    const fromNode = nodes[leader.currentNodeIndex];
    const toNode = nodes[leader.nextNodeIndex];
    const len = leader.edgeLength;
    let dirS = Math.sin(leader.heading);
    let dirY = Math.cos(leader.heading);
    const baseS = leader.baseS;
    const baseY = leader.baseY;
    let taper = 1.0;

    if (len > 1e-5 && (leader.state === "walking" || leader.state === "retiring")) {
      const clampedProg = Math.max(0, Math.min(len, leader.edgeProgress));
      dirS = (toNode.s - fromNode.s) / len;
      dirY = (toNode.y - fromNode.y) / len;
      if (isTransitionNode[leader.currentNodeIndex] && clampedProg < DOOR_TAPER_DIST) {
        taper = Math.min(taper, clampedProg / DOOR_TAPER_DIST);
      }
      const distToNext = len - clampedProg;
      if (isTransitionNode[leader.nextNodeIndex] && distToNext < DOOR_TAPER_DIST) {
        taper = Math.min(taper, distToNext / DOOR_TAPER_DIST);
      }
    }

    const clampedOffset = Math.max(
      -leader.edgeWidth * 0.35,
      Math.min(leader.edgeWidth * 0.35, (follower.sideOffset + leader.lateralShift) * taper),
    );
    const targetOffsetS = dirY * clampedOffset;
    const targetOffsetY = -dirS * clampedOffset;
    blendOffset2D(
      follower.offsetS,
      follower.offsetY,
      targetOffsetS,
      targetOffsetY,
      OFFSET_BLEND_RATE,
      MAX_OFFSET_BLEND_SPEED,
      dt,
    );
    follower.baseS = baseS;
    follower.baseY = baseY;
    follower.offsetS = _blendOut.x;
    follower.offsetY = _blendOut.y;
    follower.s = baseS + follower.offsetS;
    follower.y = baseY + follower.offsetY;
    follower.heading = leader.heading;
    follower.targetHeading = leader.targetHeading;
    follower.speed = leader.speed;
    follower.portalFade = leader.portalFade;
    follower.gaitWeight = leader.gaitWeight;
    follower.gaitPhase = (follower.gaitPhase + ((leader.speed * dt) / follower.strideLength) * TWO_PI) % TWO_PI;
  }

  // =========================================================================
  // Instanced Mesh Pose Synchronization (Zero Allocations)
  // =========================================================================
  function writeAllMatrices() {
    for (let i = 0; i < totalAgents; i++) {
      const a = agents[i];
      const lIdx = i * 2;
      const rIdx = lIdx + 1;
      const pilot = a.yokeSlot >= 0;

      if (!a.active || a.portalFade <= 0.005) {
        const theta = a.s / RADIUS;
        const px = RADIUS * Math.sin(theta);
        const py = a.y;
        const pz = -RADIUS * Math.cos(theta);
        setHiddenMatrix(meshes.heads, i, px, py, pz);
        setHiddenMatrix(meshes.hair, i, px, py, pz);
        setHiddenMatrix(meshes.torsos, i, px, py, pz);
        if (pilot) setHiddenMatrix(meshes.torsos, totalAgents + a.yokeSlot, px, py, pz);
        if (a.coatSlot >= 0) setHiddenMatrix(meshes.torsos, totalAgents + a.coatSlot, px, py, pz);
        setHiddenMatrix(meshes.pelvises, i, px, py, pz);
        setHiddenMatrix(meshes.props, i, px, py, pz);
        setHiddenMatrix(meshes.thighs, lIdx, px, py, pz);
        setHiddenMatrix(meshes.thighs, rIdx, px, py, pz);
        setHiddenMatrix(meshes.shins, lIdx, px, py, pz);
        setHiddenMatrix(meshes.shins, rIdx, px, py, pz);
        setHiddenMatrix(meshes.feet, lIdx, px, py, pz);
        setHiddenMatrix(meshes.feet, rIdx, px, py, pz);
        setHiddenMatrix(meshes.upperArms, lIdx, px, py, pz);
        setHiddenMatrix(meshes.upperArms, rIdx, px, py, pz);
        setHiddenMatrix(meshes.forearms, lIdx, px, py, pz);
        setHiddenMatrix(meshes.forearms, rIdx, px, py, pz);
        if (a.hasDog && meshes.dogBodies) {
          const d = a.dogIndex;
          setHiddenMatrix(meshes.dogBodies, d, px, py, pz);
          setHiddenMatrix(meshes.dogHeads, d, px, py, pz);
          setHiddenMatrix(meshes.dogLeashes, d, px, py, pz);
          for (let leg = 0; leg < 4; leg++) {
            setHiddenMatrix(meshes.dogLegs, d * 4 + leg, px, py, pz);
          }
        }
        continue;
      }

      const fade = a.portalFade;
      const sc = a.scale * fade;
      const gw = a.gaitWeight;
      const sit = smoothstep(a.sitBlend);
      const swing = Math.sin(a.gaitPhase);
      const clock = a.poseTimer;

      buildAgentFrame(a.s, a.y, a.height, a.heading);

      // Gait vs Jog vs Sit kinematics
      const thighAmp = a.isJogger ? 0.72 : 0.44;
      const shinAmp = a.isJogger ? 1.1 : 0.65;
      const armAmp = a.isJogger ? 0.65 : 0.34;
      const bob = Math.abs(swing) * (a.isJogger ? 0.06 : 0.032) * gw * sc;

      const walkLeftThigh = swing * thighAmp * gw;
      const walkRightThigh = -swing * thighAmp * gw;
      const walkLeftKnee = -Math.max(0, swing * shinAmp) * gw;
      const walkRightKnee = -Math.max(0, -swing * shinAmp) * gw;

      const leftThighPitch = walkLeftThigh * (1 - sit) + 1.40 * sit;
      const rightThighPitch = walkRightThigh * (1 - sit) + 1.40 * sit;
      const leftShinPitch = (walkLeftThigh + walkLeftKnee) * (1 - sit) + 0.04 * sit;
      const rightShinPitch = (walkRightThigh + walkRightKnee) * (1 - sit) + 0.04 * sit;

      const pelvisZ = (0.84 * (1 - sit) + 0.532 * sit) * sc + bob * (1 - sit);
      const pelvisY = -0.28 * sit * sc;
      const torsoLean = a.isJogger ? -0.14 * gw : -0.04 * sit;
      const torsoTwist = swing * (a.isJogger ? 0.07 : 0.04) * gw * (1 - sit);

      // Head idle look / chat nod / tram sky-check
      let headYaw = 0;
      let headPitch = 0;
      if (a.state === "dwelling") {
        if (a.archetype === "chat") {
          headYaw = Math.sin(clock * 1.4 + a.index) * 0.14;
          headPitch = Math.sin(clock * 2.6 + a.index) * 0.08;
        } else if (a.archetype === "tram_waiter") {
          headYaw = Math.sin(clock * 0.7 + a.index) * 0.22;
          headPitch = 0.14 + 0.12 * Math.sin(clock * 0.55 + a.index);
        } else {
          headYaw = Math.sin(clock * 0.6 + a.index) * 0.24;
          headPitch = -0.05 + 0.04 * Math.sin(clock * 0.9 + a.index);
        }
      } else if (a.archetype === "pair" || a.archetype === "parent") {
        // Occasional glance toward partner
        headYaw = (a.sideOffset < 0 ? -1 : 1) * (0.08 + 0.08 * Math.sin(clock * 0.8 + a.index));
      }

      // Pelvis & Torso
      setPartMatrix(meshes.pelvises, i, 0, pelvisY, pelvisZ, 0, 0, torsoTwist * 0.5, 0.30 * sc, 0.19 * sc, 0.17 * sc);

      const torsoCenterZ = pelvisZ + 0.30 * sc;
      const torsoCenterY = pelvisY - Math.sin(torsoLean) * 0.22 * sc;
      const torsoWidth = pilot
        ? 0.335 + (a.index % 4) * 0.012 + (a.coatSlot >= 0 ? 0.008 : 0)
        : 0.34;
      setPartMatrix(meshes.torsos, i, 0, torsoCenterY, torsoCenterZ, torsoLean, 0, torsoTwist, torsoWidth * sc, 0.21 * sc, 0.45 * sc);

      // Meridian shoulder yokes and long-coat hems ride in the spare torso instances.
      if (pilot) {
        const yokeY = torsoCenterY - Math.sin(torsoLean) * 0.15 * sc;
        const yokeZ = torsoCenterZ + Math.cos(torsoLean) * 0.15 * sc;
        setPartMatrix(
          meshes.torsos,
          totalAgents + a.yokeSlot,
          0,
          yokeY,
          yokeZ,
          torsoLean,
          0,
          torsoTwist,
          (torsoWidth + 0.06) * sc,
          0.22 * sc,
          0.11 * sc,
        );
      }
      if (a.coatSlot >= 0) {
        setPartMatrix(
          meshes.torsos,
          totalAgents + a.coatSlot,
          0,
          pelvisY,
          pelvisZ - 0.10 * sc,
          0,
          0,
          torsoTwist * 0.5,
          (torsoWidth + 0.02) * sc,
          0.25 * sc,
          0.24 * sc,
        );
      }

      // Head & Hair/Hat
      const headZ = pelvisZ + 0.66 * sc;
      const headY = pelvisY - Math.sin(torsoLean) * 0.48 * sc;
      setPartMatrix(meshes.heads, i, 0, headY, headZ, headPitch, 0, headYaw + torsoTwist * 0.4, 0.20 * sc, 0.20 * sc, 0.22 * sc);

      let hairW = a.hairStyle === 2 ? 0.31 : a.hairStyle === 1 ? 0.22 : 0.215;
      let hairD = a.hairStyle === 2 ? 0.31 : a.hairStyle === 1 ? 0.22 : 0.215;
      let hairH = a.hairStyle === 2 ? 0.055 : a.hairStyle === 1 ? 0.12 : a.hairStyle === 3 ? 0.06 : 0.09;
      if (pilot) {
        const trim = a.hairStyle === 2 ? 0.018 : (a.yokeSlot % 3) * 0.009;
        hairW += trim;
        hairD += trim;
        if (a.hairStyle === 0) hairH += 0.01;
      }
      const hairZ = headZ + (0.11 + hairH * 0.42) * sc;
      const hairY = headY + (pilot && a.hairStyle !== 2 ? -0.012 * sc : 0);
      setPartMatrix(meshes.hair, i, 0, hairY, hairZ, headPitch, 0, headYaw + torsoTwist * 0.4, hairW * sc, hairD * sc, hairH * sc);

      // Props (scarf / backpack / side satchel / hidden)
      if (a.meridianCollar) {
        setPartMatrix(
          meshes.props,
          i,
          0,
          torsoCenterY - Math.sin(torsoLean) * 0.205 * sc,
          torsoCenterZ + Math.cos(torsoLean) * 0.205 * sc,
          torsoLean,
          0,
          torsoTwist,
          0.28 * sc,
          0.20 * sc,
          0.08 * sc,
        );
      } else if (a.propStyle === 1) {
        setPartMatrix(
          meshes.props,
          i,
          0,
          torsoCenterY - 0.16 * sc,
          torsoCenterZ + 0.02 * sc,
          torsoLean,
          0,
          torsoTwist,
          0.22 * sc,
          0.12 * sc,
          0.30 * sc,
        );
      } else if (a.propStyle === 2) {
        setPartMatrix(
          meshes.props,
          i,
          0.21 * sc,
          pelvisY + 0.02 * sc,
          pelvisZ + 0.04 * sc,
          0,
          0,
          torsoTwist * 0.5,
          0.09 * sc,
          0.20 * sc,
          0.22 * sc,
        );
      } else {
        setPartMatrix(meshes.props, i, 0, pelvisY, pelvisZ, 0, 0, 0, 0, 0, 0);
      }

      // Legs (Left & Right)
      const Lt = (pilot ? 0.413 : 0.37) * sc;
      const Ls = Lt;
      const hipZ = pelvisZ - 0.03 * sc;

      for (let side = 0; side < 2; side++) {
        const slot = side === 0 ? lIdx : rIdx;
        const hipX = (side === 0 ? -0.095 : 0.095) * sc;
        let tPitch = side === 0 ? leftThighPitch : rightThighPitch;
        let sPitch = side === 0 ? leftShinPitch : rightShinPitch;
        if (pilot) {
          // Phase advances by distance. During stance the ankle travels back
          // by exactly half a stride; the return arc lifts the other shoe.
          const phase = (a.gaitPhase / TWO_PI + side * 0.5) % 1;
          const reach = (Math.abs(phase - 0.5) - 0.25) * a.strideLength * gw * fade;
          const lift = phase < 0.5 ? 0 : -Math.sin(phase * TWO_PI) * 0.09 * gw;
          const drop = hipZ - (0.07 + lift) * sc;
          const angle = Math.atan2(reach, drop);
          const bend = Math.acos(Math.min(1, Math.hypot(reach, drop) / (2 * Lt)));
          tPitch = angle + bend;
          sPitch = angle - bend;
        }

        const thighCY = pelvisY + 0.5 * Lt * Math.sin(tPitch);
        const thighCZ = hipZ - 0.5 * Lt * Math.cos(tPitch);
        setPartMatrix(meshes.thighs, slot, hipX, thighCY, thighCZ, tPitch, 0, 0, 0.12 * sc, 0.13 * sc, Lt);

        const kneeY = pelvisY + Lt * Math.sin(tPitch);
        const kneeZ = hipZ - Lt * Math.cos(tPitch);
        const ankleY = kneeY + Ls * Math.sin(sPitch);
        const ankleZ = kneeZ - Ls * Math.cos(sPitch);
        const footZ = Math.max(0.035 * sc, ankleZ - 0.035 * sc);
        const footPitch = pilot || sit > 0.5 ? 0 : sPitch * 0.3;
        const shinCY = (kneeY + ankleY) / 2;
        const shinCZ = (kneeZ + ankleZ) / 2;
        setPartMatrix(meshes.shins, slot, hipX, shinCY, shinCZ, sPitch, 0, 0, 0.10 * sc, 0.11 * sc, Ls);
        setPartMatrix(meshes.feet, slot, hipX, ankleY + 0.045 * sc, footZ, footPitch, 0, 0, 0.11 * sc, 0.22 * sc, 0.07 * sc);
      }

      // Arms (Left & Right)
      const Lu = 0.28 * sc;
      const Lf = 0.28 * sc;
      const shoulderZ = pelvisZ + 0.48 * sc;
      const shoulderY = pelvisY - Math.sin(torsoLean) * 0.36 * sc;
      let rightHandLocalX = 0.22 * sc;
      let rightHandLocalY = shoulderY;
      let rightHandLocalZ = shoulderZ - Lu - Lf;

      for (let side = 0; side < 2; side++) {
        const slot = side === 0 ? lIdx : rIdx;
        const isLeft = side === 0;
        const shoulderX = (isLeft ? -0.22 : 0.22) * sc;
        let armPitch = (isLeft ? -swing : swing) * armAmp * gw * (1 - sit);
        let elbowBend = (a.isJogger ? 1.15 : 0.18 + Math.max(0, (isLeft ? -swing : swing) * 0.16)) * gw * (1 - sit);
        let armRoll = 0;

        if (sit > 0.01) {
          armPitch += 0.24 * sit;
          elbowBend += 0.72 * sit;
        }
        if (a.state === "dwelling" && a.archetype === "chat") {
          const gesture = Math.sin(clock * 2.2 + a.index + side * 1.9);
          armPitch = 0.22 + 0.26 * Math.max(0, gesture);
          elbowBend = 0.65 + 0.45 * Math.max(0, gesture);
        } else if (a.state === "dwelling" && a.archetype === "tram_waiter" && !isLeft) {
          // Occasional watch / phone check
          const check = 0.5 + 0.5 * Math.sin(clock * 0.9 + a.index);
          armPitch = 0.2 * check;
          elbowBend = 0.85 * check;
        } else if (a.state === "dwelling" && a.isGardener) {
          // Gentle garden-tending idle pose
          const tend = 0.5 + 0.5 * Math.sin(clock * 1.3 + a.index + side * 0.9);
          armPitch = 0.28 + 0.18 * tend;
          elbowBend = 0.45 + 0.25 * tend;
        } else if (a.hasDog && !isLeft) {
          // Right hand holds dog leash gently forward
          armPitch = 0.34;
          elbowBend = 0.42;
        } else if (a.archetype === "parent" && !isLeft && a.partnerIndex >= 0) {
          // Inner hand angled gently toward child
          armPitch = 0.12;
          armRoll = -0.22;
          elbowBend = 0.15;
        } else if (a.archetype === "child" && isLeft && a.partnerIndex >= 0) {
          // Child lifts inner hand toward parent
          armPitch = 0.38;
          armRoll = 0.36;
          elbowBend = 0.3;
        }

        const upperCY = shoulderY + 0.5 * Lu * Math.sin(armPitch);
        const upperCZ = shoulderZ - 0.5 * Lu * Math.cos(armPitch);
        setPartMatrix(meshes.upperArms, slot, shoulderX, upperCY, upperCZ, armPitch, armRoll, 0, 0.095 * sc, 0.095 * sc, Lu);

        const elbowY = shoulderY + Lu * Math.sin(armPitch);
        const elbowZ = shoulderZ - Lu * Math.cos(armPitch);
        const forePitch = armPitch + elbowBend;
        const foreCY = elbowY + 0.5 * Lf * Math.sin(forePitch);
        const foreCZ = elbowZ - 0.5 * Lf * Math.cos(forePitch);
        setPartMatrix(meshes.forearms, slot, shoulderX, foreCY, foreCZ, forePitch, armRoll, 0, 0.085 * sc, 0.085 * sc, Lf);

        if (!isLeft) {
          rightHandLocalX = shoulderX;
          rightHandLocalY = elbowY + Lf * Math.sin(forePitch);
          rightHandLocalZ = elbowZ - Lf * Math.cos(forePitch);
        }
      }

      // Companion Dog & Leash
      if (a.hasDog && meshes.dogBodies) {
        const d = a.dogIndex;
        // Record walker right-hand world position BEFORE rebuilding _mAgent for the dog
        _vHandWorld.set(rightHandLocalX, rightHandLocalY, rightHandLocalZ).applyMatrix4(_mAgent);

        buildAgentFrame(a.dogS, a.dogY, a.height, a.dogHeading);
        const trot = Math.sin(a.dogPhase) * gw;
        const dogBob = Math.abs(trot) * 0.025 * fade;

        setPartMatrix(meshes.dogBodies, d, 0, 0, 0.35 * fade + dogBob, 0, 0, 0, 0.22 * fade, 0.54 * fade, 0.21 * fade);
        const sniff = Math.sin(clock * 1.8 + d) * 0.12;
        setPartMatrix(meshes.dogHeads, d, 0, 0.32 * fade, 0.48 * fade + dogBob, -0.1 + sniff, 0, Math.sin(clock * 1.1 + d) * 0.16, 0.17 * fade, 0.24 * fade, 0.17 * fade);

        // 4 dog legs (diagonal trot gait: FL & BR together, FR & BL together)
        const legLen = 0.27 * fade;
        for (let leg = 0; leg < 4; leg++) {
          const lx = (leg === 0 || leg === 2 ? -0.075 : 0.075) * fade;
          const ly = (leg < 2 ? 0.18 : -0.18) * fade;
          const phaseSign = leg === 0 || leg === 3 ? 1 : -1;
          const legPitch = trot * 0.55 * phaseSign;
          const cz = legLen - 0.5 * legLen * Math.cos(legPitch);
          const cy = ly + 0.5 * legLen * Math.sin(legPitch);
          setPartMatrix(meshes.dogLegs, d * 4 + leg, lx, cy, cz, legPitch, 0, 0, 0.06 * fade, 0.06 * fade, legLen);
        }

        // Leash connecting walker right hand to dog collar in world space
        _vCollarWorld.set(0, 0.24 * fade, 0.43 * fade + dogBob).applyMatrix4(_mAgent);
        _vDir.subVectors(_vCollarWorld, _vHandWorld);
        const leashLen = _vDir.length();
        if (leashLen > 0.01) {
          _vMid.addVectors(_vHandWorld, _vCollarWorld).multiplyScalar(0.5);
          _vDir.divideScalar(leashLen);
          _qRot.setFromUnitVectors(_vZAxis, _vDir);
          _vScale.set(0.018 * fade, 0.018 * fade, leashLen);
          _mPart.compose(_vMid, _qRot, _vScale);
          meshes.dogLeashes.setMatrixAt(d, _mPart);
        } else {
          setHiddenMatrix(meshes.dogLeashes, d, _vHandWorld.x, _vHandWorld.y, _vHandWorld.z);
        }
      }
    }

    for (let i = 0; i < activeMeshList.length; i++) {
      activeMeshList[i].instanceMatrix.needsUpdate = true;
    }
  }

  // Write initial frame pose immediately
  writeAllMatrices();

  // =========================================================================
  // Public API
  // =========================================================================
  function update(dt, hour, playerPos) {
    // Full freeze on invalid or non-positive dt: mutate NOTHING.
    if (typeof dt !== "number" || !Number.isFinite(dt) || dt <= 0) return;

    const normHour = normalizeHour(hour);
    extractPlayerPos(playerPos, _playerExtract);
    const hasPlayer = _playerExtract.valid;
    const pS = _playerExtract.s;
    const pY = _playerExtract.y;

    let remaining = Math.min(dt, MAX_TOTAL_DT);
    while (remaining > 0) {
      const stepDt = remaining > MAX_SUBSTEP_DT ? MAX_SUBSTEP_DT : remaining;
      remaining -= stepDt;

      for (let i = 0; i < totalAgents; i++) {
        const agent = agents[i];
        if (!agent.isLeader) continue;
        advanceLeader(agent, stepDt, normHour, hasPlayer, pS, pY);
        if (agent.partnerIndex >= 0) {
          syncFollower(agents[agent.partnerIndex], agent, stepDt);
        }
      }
    }

    writeAllMatrices();
  }

  function getActiveCount() {
    let count = 0;
    for (let i = 0; i < totalAgents; i++) {
      if (agents[i].active) count++;
    }
    return count;
  }

  return {
    group,
    agents,
    update,
    getActiveCount,
  };
}
