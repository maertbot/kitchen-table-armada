import { CELL_TYPES, MAP_HEIGHT, MAP_WIDTH, TEAMS } from './constants.js';
import { clamp } from './math.js';
import { createRng, randomBetween } from './random.js';

const NEIGHBORS_8 = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

const NEIGHBORS_4 = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export function createTerrainMap(width = MAP_WIDTH, height = MAP_HEIGHT) {
  return {
    width,
    height,
    cells: new Uint8Array(width * height),
    spawns: {
      [TEAMS.BLUE]: null,
      [TEAMS.GOLD]: null,
    },
    source: 'drawn',
    scenarioName: 'The Action off Candlewake Shoals',
  };
}

export function cloneTerrainMap(map) {
  return {
    ...map,
    cells: new Uint8Array(map.cells),
    spawns: {
      [TEAMS.BLUE]: map.spawns[TEAMS.BLUE]
        ? { ...map.spawns[TEAMS.BLUE] }
        : null,
      [TEAMS.GOLD]: map.spawns[TEAMS.GOLD]
        ? { ...map.spawns[TEAMS.GOLD] }
        : null,
    },
  };
}

export function mapIndex(map, x, y) {
  return y * map.width + x;
}

export function isInBounds(map, x, y) {
  return x >= 0 && y >= 0 && x < map.width && y < map.height;
}

export function getCell(map, x, y) {
  if (!isInBounds(map, x, y)) return CELL_TYPES.LAND;
  return map.cells[mapIndex(map, x, y)];
}

export function setCell(map, x, y, value) {
  if (!isInBounds(map, x, y)) return;
  map.cells[mapIndex(map, x, y)] = value;
}

export function paintCircle(map, centerX, centerY, radius, value) {
  const minX = Math.max(0, Math.floor(centerX - radius));
  const maxX = Math.min(map.width - 1, Math.ceil(centerX + radius));
  const minY = Math.max(0, Math.floor(centerY - radius));
  const maxY = Math.min(map.height - 1, Math.ceil(centerY + radius));

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const distance = Math.hypot(x - centerX, y - centerY);
      if (distance <= radius) {
        setCell(map, x, y, value);
      }
    }
  }
}

export function paintStroke(map, start, end, radius, value) {
  const steps = Math.max(
    1,
    Math.ceil(Math.hypot(end.x - start.x, end.y - start.y) / Math.max(1, radius * 0.35)),
  );
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    paintCircle(
      map,
      start.x + (end.x - start.x) * t,
      start.y + (end.y - start.y) * t,
      radius,
      value,
    );
  }
}

export function stampIsland(map, centerX, centerY, radius, seed = 1) {
  const rng = createRng(seed);
  const squish = randomBetween(rng, 0.78, 1.25);
  const wobble = randomBetween(rng, 0.12, 0.28);
  const maxX = Math.min(map.width - 1, Math.ceil(centerX + radius * 1.4));
  const minX = Math.max(0, Math.floor(centerX - radius * 1.4));
  const maxY = Math.min(map.height - 1, Math.ceil(centerY + radius * 1.4));
  const minY = Math.max(0, Math.floor(centerY - radius * 1.4));

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const dx = (x - centerX) / radius;
      const dy = ((y - centerY) / radius) * squish;
      const angle = Math.atan2(dy, dx);
      const distance = Math.hypot(dx, dy);
      const contour = 1 + Math.sin(angle * 3 + seed) * wobble + Math.cos(angle * 5 - seed) * wobble * 0.7;
      if (distance < contour) {
        setCell(map, x, y, CELL_TYPES.LAND);
      }
    }
  }
}

function buildGrayMap(imageData) {
  const { data, width, height } = imageData;
  const gray = new Uint8Array(width * height);
  for (let index = 0; index < width * height; index += 1) {
    const offset = index * 4;
    gray[index] = Math.round(
      data[offset] * 0.299 + data[offset + 1] * 0.587 + data[offset + 2] * 0.114,
    );
  }
  return gray;
}

