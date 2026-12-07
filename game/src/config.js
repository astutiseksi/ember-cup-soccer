// Ember Cup Soccer — the numbers every other file agrees on.
// A 5-a-side arcade match on a 1050 x 680 pitch: Ember Foxes (home, red, attack right)
// against Azure Herons (away, blue, attack left). One period of two minutes.
export const STEP = 1 / 60;
export const SEED = 20261207;
export const MATCH_SECONDS = 120;
export const GOAL_CELEBRATION_SECONDS = 2.6;

export const PITCH = { width: 1050, height: 680 };
// The canvas shows the pitch plus a 48 px stand around it, where the crowd sits.
export const VIEW = { width: PITCH.width + 96, height: PITCH.height + 96, margin: 48 };
export const GOAL_MOUTH = 190; // height of the opening in the goal line
export const GOAL_DEPTH = 18; // how far the net sticks out past the line
export const BALL_RADIUS = 11;
export const PLAYER_RADIUS = 17;
export const TRAP_RADIUS = 36; // a loose ball this close to a player is trapped
export const TACKLE_RADIUS = 26;
export const PASS_SPEED = 540;
export const SHOT_SPEED = 880;
export const DRIBBLE_SPEED = 235;
export const SPRINT_MULTIPLIER = 1.45;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN_PER_SECOND = 34;
export const STAMINA_REGEN_PER_SECOND = 16;

export const HOME = {
  name: 'Ember Foxes',
  short: 'EMB',
  shirt: '#e2483d',
  trim: '#ffd166',
  shorts: '#7a1d18',
  skin: '#f2c09a',
  attack: 1, // attacks the right-hand goal
};
export const AWAY = {
  name: 'Azure Herons',
  short: 'AZU',
  shirt: '#2f6fd0',
  trim: '#9fd8ff',
  shorts: '#173a6e',
  skin: '#e8b98d',
  attack: -1, // attacks the left-hand goal
};

// Formation anchors as fractions of the pitch, from each team's own goal.
// Roles: GK stays home, DF holds a line, MF links, FW hunts the box.
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.26 },
  { role: 'DF', x: 0.24, y: 0.74 },
  { role: 'MF', x: 0.48, y: 0.5 },
  { role: 'FW', x: 0.68, y: 0.5 },
];
export const NUMBERS = [1, 4, 5, 8, 9];

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_OVER = 'over';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;
export const EVENT_KICK = 4;
