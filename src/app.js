import {
  CELL_TYPES,
  DEFAULT_EDITOR_TOOL,
  DOCTRINES,
  MAX_SHIPS_PER_FLEET,
  MIN_SHIPS_PER_FLEET,
  TEAM_ORDER,
  TEAMS,
  TOOLS,
  TEAM_STYLES,
} from './lib/constants.js';
import { composeChatterLine } from './lib/chatter.js';
import {
  createTerrainMap,
  ensureSpawnPoints,
  findNearestWaterCell,
  generateSampleMap,
  paintStroke,
  parseImageDataToTerrainMap,
  stampIsland,
  validateBattleMap,
} from './lib/map.js';
import { drawAfterActionPrint, drawBattleScene, drawBattleStage, drawEditorScene } from './lib/rendering.js';
import { createBattleState, stepBattleState, summarizeBattle } from './lib/simulation-core.js';
import { clamp } from './lib/math.js';

const STEP_MS = 110;

function buildMarkup() {
  return `
    <div class="app-shell">
      <section class="hero">
        <div class="hero-copy">
          <p class="eyebrow">Turner Sea + Tactical HUD</p>
          <h1>Kitchen Table Armada</h1>
          <p class="lede">
            Draw a coast, hoist two squadrons, and watch an age-of-sail engagement unfold in painterly smoke.
          </p>
        </div>
        <div class="hero-card">
          <p>Napkin sketch in. Battle print out.</p>
          <p>Pure browser canvas. Touch-ready. No server required.</p>
        </div>
      </section>

      <section class="main-grid">
        <article class="panel">
          <div class="panel-header">
            <div>
              <p class="panel-step">Phase I</p>
              <h2>Chart the Waters</h2>
            </div>
            <button class="ghost-button" id="sample-map-button" type="button">Load sample</button>
          </div>

          <div class="tool-cluster">
            <div class="button-row" id="tool-buttons">
              <button class="tool-button" data-tool="${TOOLS.LAND}" type="button">Land brush</button>
              <button class="tool-button" data-tool="${TOOLS.HAZARD}" type="button">Hazards</button>
              <button class="tool-button" data-tool="${TOOLS.ERASE}" type="button">Eraser</button>
              <button class="tool-button" data-tool="${TOOLS.ISLAND}" type="button">Island stamp</button>
              <button class="tool-button" data-tool="${TOOLS.SPAWN_BLUE}" type="button">Azure pennant</button>
              <button class="tool-button" data-tool="${TOOLS.SPAWN_GOLD}" type="button">Amber pennant</button>
            </div>

            <label class="slider-row" for="brush-size">
              <span>Brush</span>
              <input id="brush-size" type="range" min="2" max="18" step="1" value="9" />
              <output id="brush-size-value">9</output>
            </label>

            <div class="upload-row">
              <label class="file-button" for="photo-input">Upload napkin sketch</label>
              <input id="photo-input" type="file" accept="image/*" />
              <button class="ghost-button" id="clear-map-button" type="button">Clear sea</button>
            </div>

            <label class="slider-row" for="parse-threshold">
              <span>Photo threshold</span>
              <input id="parse-threshold" type="range" min="90" max="220" step="1" value="165" />
              <output id="parse-threshold-value">165</output>
            </label>
          </div>

          <div class="canvas-frame">
            <canvas id="editor-canvas"></canvas>
          </div>

          <p class="status-line" id="map-status"></p>
        </article>

        <article class="panel">
          <div class="panel-header">
            <div>
              <p class="panel-step">Phase II-III</p>
              <h2>Muster the Fleets</h2>
            </div>
            <div class="battle-actions">
              <button class="ghost-button" id="autoplace-button" type="button">Auto-place fleets</button>
              <button class="primary-button" id="start-battle-button" type="button">Commence battle</button>
            </div>
          </div>

          <div class="fleet-grid">
            <div class="fleet-card fleet-blue">
              <h3>${TEAM_STYLES[TEAMS.BLUE].label}</h3>
              <label>
                Doctrine
                <select id="blue-doctrine">
                  ${Object.entries(DOCTRINES)
                    .map(([key, doctrine]) => `<option value="${key}">${doctrine.label}</option>`)
                    .join('')}
                </select>
              </label>
              <label>
                Ships
                <select id="blue-count">
                  ${Array.from(
                    { length: MAX_SHIPS_PER_FLEET - MIN_SHIPS_PER_FLEET + 1 },
                    (_, index) => {
                      const value = MIN_SHIPS_PER_FLEET + index;
                      return `<option value="${value}">${value}</option>`;
                    },
                  ).join('')}
                </select>
              </label>
            </div>

            <div class="fleet-card fleet-gold">
              <h3>${TEAM_STYLES[TEAMS.GOLD].label}</h3>
              <label>
                Doctrine
                <select id="gold-doctrine">
                  ${Object.entries(DOCTRINES)
                    .map(([key, doctrine]) => `<option value="${key}">${doctrine.label}</option>`)
                    .join('')}
                </select>
              </label>
              <label>
                Ships
                <select id="gold-count">
                  ${Array.from(
                    { length: MAX_SHIPS_PER_FLEET - MIN_SHIPS_PER_FLEET + 1 },
                    (_, index) => {
                      const value = MIN_SHIPS_PER_FLEET + index;
                      return `<option value="${value}">${value}</option>`;
                    },
                  ).join('')}
                </select>
              </label>
            </div>
          </div>

          <div class="canvas-frame">
            <canvas id="battle-canvas"></canvas>
          </div>

          <div class="button-row bottom-row">
            <button class="ghost-button" id="pause-battle-button" type="button">Pause</button>
            <button class="ghost-button" id="reset-battle-button" type="button">Reset engagement</button>
          </div>

          <div class="captains-log">
            <div class="captains-log-header">
              <h3>Captain chatter</h3>
            </div>
            <div id="captains-log-items"></div>
          </div>
        </article>
      </section>

      <section class="panel print-panel">
        <div class="panel-header">
          <div>
            <p class="panel-step">Phase IV-V</p>
            <h2>After-Action Print</h2>
          </div>
          <div class="battle-actions">
            <button class="ghost-button" id="generate-print-button" type="button">Refresh print</button>
            <button class="primary-button" id="download-print-button" type="button">Download PNG</button>
          </div>
        </div>

        <div class="print-grid">
          <div class="canvas-frame print-frame">
            <canvas id="print-canvas"></canvas>
          </div>
          <div class="print-summary" id="print-summary"></div>
        </div>
      </section>
    </div>
  `;
}