function buildEdgeMap(gray, width, height) {
  const edges = new Uint8Array(width * height);
  const sample = (x, y) => gray[y * width + x];

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const gx =
        -sample(x - 1, y - 1) -
        2 * sample(x - 1, y) -
        sample(x - 1, y + 1) +
        sample(x + 1, y - 1) +
        2 * sample(x + 1, y) +
        sample(x + 1, y + 1);

      const gy =
        -sample(x - 1, y - 1) -
        2 * sample(x, y - 1) -
        sample(x + 1, y - 1) +
        sample(x - 1, y + 1) +
        2 * sample(x, y + 1) +
        sample(x + 1, y + 1);

      edges[y * width + x] = clamp(Math.round(Math.hypot(gx, gy) / 4), 0, 255);
    }
  }

  return edges;
}

function dilateMask(mask, width, height, iterations = 1) {
  let current = new Uint8Array(mask);
  for (let pass = 0; pass < iterations; pass += 1) {
    const next = new Uint8Array(current);
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const index = y * width + x;
        if (current[index]) continue;
        for (const [offsetX, offsetY] of NEIGHBORS_8) {
          if (current[(y + offsetY) * width + (x + offsetX)]) {
            next[index] = 1;
            break;
          }
        }
      }
    }
    current = next;
  }
  return current;
}

function floodFillBorderWalkable(walkable, width, height) {
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const enqueue = (x, y) => {
    const index = y * width + x;
    if (!walkable[index] || visited[index]) return;
    visited[index] = 1;
    queue[tail] = index;
    tail += 1;
  };

  for (let x = 0; x < width; x += 1) {
    enqueue(x, 0);
    enqueue(x, height - 1);
  }

  for (let y = 0; y < height; y += 1) {
    enqueue(0, y);
    enqueue(width - 1, y);
  }

  while (head < tail) {
    const index = queue[head];
    head += 1;
    const x = index % width;
    const y = Math.floor(index / width);

    for (const [offsetX, offsetY] of NEIGHBORS_4) {
      const nextX = x + offsetX;
      const nextY = y + offsetY;
      if (nextX < 0 || nextY < 0 || nextX >= width || nextY >= height) continue;
      enqueue(nextX, nextY);
    }
  }

  return visited;
}

function findComponents(mask, width, height) {
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  const components = [];

  for (let startIndex = 0; startIndex < mask.length; startIndex += 1) {
    if (!mask[startIndex] || visited[startIndex]) continue;

    let head = 0;
    let tail = 0;
    queue[tail] = startIndex;
    tail += 1;
    visited[startIndex] = 1;

    const cells = [];
    let touchesBorder = false;
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;

    while (head < tail) {
      const index = queue[head];
      head += 1;
      const x = index % width;
      const y = Math.floor(index / width);
      cells.push(index);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        touchesBorder = true;
      }

      for (const [offsetX, offsetY] of NEIGHBORS_4) {
        const nextX = x + offsetX;
        const nextY = y + offsetY;
        if (nextX < 0 || nextY < 0 || nextX >= width || nextY >= height) continue;
        const nextIndex = nextY * width + nextX;
        if (!mask[nextIndex] || visited[nextIndex]) continue;
        visited[nextIndex] = 1;
        queue[tail] = nextIndex;
        tail += 1;
      }
    }

    components.push({
      cells,
      area: cells.length,
      touchesBorder,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    });
  }

  return components;
}

function majoritySmooth(cells, width, height, iterations = 1) {
  let current = new Uint8Array(cells);
  for (let pass = 0; pass < iterations; pass += 1) {
    const next = new Uint8Array(current);
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const index = y * width + x;
        let landCount = 0;
        let hazardCount = 0;
        for (const [offsetX, offsetY] of NEIGHBORS_8) {
          const neighbor = current[(y + offsetY) * width + (x + offsetX)];
          if (neighbor === CELL_TYPES.LAND) landCount += 1;
          if (neighbor === CELL_TYPES.HAZARD) hazardCount += 1;
        }

        if (current[index] === CELL_TYPES.WATER && landCount >= 5) {
          next[index] = CELL_TYPES.LAND;
        } else if (current[index] === CELL_TYPES.LAND && landCount <= 1) {
          next[index] = CELL_TYPES.WATER;
        } else if (current[index] === CELL_TYPES.HAZARD && hazardCount <= 1) {
          next[index] = CELL_TYPES.WATER;
        }
      }
    }
    current = next;
  }
  return current;
}

