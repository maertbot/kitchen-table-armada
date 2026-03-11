import test from 'node:test';
import assert from 'node:assert/strict';

import { CELL_TYPES } from '../src/lib/constants.js';
import { generateSampleMap, parseImageDataToTerrainMap, validateBattleMap } from '../src/lib/map.js';

function terrainMapToSketchImage(map) {
  const data = new Uint8ClampedArray(map.width * map.height * 4);

  for (let index = 0; index < map.cells.length; index += 1) {
    const cell = map.cells[index];
    const offset = index * 4;
    const value =
      cell === CELL_TYPES.LAND ? 18 : cell === CELL_TYPES.HAZARD ? 72 : 246;
    data[offset] = value;
    data[offset + 1] = value;
    data[offset + 2] = value;
    data[offset + 3] = 255;
  }

  return { data, width: map.width, height: map.height };
}

test('ten generated sketch maps parse into valid navigable maps', () => {
  for (let seed = 1; seed <= 10; seed += 1) {
    const source = generateSampleMap(seed * 17);
    const imageData = terrainMapToSketchImage(source);
    const parsed = parseImageDataToTerrainMap(imageData, {
      darkThreshold: 180,
      edgeThreshold: 48,
      dilation: 1,
    });
    const validation = validateBattleMap(parsed);
    assert.equal(
      validation.valid,
      true,
      `seed ${seed} should parse cleanly, got: ${validation.reason ?? 'ok'}`,
    );
  }
});