function createDefaultState() {
  const terrainMap = generateSampleMap(8);
  return {
    terrainMap,
    tool: DEFAULT_EDITOR_TOOL,
    brushSize: 9,
    parseThreshold: 165,
    fleets: {
      [TEAMS.BLUE]: { doctrine: 'aggressive', count: 5 },
      [TEAMS.GOLD]: { doctrine: 'flanking', count: 5 },
    },
    battleState: null,
    running: false,
    accumulator: 0,
    lastFrameTime: 0,
    pointer: null,
    painterDown: false,
    draggingSpawn: null,
    chatter: [],
    speechBubble: null,
    latestReport: null,
    cachedKeys: {
      editor: '',
      battle: '',
      print: '',
    },
    hasRenderedPrint: false,
  };
}

function buildReport(battleState) {
  return {
    title: battleState.map.scenarioName,
    map: battleState.map,
    history: battleState.history,
    summary: battleState.summary ?? summarizeBattle(battleState),
    fleets: battleState.fleets,
  };
}

function resizeCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.round(rect.width * ratio);
  const height = Math.round(rect.height * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.imageSmoothingEnabled = true;
  return { ctx, width: rect.width, height: rect.height };
}

function pointOnCanvas(event, canvas, map) {
  const rect = canvas.getBoundingClientRect();
  const x = clamp(Math.round(((event.clientX - rect.left) / rect.width) * map.width), 0, map.width - 1);
  const y = clamp(
    Math.round(((event.clientY - rect.top) / rect.height) * map.height),
    0,
    map.height - 1,
  );
  return { x, y };
}