export function parseImageDataToTerrainMap(
  imageData,
  { darkThreshold = 165, edgeThreshold = 62, dilation = 2 } = {},
) {
  const gray = buildGrayMap(imageData);
  const edges = buildEdgeMap(gray, imageData.width, imageData.height);
  const barriers = new Uint8Array(imageData.width * imageData.height);

  for (let index = 0; index < barriers.length; index += 1) {
    if (gray[index] < darkThreshold || edges[index] > edgeThreshold) {
      barriers[index] = 1;
    }
  }

  const sealedBarriers = dilateMask(barriers, imageData.width, imageData.height, dilation);
  const walkable = new Uint8Array(sealedBarriers.length);
  for (let index = 0; index < sealedBarriers.length; index += 1) {
    walkable[index] = sealedBarriers[index] ? 0 : 1;
  }

  const borderWater = floodFillBorderWalkable(walkable, imageData.width, imageData.height);
  const landMask = new Uint8Array(sealedBarriers.length);
  for (let index = 0; index < landMask.length; index += 1) {
    landMask[index] = borderWater[index] ? 0 : 1;
  }

  const landComponents = findComponents(landMask, imageData.width, imageData.height);
  const hazardAreaMax = Math.max(12, Math.round(imageData.width * imageData.height * 0.001));
  const terrainMap = createTerrainMap(imageData.width, imageData.height);
  terrainMap.source = 'parsed-photo';

  for (const component of landComponents) {
    const isHazard =
      !component.touchesBorder &&
      component.area <= hazardAreaMax &&
      Math.max(component.width, component.height) <= 10;

    for (const index of component.cells) {
      terrainMap.cells[index] = isHazard ? CELL_TYPES.HAZARD : CELL_TYPES.LAND;
    }
  }

  terrainMap.cells = majoritySmooth(terrainMap.cells, terrainMap.width, terrainMap.height, 1);
  return ensureSpawnPoints(terrainMap);
}

function waterClearanceScore(map, x, y) {
  if (getCell(map, x, y) !== CELL_TYPES.WATER) return -Infinity;
  let score = 0;
  for (let offsetY = -8; offsetY <= 8; offsetY += 1) {
    for (let offsetX = -8; offsetX <= 8; offsetX += 1) {
      const sampleX = x + offsetX;
      const sampleY = y + offsetY;
      if (!isInBounds(map, sampleX, sampleY)) continue;
      const cell = getCell(map, sampleX, sampleY);
      if (cell === CELL_TYPES.WATER) score += 1;
      if (cell === CELL_TYPES.HAZARD) score -= 2;
      if (cell === CELL_TYPES.LAND) score -= 1.5;
    }
  }
  return score;
}

function componentIdsForWater(map) {
  const ids = new Int32Array(map.width * map.height).fill(-1);
  const queue = new Int32Array(map.width * map.height);
  let component = 0;

  for (let index = 0; index < ids.length; index += 1) {
    if (map.cells[index] !== CELL_TYPES.WATER || ids[index] !== -1) continue;
    let head = 0;
    let tail = 0;
    ids[index] = component;
    queue[tail] = index;
    tail += 1;

    while (head < tail) {
      const current = queue[head];
      head += 1;
      const x = current % map.width;
      const y = Math.floor(current / map.width);
      for (const [offsetX, offsetY] of NEIGHBORS_4) {
        const nextX = x + offsetX;
        const nextY = y + offsetY;
        if (!isInBounds(map, nextX, nextY)) continue;
        const nextIndex = mapIndex(map, nextX, nextY);
        if (map.cells[nextIndex] !== CELL_TYPES.WATER || ids[nextIndex] !== -1) continue;
        ids[nextIndex] = component;
        queue[tail] = nextIndex;
        tail += 1;
      }
    }

    component += 1;
  }

  return ids;
}

