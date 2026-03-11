export const MAP_WIDTH = 240;
export const MAP_HEIGHT = 160;
export const DEFAULT_EDITOR_TOOL = 'land';

export const CELL_TYPES = {
  WATER: 0,
  LAND: 1,
  HAZARD: 2,
};

export const TOOLS = {
  LAND: 'land',
  HAZARD: 'hazard',
  ERASE: 'erase',
  ISLAND: 'island',
  SPAWN_BLUE: 'spawn-blue',
  SPAWN_GOLD: 'spawn-gold',
};

export const TEAMS = {
  BLUE: 'blue',
  GOLD: 'gold',
};

export const TEAM_ORDER = [TEAMS.BLUE, TEAMS.GOLD];

export const TEAM_STYLES = {
  [TEAMS.BLUE]: {
    label: 'Azure Squadron',
    hull: '#d8e4f2',
    accent: '#7db6dd',
    line: '#c6e7ff',
    glow: 'rgba(125, 182, 221, 0.35)',
  },
  [TEAMS.GOLD]: {
    label: 'Amber Squadron',
    hull: '#f6e6c2',
    accent: '#d49f5f',
    line: '#f9ce87',
    glow: 'rgba(212, 159, 95, 0.3)',
  },
};

export const DOCTRINES = {
  aggressive: {
    label: 'Aggressive',
    preferredRange: 38,
    flankWeight: 0.15,
    retreatWeight: 0.05,
    speedBias: 1.05,
    moraleBias: 1.05,
    broadsideBias: 1.2,
  },
  cautious: {
    label: 'Cautious',
    preferredRange: 56,
    flankWeight: 0.1,
    retreatWeight: 0.45,
    speedBias: 0.92,
    moraleBias: 1.12,
    broadsideBias: 0.9,
  },
  flanking: {
    label: 'Flanking',
    preferredRange: 46,
    flankWeight: 0.72,
    retreatWeight: 0.18,
    speedBias: 1,
    moraleBias: 1,
    broadsideBias: 1.02,
  },
};

export const MAX_SHIPS_PER_FLEET = 6;
export const MIN_SHIPS_PER_FLEET = 3;