function setStatus(elements, map) {
  const validation = validateBattleMap(map);
  if (!validation.valid) {
    elements.mapStatus.textContent = `Chart invalid: ${validation.reason}.`;
    return;
  }
  const { waterRatio, hazards, blueSpawn, goldSpawn } = validation.stats;
  elements.mapStatus.textContent = `${Math.round(waterRatio * 100)}% open water, ${hazards} hazard cells, azure at (${blueSpawn.x}, ${blueSpawn.y}), amber at (${goldSpawn.x}, ${goldSpawn.y}).`;
}

function updateToolButtons(elements, tool) {
  elements.toolButtons.forEach((button) => {
    button.classList.toggle('is-active', button.dataset.tool === tool);
  });
}

function renderChatter(elements, state) {
  elements.captainsLog.innerHTML = state.chatter
    .map(
      (line) => `
        <article class="log-entry">
          <p class="log-turn">Turn ${line.turn}</p>
          <h4>${line.speaker}</h4>
          <p>${line.text}</p>
        </article>
      `,
    )
    .join('');
}

function renderSummary(elements, report) {
  if (!report) {
    elements.printSummary.innerHTML = `
      <h3>Awaiting action</h3>
      <p>Fight a battle or press refresh print after the first broadside.</p>
    `;
    return;
  }

  const winnerLine =
    report.summary.winner === 'draw'
      ? 'No decisive victor'
      : `${TEAM_STYLES[report.summary.winner].label} victorious`;

  elements.printSummary.innerHTML = `
    <h3>${report.title}</h3>
    <p>${winnerLine}</p>
    <p>${report.summary.broadsidesFired} broadsides fired over ${report.summary.totalTurns} turns.</p>
    <p>${report.summary.shipsLost[TEAMS.BLUE]} azure ships lost, ${report.summary.shipsLost[TEAMS.GOLD]} amber ships lost.</p>
    <h4>Decisive moments</h4>
    ${report.summary.decisiveMoments.map((moment) => `<p>${moment}</p>`).join('')}
  `;
}

function invalidatePrint(state) {
  state.hasRenderedPrint = false;
  state.cachedKeys.print = '';
}

function stopBattle(state) {
  state.running = false;
  state.accumulator = 0;
}

async function loadImageBitmap(file) {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file);
    } catch {
      // Fall through to Image element path.
    }
  }

  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = URL.createObjectURL(file);
  });
}

function appendChatter(state, line, turn) {
  if (!line) return;
  state.speechBubble = {
    ...line,
    expiresAt: performance.now() + 4000,
  };
  state.chatter.unshift({ ...line, turn });
  state.chatter = state.chatter.slice(0, 8);
}

function updatePrintPreview(state, elements) {
  const { ctx, width, height } = resizeCanvas(elements.printCanvas);
  if (!state.latestReport) {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(248, 243, 233, 0.94)';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(52, 48, 41, 0.86)';
    ctx.font = '600 24px "Baskerville", "Iowan Old Style", serif';
    ctx.fillText('After-action print', 28, 48);
    ctx.font = '500 14px "Baskerville", "Iowan Old Style", serif';
    ctx.fillText('The press waits upon the first action.', 28, 76);
    return;
  }
  drawAfterActionPrint(ctx, state.latestReport, width, height);
  state.hasRenderedPrint = true;
}

function renderCanvases(state, elements) {
  const editor = resizeCanvas(elements.editorCanvas);
  drawEditorScene(editor.ctx, state.terrainMap, editor.width, editor.height, {
    pointer: state.pointer,
    brushSize: state.brushSize,
  });

  const battle = resizeCanvas(elements.battleCanvas);
  if (state.battleState) {
    if (state.speechBubble && state.speechBubble.expiresAt < performance.now()) {
      state.speechBubble = null;
    }
    drawBattleScene(battle.ctx, state.battleState, battle.width, battle.height, state.speechBubble);
  } else {
    drawBattleStage(battle.ctx, state.terrainMap, battle.width, battle.height, state.fleets);
  }

  if (!state.hasRenderedPrint) {
    updatePrintPreview(state, elements);
  }
}