function findBestSpawn(map, side, requiredComponent = null) {
  const minX = side === 'left' ? 10 : Math.floor(map.width * 0.62);
  const maxX = side === 'left' ? Math.floor(map.width * 0.38) : map.width - 10;
  const componentIds = componentIdsForWater(map);
  let best = null;
  let bestScore = -Infinity;

  for (let y = 10; y < map.height - 10; y += 2) {
    for (let x = minX; x < maxX; x += 2) {
      const index = mapIndex(map, x, y);
      if (componentIds[index] === -1) continue;
      if (requiredComponent !== null && componentIds[index] !== requiredComponent) continue;
      const centerBias = map.height / 2 - Math.abs(y - map.height / 2);
      const sideBias = side === 'left' ? map.width - x : x;
      const score = waterClearanceScore(map, x, y) + centerBias * 0.35 + sideBias * 0.12;
      if (score > bestScore) {
        best = { x, y, component: componentIds[index] };
        bestScore = score;
      }
    }
  }

  return best;
}

function buildWindLanes(map) {
  const lanes = [];
  const anchors = [0.2, 0.5, 0.8];
  for (const anchor of anchors) {
    const points = [];
    let x = 0;
    let y = map.height * anchor;
    while (x <= map.width) {
      const drift = Math.sin((x / map.width) * Math.PI * 2 + anchor * 4) * 4;
      const nextY = clamp(y + drift, 10, map.height - 10);
      points.push({ x, y: nextY });
      x += 18;
      y = nextY;
    }
    lanes.push(points);
  }
  return lanes;
}

export function ensureSpawnPoints(inputMap) {
  const map = cloneTerrainMap(inputMap);
  const blueSpawn = map.spawns[TEAMS.BLUE];
  const goldSpawn = map.spawns[TEAMS.GOLD];
  const waterComponents = componentIdsForWater(map);

  const blueIsValid =
    blueSpawn &&
    isInBounds(map, blueSpawn.x, blueSpawn.y) &&
    waterComponents[mapIndex(map, blueSpawn.x, blueSpawn.y)] !== -1;

  const blue = blueIsValid
    ? {
        ...blueSpawn,
        component: waterComponents[mapIndex(map, blueSpawn.x, blueSpawn.y)],
      }
    : findBestSpawn(map, 'left');

  const goldIsValid =
    goldSpawn &&
    isInBounds(map, goldSpawn.x, goldSpawn.y) &&
    waterComponents[mapIndex(map, goldSpawn.x, goldSpawn.y)] === blue?.component;

  const gold = goldIsValid
    ? {
        ...goldSpawn,
        component: waterComponents[mapIndex(map, goldSpawn.x, goldSpawn.y)],
      }
    : findBestSpawn(map, 'right', blue?.component ?? null);

  map.spawns[TEAMS.BLUE] = blue ? { x: blue.x, y: blue.y } : null;
  map.spawns[TEAMS.GOLD] = gold ? { x: gold.x, y: gold.y } : null;
  map.windLanes = buildWindLanes(map);
  return map;
}

export function findNearestWaterCell(map, targetX, targetY, maxRadius = 18) {
  if (getCell(map, targetX, targetY) === CELL_TYPES.WATER) {
    return { x: targetX, y: targetY };
  }

  for (let radius = 1; radius <= maxRadius; radius += 1) {
    for (let offsetY = -radius; offsetY <= radius; offsetY += 1) {
      for (let offsetX = -radius; offsetX <= radius; offsetX += 1) {
        const x = targetX + offsetX;
        const y = targetY + offsetY;
        if (!isInBounds(map, x, y)) continue;
        if (getCell(map, x, y) === CELL_TYPES.WATER) {
          return { x, y };
        }
      }
    }
  }

  return null;
}

