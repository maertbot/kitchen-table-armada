import { DOCTRINES, TEAM_ORDER, TEAMS } from './constants.js';
import { createCaptain } from './chatter.js';
import { angleDelta, clamp, distance, lerpAngle, normalizeAngle, normalizeVector, vectorFromAngle } from './math.js';
import { CELL_TYPES, TEAM_STYLES } from './constants.js';
import { createRng, randomBetween } from './random.js';
import { getCell, mapIndex } from './map.js';

function nextRandom(state) {
  state.rngState = (1664525 * state.rngState + 1013904223) >>> 0;
  return state.rngState / 4294967296;
}

function getDoctrine(teamConfig) {
  return DOCTRINES[teamConfig.doctrine] ?? DOCTRINES.aggressive;
}

function createFormationOffsets(count, team) {
  return Array.from({ length: count }, (_, index) => {
    const column = Math.floor(index / 2);
    const rowBias = index % 2 === 0 ? -1 : 1;
    return {
      x: column * (team === TEAMS.BLUE ? -7 : 7),
      y: rowBias * (9 + column * 2.6),
    };
  });
}

function createShip(team, shipIndex, anchor, doctrine, rng) {
  const offset = createFormationOffsets(shipIndex + 1, team)[shipIndex];
  const captain = createCaptain(rng, team, shipIndex);
  return {
    id: `${team}-${shipIndex + 1}`,
    team,
    label: captain.shipName,
    captain,
    x: anchor.x + offset.x,
    y: anchor.y + offset.y,
    heading: team === TEAMS.BLUE ? 0 : Math.PI,
    speed: 0,
    hull: 100,
    morale: 100,
    reload: shipIndex * 3,
    smoke: 0,
    flash: 0,
    heel: 0,
    sunk: false,
    doctrine,
    sideBias: shipIndex % 2 === 0 ? -1 : 1,
    trail: [{ x: anchor.x + offset.x, y: anchor.y + offset.y }],
    totalDamageDealt: 0,
    totalBroadsides: 0,
    color: TEAM_STYLES[team],
  };
}

function countAliveShips(ships, team) {
  return ships.filter((ship) => ship.team === team && !ship.sunk).length;
}

function isObstacle(map, x, y) {
  const cell = getCell(map, Math.round(x), Math.round(y));
  return cell === CELL_TYPES.LAND || cell === CELL_TYPES.HAZARD;
}

function calculateAvoidance(map, ship) {
  let forceX = 0;
  let forceY = 0;
  for (let offsetY = -10; offsetY <= 10; offsetY += 4) {
    for (let offsetX = -10; offsetX <= 10; offsetX += 4) {
      if (!offsetX && !offsetY) continue;
      const sampleX = Math.round(ship.x + offsetX);
      const sampleY = Math.round(ship.y + offsetY);
      const cell = getCell(map, sampleX, sampleY);
      if (cell === CELL_TYPES.LAND || cell === CELL_TYPES.HAZARD) {
        const distanceSquared = offsetX * offsetX + offsetY * offsetY;
        forceX -= offsetX / distanceSquared;
        forceY -= offsetY / distanceSquared;
      }
    }
  }
  return normalizeVector(forceX, forceY);
}

function sailingEfficiency(heading, windDirection) {
  const relative = Math.abs(angleDelta(heading, windDirection));
  if (relative < 0.35) return 0.22;
  if (relative < 0.7) return 0.44;
  if (relative > 2.75) return 0.34;
  return 0.72 + Math.sin(relative) * 0.18;
}

function findNearestEnemy(ship, ships) {
  let best = null;
  let bestDistance = Infinity;
  for (const candidate of ships) {
    if (candidate.team === ship.team || candidate.sunk) continue;
    const candidateDistance = distance(ship, candidate);
    if (candidateDistance < bestDistance) {
      bestDistance = candidateDistance;
      best = candidate;
    }
  }
  return best;
}

function findFleetCenter(ships, team) {
  const alive = ships.filter((ship) => ship.team === team && !ship.sunk);
  if (!alive.length) return { x: 0, y: 0 };
  const totals = alive.reduce(
    (accumulator, ship) => ({
      x: accumulator.x + ship.x,
      y: accumulator.y + ship.y,
    }),
    { x: 0, y: 0 },
  );
  return { x: totals.x / alive.length, y: totals.y / alive.length };
}

function broadsideWindow(ship, target) {
  const targetBearing = Math.atan2(target.y - ship.y, target.x - ship.x);
  const delta = Math.abs(angleDelta(ship.heading, targetBearing));
  return delta > 0.8 && delta < 2.35;
}

function recordSnapshot(state) {
  state.history.push({
    turn: state.turn,
    windDirection: state.wind.direction,
    ships: state.ships.map((ship) => ({
      id: ship.id,
      team: ship.team,
      x: ship.x,
      y: ship.y,
      heading: ship.heading,
      hull: ship.hull,
      morale: ship.morale,
      smoke: ship.smoke,
      sunk: ship.sunk,
    })),
    events: state.events.map((event) => ({ ...event })),
  });
}