function applyPaint(state, point, previousPoint) {
  if (state.tool === TOOLS.ISLAND) {
    stampIsland(state.terrainMap, point.x, point.y, 6 + state.brushSize * 0.7, point.x * 17 + point.y * 31);
    return;
  }

  if (state.tool === TOOLS.SPAWN_BLUE || state.tool === TOOLS.SPAWN_GOLD) {
    const team = state.tool === TOOLS.SPAWN_BLUE ? TEAMS.BLUE : TEAMS.GOLD;
    const snapped = findNearestWaterCell(state.terrainMap, point.x, point.y);
    if (snapped) {
      state.terrainMap.spawns[team] = snapped;
    }
    return;
  }

  const brushValue =
    state.tool === TOOLS.LAND
      ? CELL_TYPES.LAND
      : state.tool === TOOLS.HAZARD
        ? CELL_TYPES.HAZARD
        : CELL_TYPES.WATER;
  paintStroke(
    state.terrainMap,
    previousPoint ?? point,
    point,
    state.brushSize,
    brushValue,
  );
}

function refreshMap(state, elements, { preserveBattle = false } = {}) {
  state.terrainMap = ensureSpawnPoints(state.terrainMap);
  setStatus(elements, state.terrainMap);
  if (!preserveBattle) {
    state.battleState = null;
    stopBattle(state);
  }
  invalidatePrint(state);
}

function setDoctrinesAndCounts(state, elements) {
  state.fleets[TEAMS.BLUE].doctrine = elements.blueDoctrine.value;
  state.fleets[TEAMS.GOLD].doctrine = elements.goldDoctrine.value;
  state.fleets[TEAMS.BLUE].count = Number(elements.blueCount.value);
  state.fleets[TEAMS.GOLD].count = Number(elements.goldCount.value);
}

function maybeFinalizeBattle(state, elements) {
  if (!state.battleState?.ended) return;
  stopBattle(state);
  state.latestReport = buildReport(state.battleState);
  renderSummary(elements, state.latestReport);
  invalidatePrint(state);
}

function startBattle(state, elements) {
  setDoctrinesAndCounts(state, elements);
  const validation = validateBattleMap(state.terrainMap);
  if (!validation.valid) {
    setStatus(elements, state.terrainMap);
    return;
  }

  state.battleState = createBattleState(state.terrainMap, state.fleets, {
    seed: Date.now() & 0xffffffff,
  });
  state.running = true;
  state.accumulator = 0;
  state.chatter = [];
  state.latestReport = null;
  elements.pauseBattleButton.textContent = 'Pause';
  renderSummary(elements, null);
  state.battleState.events.forEach((event) => appendChatter(state, composeChatterLine(event, state.battleState), 0));
  renderChatter(elements, state);
  invalidatePrint(state);
}