export function validateBattleMap(map) {
  const totalCells = map.width * map.height;
  let water = 0;
  let land = 0;
  let hazards = 0;
  for (let index = 0; index < map.cells.length; index += 1) {
    if (map.cells[index] === CELL_TYPES.WATER) water += 1;
    if (map.cells[index] === CELL_TYPES.LAND) land += 1;
    if (map.cells[index] === CELL_TYPES.HAZARD) hazards += 1;
  }

  const waterRatio = water / totalCells;
  if (waterRatio < 0.28) {
    return { valid: false, reason: 'too little sea room', stats: { water, land, hazards } };
  }

  const blue = map.spawns[TEAMS.BLUE];
  const gold = map.spawns[TEAMS.GOLD];
  if (!blue || !gold) {
    return { valid: false, reason: 'missing spawn points', stats: { water, land, hazards } };
  }

  const componentIds = componentIdsForWater(map);
  const blueComponent = componentIds[mapIndex(map, blue.x, blue.y)];
  const goldComponent = componentIds[mapIndex(map, gold.x, gold.y)];
  if (blueComponent === -1 || goldComponent === -1 || blueComponent !== goldComponent) {
    return {
      valid: false,
      reason: 'fleets are not connected by navigable water',
      stats: { water, land, hazards },
    };
  }

  return {
    valid: true,
    stats: {
      water,
      land,
      hazards,
      waterRatio,
      blueSpawn: blue,
      goldSpawn: gold,
    },
  };
}

export function generateSampleMap(seed = 7) {
  const rng = createRng(seed);
  const map = createTerrainMap();
  const leftPhase = randomBetween(rng, 0, Math.PI * 2);
  const rightPhase = randomBetween(rng, 0, Math.PI * 2);

  for (let y = 0; y < map.height; y += 1) {
    const leftReach =
      28 +
      Math.sin(y * 0.075 + leftPhase) * 11 +
      Math.sin(y * 0.18 + leftPhase * 0.7) * 4;
    const rightReach =
      28 +
      Math.sin(y * 0.06 + rightPhase) * 10 +
      Math.cos(y * 0.16 + rightPhase * 0.8) * 5;

    for (let x = 0; x < leftReach; x += 1) {
      setCell(map, x, y, CELL_TYPES.LAND);
    }

    for (let x = map.width - 1; x >= map.width - rightReach; x -= 1) {
      setCell(map, x, y, CELL_TYPES.LAND);
    }
  }

  const islandCount = 4 + Math.floor(rng() * 3);
  for (let index = 0; index < islandCount; index += 1) {
    stampIsland(
      map,
      randomBetween(rng, 56, map.width - 56),
      randomBetween(rng, 26, map.height - 26),
      randomBetween(rng, 6, 14),
      seed * 17 + index,
    );
  }

  const hazardCount = 12;
  for (let index = 0; index < hazardCount; index += 1) {
    paintCircle(
      map,
      randomBetween(rng, 36, map.width - 36),
      randomBetween(rng, 20, map.height - 20),
      randomBetween(rng, 1.5, 3.4),
      CELL_TYPES.HAZARD,
    );
  }

  const titles = [
    'The Action off Candlewake Shoals',
    'A Brush at Lantern Reach',
    'The Affair of Emberwater Bay',
    'Morning Smoke in Sable Roads',
    'The Encounter off Saint Elmo Drift',
  ];
  map.scenarioName = titles[Math.floor(rng() * titles.length)];
  return ensureSpawnPoints(map);
}

export function terrainSignature(map) {
  let hash = 0;
  for (let index = 0; index < map.cells.length; index += 97) {
    hash = (hash * 31 + map.cells[index] + index) >>> 0;
  }
  const blue = map.spawns[TEAMS.BLUE] ?? { x: 0, y: 0 };
  const gold = map.spawns[TEAMS.GOLD] ?? { x: 0, y: 0 };
  return `${hash}-${blue.x}-${blue.y}-${gold.x}-${gold.y}`;
}