export function createBattleState(map, fleets, { seed = 7 } = {}) {
  const rng = createRng(seed);
  const blueAnchor = map.spawns[TEAMS.BLUE];
  const goldAnchor = map.spawns[TEAMS.GOLD];

  const state = {
    map,
    turn: 0,
    rngState: seed >>> 0,
    wind: {
      direction: randomBetween(rng, -Math.PI, Math.PI),
      targetDirection: randomBetween(rng, -Math.PI, Math.PI),
      speed: randomBetween(rng, 0.85, 1.2),
      nextShiftTurn: 18,
    },
    ships: [],
    history: [],
    events: [],
    ended: false,
    winner: null,
    summary: null,
    fleets,
  };

  TEAM_ORDER.forEach((team) => {
    const anchor = team === TEAMS.BLUE ? blueAnchor : goldAnchor;
    const config = fleets[team];
    const doctrine = getDoctrine(config);
    for (let index = 0; index < config.count; index += 1) {
      state.ships.push(createShip(team, index, anchor, doctrine, rng));
    }
  });

  state.events = TEAM_ORDER.map((team) => ({
    type: 'opening',
    team,
    shipId: state.ships.find((ship) => ship.team === team)?.id ?? null,
    turn: 0,
  }));
  recordSnapshot(state);
  return state;
}

function fireBroadside(state, ship, target) {
  const doctrine = ship.doctrine;
  const range = distance(ship, target);
  const accuracy = clamp(1 - range / (doctrine.preferredRange * 1.8), 0.18, 0.96);
  const moraleFactor = clamp(ship.morale / 100, 0.5, 1.3);
  const roll = nextRandom(state);
  const damage = Math.round((10 + roll * 14) * accuracy * moraleFactor * doctrine.broadsideBias);

  target.hull = Math.max(0, target.hull - damage);
  target.morale = Math.max(0, target.morale - Math.round(damage * 0.55));
  ship.totalDamageDealt += damage;
  ship.totalBroadsides += 1;
  ship.reload = 12 + Math.round(nextRandom(state) * 4);
  ship.smoke = 1;
  ship.flash = 1;

  state.events.push({
    type: 'broadside',
    shipId: ship.id,
    targetId: target.id,
    damage,
    turn: state.turn,
  });

  if (target.hull <= 0 && !target.sunk) {
    target.sunk = true;
    target.speed = 0;
    state.events.push({
      type: 'ship-sunk',
      shipId: ship.id,
      targetId: target.id,
      team: target.team,
      turn: state.turn,
    });
  }
}

function stepShip(state, ship) {
  if (ship.sunk) return;
  ship.reload = Math.max(0, ship.reload - 1);
  ship.smoke = Math.max(0, ship.smoke * 0.86 - 0.01);
  ship.flash = Math.max(0, ship.flash * 0.4 - 0.08);

  const target = findNearestEnemy(ship, state.ships);
  if (!target) return;

  const enemyCenter = findFleetCenter(state.ships, target.team);
  const allyCenter = findFleetCenter(state.ships, ship.team);
  const toEnemy = normalizeVector(target.x - ship.x, target.y - ship.y);
  const cross = { x: -toEnemy.y * ship.sideBias, y: toEnemy.x * ship.sideBias };
  const doctrine = ship.doctrine;
  const preferredRange = doctrine.preferredRange;
  const range = distance(ship, target);
  const rangeError = clamp((range - preferredRange) / preferredRange, -1.5, 1.5);
  const retreat = range < preferredRange * 0.72 ? doctrine.retreatWeight : 0;
  const avoidance = calculateAvoidance(state.map, ship);
  const formation = normalizeVector(allyCenter.x - ship.x, allyCenter.y - ship.y);
  const enemyPressure = normalizeVector(enemyCenter.x - ship.x, enemyCenter.y - ship.y);

  const desired =
    normalizeVector(
      toEnemy.x * (1.05 + rangeError) +
        cross.x * doctrine.flankWeight +
        avoidance.x * 2.3 +
        formation.x * 0.18 -
        enemyPressure.x * retreat,
      toEnemy.y * (1.05 + rangeError) +
        cross.y * doctrine.flankWeight +
        avoidance.y * 2.3 +
        formation.y * 0.18 -
        enemyPressure.y * retreat,
    );

  const desiredHeading = Math.atan2(desired.y, desired.x);
  const turnRate = 0.045 + (ship.morale / 100) * 0.03;
  ship.heading = lerpAngle(ship.heading, desiredHeading, turnRate);

  const efficiency = sailingEfficiency(ship.heading, state.wind.direction);
  const targetSpeed = (1.05 + ship.morale / 220) * doctrine.speedBias * efficiency;
  ship.speed += (targetSpeed - ship.speed) * 0.12;
  ship.heel = clamp(angleDelta(state.wind.direction, ship.heading) * 0.25, -0.35, 0.35);

  const facing = vectorFromAngle(ship.heading);
  const nextX = ship.x + facing.x * ship.speed;
  const nextY = ship.y + facing.y * ship.speed;

  if (isObstacle(state.map, nextX, nextY)) {
    ship.heading = normalizeAngle(ship.heading + Math.PI / 2.3);
    ship.speed *= 0.5;
    if (getCell(state.map, Math.round(nextX), Math.round(nextY)) === CELL_TYPES.HAZARD) {
      ship.hull = Math.max(0, ship.hull - 4);
      ship.morale = Math.max(0, ship.morale - 5);
    }
  } else {
    ship.x = clamp(nextX, 5, state.map.width - 5);
    ship.y = clamp(nextY, 5, state.map.height - 5);
  }

  if (ship.trail.length === 0 || distance(ship, ship.trail[ship.trail.length - 1]) > 2.4) {
    ship.trail.push({ x: ship.x, y: ship.y });
    if (ship.trail.length > 90) ship.trail.shift();
  }

  if (ship.reload === 0 && range < doctrine.preferredRange * 1.65 && broadsideWindow(ship, target)) {
    fireBroadside(state, ship, target);
  }
}