function downloadPrint(state) {
  if (!state.latestReport) return;
  const width = 1800;
  const height = 1160;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawAfterActionPrint(ctx, state.latestReport, width, height);
  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = `${state.latestReport.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  link.click();
}

export function mountApp(root) {
  root.innerHTML = buildMarkup();
  const state = createDefaultState();

  const elements = {
    editorCanvas: root.querySelector('#editor-canvas'),
    battleCanvas: root.querySelector('#battle-canvas'),
    printCanvas: root.querySelector('#print-canvas'),
    mapStatus: root.querySelector('#map-status'),
    captainsLog: root.querySelector('#captains-log-items'),
    printSummary: root.querySelector('#print-summary'),
    toolButtons: Array.from(root.querySelectorAll('[data-tool]')),
    brushSize: root.querySelector('#brush-size'),
    brushSizeValue: root.querySelector('#brush-size-value'),
    parseThreshold: root.querySelector('#parse-threshold'),
    parseThresholdValue: root.querySelector('#parse-threshold-value'),
    photoInput: root.querySelector('#photo-input'),
    sampleMapButton: root.querySelector('#sample-map-button'),
    clearMapButton: root.querySelector('#clear-map-button'),
    autoplaceButton: root.querySelector('#autoplace-button'),
    startBattleButton: root.querySelector('#start-battle-button'),
    pauseBattleButton: root.querySelector('#pause-battle-button'),
    resetBattleButton: root.querySelector('#reset-battle-button'),
    generatePrintButton: root.querySelector('#generate-print-button'),
    downloadPrintButton: root.querySelector('#download-print-button'),
    blueDoctrine: root.querySelector('#blue-doctrine'),
    goldDoctrine: root.querySelector('#gold-doctrine'),
    blueCount: root.querySelector('#blue-count'),
    goldCount: root.querySelector('#gold-count'),
  };

  elements.blueDoctrine.value = state.fleets[TEAMS.BLUE].doctrine;
  elements.goldDoctrine.value = state.fleets[TEAMS.GOLD].doctrine;
  elements.blueCount.value = String(state.fleets[TEAMS.BLUE].count);
  elements.goldCount.value = String(state.fleets[TEAMS.GOLD].count);
  updateToolButtons(elements, state.tool);
  setStatus(elements, state.terrainMap);
  renderSummary(elements, null);

  elements.toolButtons.forEach((button) => {
    button.addEventListener('click', () => {
      state.tool = button.dataset.tool;
      updateToolButtons(elements, state.tool);
    });
  });

  elements.brushSize.addEventListener('input', () => {
    state.brushSize = Number(elements.brushSize.value);
    elements.brushSizeValue.textContent = String(state.brushSize);
  });

  elements.parseThreshold.addEventListener('input', () => {
    state.parseThreshold = Number(elements.parseThreshold.value);
    elements.parseThresholdValue.textContent = String(state.parseThreshold);
  });

  elements.sampleMapButton.addEventListener('click', () => {
    state.terrainMap = generateSampleMap(Math.floor(Math.random() * 9999));
    refreshMap(state, elements);
  });

  elements.clearMapButton.addEventListener('click', () => {
    state.terrainMap = ensureSpawnPoints(createTerrainMap());
    refreshMap(state, elements);
  });

  elements.autoplaceButton.addEventListener('click', () => {
    state.terrainMap = ensureSpawnPoints(state.terrainMap);
    refreshMap(state, elements, { preserveBattle: true });
  });

  elements.startBattleButton.addEventListener('click', () => {
    startBattle(state, elements);
  });

  elements.pauseBattleButton.addEventListener('click', () => {
    state.running = !state.running;
    elements.pauseBattleButton.textContent = state.running ? 'Pause' : 'Resume';
  });

  elements.resetBattleButton.addEventListener('click', () => {
    state.battleState = null;
    stopBattle(state);
    state.chatter = [];
    state.speechBubble = null;
    elements.pauseBattleButton.textContent = 'Pause';
    renderChatter(elements, state);
  });

  elements.generatePrintButton.addEventListener('click', () => {
    if (state.battleState) {
      state.latestReport = buildReport(state.battleState);
      renderSummary(elements, state.latestReport);
      invalidatePrint(state);
    }
  });

  elements.downloadPrintButton.addEventListener('click', () => {
    downloadPrint(state);
  });

  [elements.blueDoctrine, elements.goldDoctrine, elements.blueCount, elements.goldCount].forEach((control) => {
    control.addEventListener('change', () => {
      setDoctrinesAndCounts(state, elements);
      if (!state.battleState) invalidatePrint(state);
    });
  });

  elements.photoInput.addEventListener('change', async () => {
    const [file] = elements.photoInput.files ?? [];
    if (!file) return;
    const bitmap = await loadImageBitmap(file);
    const offscreen = document.createElement('canvas');
    offscreen.width = state.terrainMap.width;
    offscreen.height = state.terrainMap.height;
    const context = offscreen.getContext('2d');
    context.drawImage(bitmap, 0, 0, offscreen.width, offscreen.height);
    const imageData = context.getImageData(0, 0, offscreen.width, offscreen.height);
    state.terrainMap = parseImageDataToTerrainMap(imageData, {
      darkThreshold: state.parseThreshold,
      edgeThreshold: 62,
      dilation: 2,
    });
    refreshMap(state, elements);
    elements.photoInput.value = '';
  });

  const beginEditorStroke = (event) => {
    event.preventDefault();
    state.painterDown = true;
    const point = pointOnCanvas(event, elements.editorCanvas, state.terrainMap);
    state.pointer = point;
    state.lastPaintPoint = point;
    applyPaint(state, point, point);
    refreshMap(state, elements);
  };

  elements.editorCanvas.addEventListener('pointerdown', (event) => {
    elements.editorCanvas.setPointerCapture(event.pointerId);
    beginEditorStroke(event);
  });

  elements.editorCanvas.addEventListener('pointermove', (event) => {
    const point = pointOnCanvas(event, elements.editorCanvas, state.terrainMap);
    state.pointer = point;
    if (!state.painterDown) return;
    applyPaint(state, point, state.lastPaintPoint);
    state.lastPaintPoint = point;
    refreshMap(state, elements);
  });

  const endStroke = () => {
    state.painterDown = false;
    state.lastPaintPoint = null;
  };
  elements.editorCanvas.addEventListener('pointerup', endStroke);
  elements.editorCanvas.addEventListener('pointerleave', () => {
    state.pointer = null;
    endStroke();
  });

  elements.battleCanvas.addEventListener('pointerdown', (event) => {
    if (state.battleState) return;
    const point = pointOnCanvas(event, elements.battleCanvas, state.terrainMap);
    for (const team of TEAM_ORDER) {
      const spawn = state.terrainMap.spawns[team];
      if (!spawn) continue;
      if (Math.hypot(spawn.x - point.x, spawn.y - point.y) < 10) {
        state.draggingSpawn = team;
        elements.battleCanvas.setPointerCapture(event.pointerId);
        break;
      }
    }
  });

  elements.battleCanvas.addEventListener('pointermove', (event) => {
    if (!state.draggingSpawn || state.battleState) return;
    const point = pointOnCanvas(event, elements.battleCanvas, state.terrainMap);
    const snapped = findNearestWaterCell(state.terrainMap, point.x, point.y);
    if (!snapped) return;
    state.terrainMap.spawns[state.draggingSpawn] = snapped;
    state.terrainMap = ensureSpawnPoints(state.terrainMap);
    setStatus(elements, state.terrainMap);
  });

  elements.battleCanvas.addEventListener('pointerup', () => {
    state.draggingSpawn = null;
  });

  function animationFrame(now) {
    const delta = state.lastFrameTime ? now - state.lastFrameTime : 16;
    state.lastFrameTime = now;

    if (state.running && state.battleState) {
      state.accumulator += delta;
      while (state.accumulator >= STEP_MS) {
        stepBattleState(state.battleState);
        state.accumulator -= STEP_MS;
        state.battleState.events.forEach((event) => {
          const line = composeChatterLine(event, state.battleState);
          appendChatter(state, line, state.battleState.turn);
        });
        if (state.battleState.events.length) {
          renderChatter(elements, state);
        }
        maybeFinalizeBattle(state, elements);
        if (!state.running) {
          elements.pauseBattleButton.textContent = 'Pause';
          break;
        }
      }
    }

    renderCanvases(state, elements);
    requestAnimationFrame(animationFrame);
  }

  renderChatter(elements, state);
  requestAnimationFrame(animationFrame);
  window.addEventListener('resize', () => invalidatePrint(state));

  return {
    getState: () => state,
    refresh: () => {
      state.terrainMap = ensureSpawnPoints(state.terrainMap);
      renderCanvases(state, elements);
    },
  };
}
