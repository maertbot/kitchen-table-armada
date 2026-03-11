import { CELL_TYPES, DOCTRINES, TEAM_ORDER, TEAMS, TEAM_STYLES } from './constants.js';
import { clamp, distance, smoothStep, vectorFromAngle } from './math.js';
import { createRng, hashString } from './random.js';
import { getCell, terrainSignature } from './map.js';

const backdropCache = new Map();

function createCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function seededBackdropRng(map, width, height, mode) {
  return createRng(hashString(`${terrainSignature(map)}-${width}-${height}-${mode}`));
}

function toScreen(map, width, height, point) {
  return {
    x: (point.x / map.width) * width,
    y: (point.y / map.height) * height,
  };
}

function roundedRectPath(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function drawTexturedSea(ctx, width, height, rng, mode) {
  const skyHeight = mode === 'print' ? height * 0.2 : height * 0.28;
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, '#f6d7a4');
  gradient.addColorStop(0.18, '#b6cad8');
  gradient.addColorStop(0.38, '#1c4460');
  gradient.addColorStop(1, '#081722');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let index = 0; index < 160; index += 1) {
    const x = rng() * width;
    const y = skyHeight + rng() * (height - skyHeight);
    const radius = 18 + rng() * 110;
    const alpha = mode === 'editor' ? 0.03 : 0.05;
    const wash = ctx.createRadialGradient(x, y, 0, x, y, radius);
    wash.addColorStop(0, `rgba(255, 214, 148, ${alpha})`);
    wash.addColorStop(1, 'rgba(255, 214, 148, 0)');
    ctx.fillStyle = wash;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(239, 242, 247, 0.09)';
  ctx.lineCap = 'round';
  for (let index = 0; index < 110; index += 1) {
    const y = skyHeight + rng() * (height - skyHeight);
    const startX = rng() * width;
    const endX = startX + 80 + rng() * 180;
    const sway = (rng() - 0.5) * 24;
    ctx.lineWidth = 1 + rng() * 5;
    ctx.beginPath();
    ctx.moveTo(startX, y);
    ctx.quadraticCurveTo((startX + endX) / 2, y + sway, endX, y + sway * 0.35);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTerrain(ctx, map, width, height, mode) {
  const terrainCanvas = createCanvas(map.width, map.height);
  const terrainContext = terrainCanvas.getContext('2d');
  const imageData = terrainContext.createImageData(map.width, map.height);

  for (let index = 0; index < map.cells.length; index += 1) {
    const offset = index * 4;
    const cell = map.cells[index];
    if (cell === CELL_TYPES.LAND) {
      imageData.data[offset] = 108;
      imageData.data[offset + 1] = 84;
      imageData.data[offset + 2] = 66;
      imageData.data[offset + 3] = 220;
    } else if (cell === CELL_TYPES.HAZARD) {
      imageData.data[offset] = 182;
      imageData.data[offset + 1] = 165;
      imageData.data[offset + 2] = 128;
      imageData.data[offset + 3] = 210;
    }
  }

  terrainContext.putImageData(imageData, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.filter = mode === 'editor' ? 'blur(0px)' : 'blur(0.35px)';
  ctx.drawImage(terrainCanvas, 0, 0, width, height);
  ctx.restore();

  const scaleX = width / map.width;
  const scaleY = height / map.height;
  ctx.save();
  ctx.strokeStyle = 'rgba(244, 214, 170, 0.2)';
  ctx.lineWidth = Math.max(1, width / map.width);
  for (let y = 1; y < map.height - 1; y += 1) {
    for (let x = 1; x < map.width - 1; x += 1) {
      if (getCell(map, x, y) !== CELL_TYPES.LAND) continue;
      const hasWaterNeighbor =
        getCell(map, x - 1, y) === CELL_TYPES.WATER ||
        getCell(map, x + 1, y) === CELL_TYPES.WATER ||
        getCell(map, x, y - 1) === CELL_TYPES.WATER ||
        getCell(map, x, y + 1) === CELL_TYPES.WATER;

      if (hasWaterNeighbor) {
        ctx.strokeRect(x * scaleX, y * scaleY, scaleX, scaleY);
      }
    }
  }
  ctx.restore();
}

export function createMapBackdrop(map, width, height, mode = 'battle') {
  const key = `${terrainSignature(map)}-${width}-${height}-${mode}`;
  if (backdropCache.has(key)) {
    return backdropCache.get(key);
  }

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const rng = seededBackdropRng(map, width, height, mode);

  drawTexturedSea(ctx, width, height, rng, mode);
  drawTerrain(ctx, map, width, height, mode);

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.18,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.7,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(2, 9, 14, 0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  backdropCache.set(key, canvas);
  if (backdropCache.size > 18) {
    const oldestKey = backdropCache.keys().next().value;
    backdropCache.delete(oldestKey);
  }
  return canvas;
}

function drawWindLanes(ctx, map, width, height) {
  if (!map.windLanes?.length) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(213, 233, 241, 0.14)';
  ctx.setLineDash([10, 10]);
  ctx.lineWidth = 1.4;
  for (const lane of map.windLanes) {
    ctx.beginPath();
    lane.forEach((point, index) => {
      const screenPoint = toScreen(map, width, height, point);
      if (!index) ctx.moveTo(screenPoint.x, screenPoint.y);
      else ctx.lineTo(screenPoint.x, screenPoint.y);
    });
    ctx.stroke();
  }
  ctx.restore();
}

function drawSpawnMarker(ctx, map, width, height, point, team) {
  if (!point) return;
  const screen = toScreen(map, width, height, point);
  const color = TEAM_STYLES[team].accent;

  ctx.save();
  ctx.translate(screen.x, screen.y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(8, -6);
  ctx.lineTo(-8, -6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawEditorLegend(ctx, width, height) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 18, 24, 0.72)';
  ctx.fillRect(16, height - 84, 220, 56);
  ctx.fillStyle = 'rgba(246, 240, 224, 0.95)';
  ctx.font = '600 14px "Baskerville", "Iowan Old Style", serif';
  ctx.fillText('Water holds the field. Paint land to shape the battle.', 28, height - 54);
  ctx.font = '500 12px "Baskerville", "Iowan Old Style", serif';
  ctx.fillStyle = 'rgba(210, 225, 233, 0.88)';
  ctx.fillText('Touch or drag to draw. Pennants set fleet anchors.', 28, height - 34);
  ctx.restore();
}

export function drawEditorScene(ctx, map, width, height, overlay = {}) {
  ctx.clearRect(0, 0, width, height);
  const backdrop = createMapBackdrop(map, width, height, 'editor');
  ctx.drawImage(backdrop, 0, 0);
  drawWindLanes(ctx, map, width, height);
  drawSpawnMarker(ctx, map, width, height, map.spawns[TEAMS.BLUE], TEAMS.BLUE);
  drawSpawnMarker(ctx, map, width, height, map.spawns[TEAMS.GOLD], TEAMS.GOLD);

  if (overlay.pointer) {
    const preview = toScreen(map, width, height, overlay.pointer);
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 246, 221, 0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.arc(preview.x, preview.y, overlay.brushSize * (width / map.width), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawEditorLegend(ctx, width, height);
}

function drawWake(ctx, map, width, height, ship) {
  if (ship.trail.length < 2 || ship.sunk) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 245, 242, 0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ship.trail.forEach((point, index) => {
    const screen = toScreen(map, width, height, point);
    if (!index) ctx.moveTo(screen.x, screen.y);
    else ctx.lineTo(screen.x, screen.y);
  });
  ctx.stroke();
  ctx.restore();
}

function drawRangeArc(ctx, map, width, height, ship) {
  if (ship.sunk) return;
  const screen = toScreen(map, width, height, ship);
  const radius = (ship.doctrine.preferredRange / map.width) * width;
  ctx.save();
  ctx.translate(screen.x, screen.y);
  ctx.rotate(ship.heading);
  ctx.strokeStyle = ship.color.glow;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([7, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, radius, -Math.PI * 0.42, Math.PI * 0.42);
  ctx.arc(0, 0, radius, Math.PI * 0.58, Math.PI * 1.42);
  ctx.stroke();
  ctx.restore();
}

function drawSmoke(ctx, x, y, strength, color) {
  ctx.save();
  ctx.globalAlpha = clamp(strength, 0, 1);
  for (let index = 0; index < 5; index += 1) {
    const size = 9 + index * 6 * strength;
    ctx.fillStyle = index === 0 ? 'rgba(255, 236, 186, 0.28)' : color;
    ctx.beginPath();
    ctx.arc(
      x - 10 + index * 3,
      y - 14 - index * 4,
      size,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.restore();
}

function drawShip(ctx, map, width, height, ship) {
  const position = toScreen(map, width, height, ship);
  const scale = width / map.width;
  const hullLength = 12 * scale;
  const hullWidth = 4.2 * scale;

  ctx.save();
  ctx.translate(position.x, position.y);
  ctx.rotate(ship.heading);

  ctx.shadowColor = ship.color.glow;
  ctx.shadowBlur = 18 * (ship.flash + 0.15);
  if (ship.flash > 0.1) {
    ctx.fillStyle = `rgba(255, 213, 129, ${ship.flash * 0.72})`;
    ctx.beginPath();
    ctx.arc(0, 0, 16 * ship.flash * scale + 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  ctx.fillStyle = ship.color.hull;
  ctx.strokeStyle = ship.color.accent;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(hullLength * 0.9, 0);
  ctx.quadraticCurveTo(hullLength * 0.2, hullWidth, -hullLength, hullWidth * 0.6);
  ctx.lineTo(-hullLength * 1.05, 0);
  ctx.lineTo(-hullLength, -hullWidth * 0.6);
  ctx.quadraticCurveTo(hullLength * 0.2, -hullWidth, hullLength * 0.9, 0);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(247, 241, 230, 0.96)';
  ctx.beginPath();
  ctx.moveTo(-hullLength * 0.2, 0);
  ctx.lineTo(0, -hullWidth * 2.8);
  ctx.lineTo(hullLength * 0.35, 0);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-hullLength * 0.5, 0);
  ctx.lineTo(-hullLength * 0.18, -hullWidth * 2.2);
  ctx.lineTo(hullLength * 0.05, 0);
  ctx.closePath();
  ctx.fill();

  if (ship.sunk) {
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = 'rgba(42, 30, 22, 0.72)';
    ctx.fillRect(-hullLength * 0.6, -2, hullLength * 1.1, 5);
  }

  ctx.restore();

  if (ship.smoke > 0.08) {
    drawSmoke(ctx, position.x, position.y - 4, ship.smoke, 'rgba(76, 78, 84, 0.18)');
  }

  ctx.save();
  ctx.fillStyle = 'rgba(13, 19, 26, 0.7)';
  ctx.fillRect(position.x - 14, position.y + 11, 28, 4);
  ctx.fillStyle = ship.team === TEAMS.BLUE ? '#bfe7ff' : '#ffd59a';
  ctx.fillRect(position.x - 14, position.y + 11, 28 * (ship.morale / 100), 4);
  ctx.restore();
}

function drawBattleHud(ctx, battleState, width, height) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 15, 19, 0.56)';
  ctx.fillRect(16, 16, 244, 70);
  ctx.fillStyle = 'rgba(246, 242, 231, 0.95)';
  ctx.font = '600 16px "Baskerville", "Iowan Old Style", serif';
  ctx.fillText(battleState.map.scenarioName, 30, 40);
  ctx.font = '500 12px "Baskerville", "Iowan Old Style", serif';
  ctx.fillStyle = 'rgba(201, 221, 229, 0.88)';
  const winnerText = battleState.ended
    ? battleState.winner === 'draw'
      ? 'An indecisive morning'
      : `${TEAM_STYLES[battleState.winner].label} hold the field`
    : `Turn ${battleState.turn}`;
  ctx.fillText(winnerText, 30, 60);
  ctx.fillText(
    `${TEAM_STYLES[TEAMS.BLUE].label}: ${battleState.ships.filter((ship) => ship.team === TEAMS.BLUE && !ship.sunk).length} ships`,
    30,
    78,
  );
  ctx.fillText(
    `${TEAM_STYLES[TEAMS.GOLD].label}: ${battleState.ships.filter((ship) => ship.team === TEAMS.GOLD && !ship.sunk).length} ships`,
    30,
    94,
  );
  ctx.restore();

  const centerX = width - 88;
  const centerY = 74;
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.strokeStyle = 'rgba(239, 244, 247, 0.72)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  const windVector = vectorFromAngle(battleState.wind.direction);
  ctx.lineTo(windVector.x * 28, windVector.y * 28);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 234, 188, 0.92)';
  ctx.font = '600 12px "Baskerville", "Iowan Old Style", serif';
  ctx.fillText('WIND', -18, 48);
  ctx.restore();
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawSpeechBubble(ctx, map, width, height, overlay, ships) {
  if (!overlay?.text) return;
  const anchorShip = overlay.shipId ? ships.find((ship) => ship.id === overlay.shipId) : null;
  const position = anchorShip ? toScreen(map, width, height, anchorShip) : { x: width * 0.72, y: height * 0.28 };
  const bubbleX = clamp(position.x + 26, 24, width - 314);
  const bubbleY = clamp(position.y - 110, 24, height - 120);

  ctx.save();
  ctx.fillStyle = 'rgba(250, 245, 234, 0.92)';
  ctx.strokeStyle = overlay.accent ?? 'rgba(198, 227, 255, 0.8)';
  ctx.lineWidth = 2;
  roundedRectPath(ctx, bubbleX, bubbleY, 290, 88, 16);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(bubbleX + 32, bubbleY + 88);
  ctx.lineTo(bubbleX + 46, bubbleY + 88);
  ctx.lineTo(position.x + 4, position.y - 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(18, 24, 29, 0.9)';
  ctx.font = '700 13px "Baskerville", "Iowan Old Style", serif';
  ctx.fillText(overlay.speaker ?? 'Captain', bubbleX + 16, bubbleY + 22);
  ctx.font = '500 13px "Baskerville", "Iowan Old Style", serif';
  const lines = wrapText(ctx, overlay.text, 260);
  lines.slice(0, 3).forEach((line, index) => {
    ctx.fillText(line, bubbleX + 16, bubbleY + 44 + index * 16);
  });
  ctx.restore();
}

function formationPreview(anchor, count, team) {
  return Array.from({ length: count }, (_, index) => {
    const column = Math.floor(index / 2);
    const rowBias = index % 2 === 0 ? -1 : 1;
    return {
      x: anchor.x + column * (team === TEAMS.BLUE ? -7 : 7),
      y: anchor.y + rowBias * (9 + column * 2.6),
    };
  });
}

export function drawBattleStage(ctx, map, width, height, fleets) {
  ctx.clearRect(0, 0, width, height);
  const backdrop = createMapBackdrop(map, width, height, 'battle');
  ctx.drawImage(backdrop, 0, 0);
  drawWindLanes(ctx, map, width, height);

  TEAM_ORDER.forEach((team) => {
    const anchor = map.spawns[team];
    if (!anchor) return;
    drawSpawnMarker(ctx, map, width, height, anchor, team);
    const ghostShips = formationPreview(anchor, fleets[team].count, team);
    ghostShips.forEach((point) => {
      const screen = toScreen(map, width, height, point);
      ctx.save();
      ctx.translate(screen.x, screen.y);
      ctx.rotate(team === TEAMS.BLUE ? 0 : Math.PI);
      ctx.fillStyle = team === TEAMS.BLUE ? 'rgba(190, 229, 255, 0.36)' : 'rgba(255, 214, 146, 0.36)';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.quadraticCurveTo(2, 4, -10, 2);
      ctx.lineTo(-10, -2);
      ctx.quadraticCurveTo(2, -4, 10, 0);
      ctx.fill();
      ctx.restore();
    });
  });

  ctx.save();
  ctx.fillStyle = 'rgba(12, 18, 22, 0.62)';
  ctx.fillRect(16, 16, 284, 60);
  ctx.fillStyle = 'rgba(244, 239, 225, 0.96)';
  ctx.font = '600 16px "Baskerville", "Iowan Old Style", serif';
  ctx.fillText('Fleet placement', 28, 40);
  ctx.font = '500 12px "Baskerville", "Iowan Old Style", serif';
  ctx.fillStyle = 'rgba(208, 223, 231, 0.9)';
  ctx.fillText('Drag the pennants. The squadrons will form on their flagships.', 28, 60);
  ctx.restore();
}

export function drawBattleScene(ctx, battleState, width, height, overlay = {}) {
  ctx.clearRect(0, 0, width, height);
  const backdrop = createMapBackdrop(battleState.map, width, height, 'battle');
  ctx.drawImage(backdrop, 0, 0);
  drawWindLanes(ctx, battleState.map, width, height);

  TEAM_ORDER.forEach((team) => {
    const flagship = battleState.ships.find((ship) => ship.team === team && !ship.sunk);
    if (flagship) drawRangeArc(ctx, battleState.map, width, height, flagship);
  });

  battleState.ships.forEach((ship) => drawWake(ctx, battleState.map, width, height, ship));
  battleState.ships.forEach((ship) => drawShip(ctx, battleState.map, width, height, ship));
  drawBattleHud(ctx, battleState, width, height);
  drawSpeechBubble(ctx, battleState.map, width, height, overlay, battleState.ships);
}

function drawPrintHeader(ctx, report, width) {
  ctx.save();
  ctx.fillStyle = 'rgba(29, 30, 32, 0.88)';
  ctx.font = '600 18px "Baskerville", "Iowan Old Style", serif';
  ctx.fillText('Kitchen Table Armada', 54, 66);
  ctx.font = '700 40px "Baskerville", "Iowan Old Style", serif';
  ctx.fillText(report.title, 54, 110);
  ctx.font = '500 14px "Baskerville", "Iowan Old Style", serif';
  ctx.fillStyle = 'rgba(69, 69, 67, 0.8)';
  ctx.fillText('After-action print', width - 184, 64);
  ctx.restore();
}

function drawTracks(ctx, report, mapRect) {
  for (const track of report.summary.tracks) {
    if (track.points.length < 2) continue;
    ctx.save();
    ctx.strokeStyle = track.team === TEAMS.BLUE ? 'rgba(125, 182, 221, 0.8)' : 'rgba(212, 159, 95, 0.8)';
    ctx.lineWidth = track.sunk ? 2 : 3;
    ctx.beginPath();
    track.points.forEach((point, index) => {
      const x = mapRect.x + (point.x / report.map.width) * mapRect.width;
      const y = mapRect.y + (point.y / report.map.height) * mapRect.height;
      if (!index) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();
  }
}

function drawEngagementMarkers(ctx, report, mapRect) {
  const broadsides = report.history
    .flatMap((snapshot) => snapshot.events.map((event) => ({ ...event, snapshot })))
    .filter((event) => event.type === 'broadside')
    .slice(0, 7);

  broadsides.forEach((event, index) => {
    const ship = event.snapshot.ships.find((candidate) => candidate.id === event.shipId);
    if (!ship) return;
    const x = mapRect.x + (ship.x / report.map.width) * mapRect.width;
    const y = mapRect.y + (ship.y / report.map.height) * mapRect.height;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 241, 215, 0.94)';
    ctx.strokeStyle = 'rgba(32, 31, 29, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(24, 24, 23, 0.86)';
    ctx.font = '600 13px "Baskerville", "Iowan Old Style", serif';
    ctx.fillText(String(index + 1), x - 3.5, y + 4.5);
    ctx.restore();
  });
}

function drawSummaryPanel(ctx, report, panelRect) {
  ctx.save();
  ctx.fillStyle = 'rgba(250, 246, 236, 0.82)';
  ctx.fillRect(panelRect.x, panelRect.y, panelRect.width, panelRect.height);
  ctx.strokeStyle = 'rgba(62, 61, 55, 0.22)';
  ctx.strokeRect(panelRect.x, panelRect.y, panelRect.width, panelRect.height);
  ctx.fillStyle = 'rgba(26, 26, 24, 0.88)';
  ctx.font = '700 18px "Baskerville", "Iowan Old Style", serif';
  ctx.fillText('Particulars', panelRect.x + 20, panelRect.y + 30);
  ctx.font = '500 14px "Baskerville", "Iowan Old Style", serif';
  const winnerText =
    report.summary.winner === 'draw'
      ? 'No decisive victor'
      : `${TEAM_STYLES[report.summary.winner].label} victorious`;
  const lines = [
    winnerText,
    `${report.summary.broadsidesFired} broadsides fired`,
    `${report.summary.shipsLost[TEAMS.BLUE]} azure ships lost`,
    `${report.summary.shipsLost[TEAMS.GOLD]} amber ships lost`,
    `${report.summary.totalTurns} turns under sail`,
  ];
  lines.forEach((line, index) => {
    ctx.fillText(line, panelRect.x + 20, panelRect.y + 58 + index * 22);
  });

  ctx.font = '700 16px "Baskerville", "Iowan Old Style", serif';
  ctx.fillText('Decisive moments', panelRect.x + 20, panelRect.y + 190);
  ctx.font = '500 13px "Baskerville", "Iowan Old Style", serif';
  report.summary.decisiveMoments.forEach((line, index) => {
    const wrapped = wrapText(ctx, line, panelRect.width - 40);
    wrapped.forEach((segment, segmentIndex) => {
      ctx.fillText(segment, panelRect.x + 20, panelRect.y + 214 + index * 44 + segmentIndex * 16);
    });
  });
  ctx.restore();
}

export function drawAfterActionPrint(ctx, report, width, height) {
  ctx.clearRect(0, 0, width, height);
  const background = ctx.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, '#f2e8cf');
  background.addColorStop(1, '#d7cab1');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  drawPrintHeader(ctx, report, width);
  const mapRect = {
    x: 52,
    y: 142,
    width: width * 0.67,
    height: height - 194,
  };
  const panelRect = {
    x: mapRect.x + mapRect.width + 26,
    y: mapRect.y,
    width: width - (mapRect.x + mapRect.width + 78),
    height: mapRect.height,
  };

  const mapBackdrop = createMapBackdrop(report.map, Math.round(mapRect.width), Math.round(mapRect.height), 'print');
  ctx.drawImage(mapBackdrop, mapRect.x, mapRect.y, mapRect.width, mapRect.height);
  drawTracks(ctx, report, mapRect);
  drawEngagementMarkers(ctx, report, mapRect);
  drawSummaryPanel(ctx, report, panelRect);

  ctx.save();
  ctx.strokeStyle = 'rgba(51, 48, 43, 0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, width - 48, height - 48);
  ctx.restore();
}