function updateWind(state) {
  if (state.turn >= state.wind.nextShiftTurn) {
    state.wind.targetDirection += (nextRandom(state) - 0.5) * 1.4;
    state.wind.nextShiftTurn += 18 + Math.round(nextRandom(state) * 6);
    state.events.push({
      type: 'wind-shift',
      turn: state.turn,
      shipId: state.ships.find((ship) => !ship.sunk)?.id ?? null,
    });
  }
  state.wind.direction = lerpAngle(state.wind.direction, state.wind.targetDirection, 0.045);
}

function updateMorale(state) {
  for (const ship of state.ships) {
    if (ship.sunk) continue;
    ship.morale = clamp(ship.morale + 0.04, 24, 115);
    const alliesLost = state.ships.filter(
      (candidate) => candidate.team === ship.team && candidate.sunk,
    ).length;
    if (alliesLost) {
      ship.morale = clamp(ship.morale - alliesLost * 0.08, 18, 115);
    }
  }
}

export function stepBattleState(state) {
  if (state.ended) {
    state.turn += 1;
    return state;
  }

  state.turn += 1;
  state.events = [];
  updateWind(state);

  for (const ship of state.ships) {
    stepShip(state, ship);
  }

  updateMorale(state);

  const blueAlive = countAliveShips(state.ships, TEAMS.BLUE);
  const goldAlive = countAliveShips(state.ships, TEAMS.GOLD);

  if (blueAlive === 0 || goldAlive === 0 || state.turn >= 180) {
    state.ended = true;
    state.winner = blueAlive === goldAlive ? 'draw' : blueAlive > goldAlive ? TEAMS.BLUE : TEAMS.GOLD;
    state.summary = summarizeBattle(state);
  }

  recordSnapshot(state);
  return state;
}

export function summarizeBattle(state) {
  const broadsides = state.history.flatMap((snapshot) => snapshot.events).filter((event) => event.type === 'broadside');
  const sinkings = state.history.flatMap((snapshot) => snapshot.events).filter((event) => event.type === 'ship-sunk');
  const decisiveMoments = [];

  if (sinkings[0]) {
    decisiveMoments.push(`Turn ${sinkings[0].turn}: ${sinkings[0].targetId} struck and foundered.`);
  }
  const heaviestBroadside = broadsides.sort((left, right) => right.damage - left.damage)[0];
  if (heaviestBroadside) {
    decisiveMoments.push(
      `Turn ${heaviestBroadside.turn}: ${heaviestBroadside.shipId} dealt ${heaviestBroadside.damage} damage in one broadside.`,
    );
  }
  const windShift = state.history
    .flatMap((snapshot) => snapshot.events)
    .find((event) => event.type === 'wind-shift');
  if (windShift) {
    decisiveMoments.push(`Turn ${windShift.turn}: the wind shifted and unsettled both lines.`);
  }

  return {
    winner: state.winner,
    totalTurns: state.turn,
    broadsidesFired: broadsides.length,
    shipsLost: {
      [TEAMS.BLUE]: state.ships.filter((ship) => ship.team === TEAMS.BLUE && ship.sunk).length,
      [TEAMS.GOLD]: state.ships.filter((ship) => ship.team === TEAMS.GOLD && ship.sunk).length,
    },
    decisiveMoments,
    tracks: state.ships.map((ship) => ({
      id: ship.id,
      label: ship.label,
      team: ship.team,
      points: ship.trail.slice(),
      captain: ship.captain,
      sunk: ship.sunk,
    })),
  };
}
