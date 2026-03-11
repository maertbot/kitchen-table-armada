import test from 'node:test';
import assert from 'node:assert/strict';

import { TEAMS } from '../src/lib/constants.js';
import { generateSampleMap, validateBattleMap } from '../src/lib/map.js';
import { createBattleState, stepBattleState } from '../src/lib/simulation-core.js';

test('one hundred twenty turns execute without invalid ship state', () => {
  const map = generateSampleMap(91);
  const validation = validateBattleMap(map);
  assert.equal(validation.valid, true, validation.reason ?? 'map should validate');

  const state = createBattleState(
    map,
    {
      [TEAMS.BLUE]: { doctrine: 'aggressive', count: 5 },
      [TEAMS.GOLD]: { doctrine: 'cautious', count: 5 },
    },
    { seed: 42 },
  );

  for (let turn = 0; turn < 120; turn += 1) {
    stepBattleState(state);
    for (const ship of state.ships) {
      assert.equal(Number.isFinite(ship.x), true, `ship ${ship.id} x became invalid`);
      assert.equal(Number.isFinite(ship.y), true, `ship ${ship.id} y became invalid`);
      assert.equal(Number.isFinite(ship.heading), true, `ship ${ship.id} heading became invalid`);
      assert.equal(ship.hull >= 0, true, `ship ${ship.id} hull below zero`);
      assert.equal(ship.morale >= 0, true, `ship ${ship.id} morale below zero`);
    }
  }

  assert.equal(state.history.length >= 121, true);
});
