import { TEAMS, TEAM_STYLES } from './constants.js';
import { pick } from './random.js';

const SURNAMES = [
  'Aubrey',
  'Harcourt',
  'Lawless',
  'Bramley',
  'Somerville',
  'Heneage',
  'Pryce',
  'Colville',
  'Mowbray',
  'Talbot',
  'Beresford',
  'Ashcombe',
];

const SHIP_NAMES = [
  'Resolute',
  'Cresset',
  'Mercy',
  'Tamarind',
  'Vigilant',
  'Foxglove',
  'Cygnet',
  'Halcyon',
  'Belvedere',
  'Sparrowhawk',
  'Arcadia',
  'Valorous',
];

const PERSONAS = {
  measured: {
    broadside: [
      'A sober broadside, if you please. There is no merit in haste.',
      'The fellow has exposed his beam. Let us answer in an orderly fashion.',
      'Very well. Run out and fire as the guns bear.',
    ],
    wind: [
      'The wind has backed a trifle. We shall wear ship and make the best of it.',
      'A shift to leeward, Mr. Hale. Handsomely now.',
    ],
    sinking: [
      'There goes another. Mark the position and stand on.',
      'A melancholy business, though a useful one.',
    ],
  },
  grave: {
    broadside: [
      'Signal from the flagship: engage the enemy more closely.',
      'There is nothing for it now but to close and be exact.',
      'We may as well let them have the larboard battery.',
    ],
    wind: [
      'The glass was right after all; the breeze has freshened and veered.',
      'The weather takes a sterner tone. Hold the line.',
    ],
    sinking: [
      'She has had enough of it. Keep station and leave the wreck to Providence.',
      'A hard end, but no unexpected one.',
    ],
  },
  dry: {
    broadside: [
      'If they insist upon presenting the target, civility requires a reply.',
      'That will do. One broadside ought to settle the argument for a minute or two.',
      'They are inconveniently near; let us correct it with powder.',
    ],
    wind: [
      'The wind has changed its mind, which is more than can be said for some captains.',
      'A fresh slant of wind. Inconvenient, but not novel.',
    ],
    sinking: [
      'Another mast over the side. Someone will write it up as gallantry.',
      'Down she goes. Save the signal books if they drift near.',
    ],
  },
};

export function createCaptain(rng, team, index) {
  const personaKeys = Object.keys(PERSONAS);
  return {
    name: `${team === TEAMS.BLUE ? 'Capt.' : 'Commodore'} ${pick(rng, SURNAMES)}`,
    shipName: `${team === TEAMS.BLUE ? 'HMS' : 'AAS'} ${SHIP_NAMES[index % SHIP_NAMES.length]}`,
    persona: pick(rng, personaKeys),
    accent: TEAM_STYLES[team].accent,
  };
}

function lineFor(eventType, persona, fallback) {
  const library = PERSONAS[persona]?.[eventType];
  return library?.[Math.floor(Math.random() * library.length)] ?? fallback;
}

export function composeChatterLine(event, battleState) {
  if (!event) return null;
  const ship = event.shipId
    ? battleState.ships.find((candidate) => candidate.id === event.shipId)
    : null;
  const captain = ship?.captain ?? battleState.ships.find((candidate) => candidate.team === TEAMS.BLUE)?.captain;

  if (!captain) return null;

  if (event.type === 'wind-shift') {
    return {
      shipId: ship?.id ?? null,
      speaker: captain.name,
      accent: captain.accent,
      text: lineFor('wind', captain.persona, 'The wind has shifted, and we must answer it.'),
    };
  }

  if (event.type === 'broadside') {
    return {
      shipId: ship?.id ?? null,
      speaker: captain.name,
      accent: captain.accent,
      text: lineFor('broadside', captain.persona, 'Fire as the guns bear.'),
    };
  }

  if (event.type === 'ship-sunk') {
    return {
      shipId: ship?.id ?? null,
      speaker: captain.name,
      accent: captain.accent,
      text: lineFor('sinking', captain.persona, 'She has had enough.'),
    };
  }

  if (event.type === 'opening') {
    return {
      shipId: ship?.id ?? null,
      speaker: captain.name,
      accent: captain.accent,
      text:
        ship?.team === TEAMS.BLUE
          ? 'We shall open the business with what composure we can muster.'
          : 'The fleet is formed. We may now discover what the morning intends.',
    };
  }

  return null;
}
