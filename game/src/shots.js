// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by an autopilot
// that drives the home team the way a player would — chase the ball, pass when
// pressed, shoot when in range — so the frame is what a real match looks like
// and the same seed always gives the same frame.
import { EVENT_OVER, SCREEN_GOAL, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './config.js';
import { makeWorld, resetKickoff, stepWorld } from './world.js';
import { HOME } from './config.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 47;
const END_LIMIT_SECONDS = 220;
const SAMPLE = 1 / 60;

/** The autopilot's control for one step: move toward the ball, pass if pressed, shoot if close. */
function autopilot(world) {
  const driver = world.controlled;
  const ball = world.ball;
  if (!driver) return { move: [0, 0], sprint: false, pass: false, shoot: false };
  const dx = ball.x - driver.x;
  const dy = ball.y - driver.y;
  const length = Math.hypot(dx, dy) || 1;
  const move = [dx / length, dy / length];
  let pass = false;
  let shoot = false;
  if (ball.owner === driver) {
    const goalX = world.ball.owner.team.attack === 1 ? 1050 : 0;
    const goalDistance = Math.hypot(goalX - driver.x, 340 - driver.y);
    const nearestFoe = Math.min(
      ...world.players
        .filter((p) => p.team !== driver.team)
        .map((p) => Math.hypot(p.x - driver.x, p.y - driver.y)),
    );
    if (goalDistance < 320) shoot = true;
    else if (nearestFoe < 52) pass = true;
  }
  return { move, sprint: true, pass, shoot };
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title screen over a kickoff just taken. play: mid-match, around the
 * 47-second mark. end: the full-time screen after a whole match.
 */
export function stageShot(name, world) {
  const fresh = makeWorld(world.seed);
  world.time = fresh.time;
  world.clock = fresh.clock;
  world.scoreHome = 0;
  world.scoreAway = 0;
  world.screen = SCREEN_PLAY;
  world.goalTimer = 0;
  world.lastScorer = null;
  world.goalFlash = 0;
  world.players = fresh.players;
  world.ball = fresh.ball;
  world.controlled = fresh.controlled;
  world.kickoffTeam = fresh.kickoffTeam;
  world.shotsHome = 0;
  world.shotsAway = 0;
  resetKickoff(world, HOME);

  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / SAMPLE; i += 1) {
      stepWorld(world, SAMPLE, autopilot(world));
      if (world.screen === SCREEN_GOAL) break;
    }
    world.screen = SCREEN_TITLE;
    return SCREEN_TITLE;
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let i = 0; i < limit / SAMPLE; i += 1) {
    const events = stepWorld(world, SAMPLE, autopilot(world));
    if (events & EVENT_OVER) break;
    if (world.screen === SCREEN_OVER) break;
  }
  if (world.screen === SCREEN_GOAL) {
    // Let the celebration finish so the end shot shows the table, not a banner.
    for (let i = 0; i < 4 / SAMPLE; i += 1) stepWorld(world, SAMPLE, { move: [0, 0] });
  }
  if (name === 'end' && world.screen !== SCREEN_OVER) {
    // The clock always ends the match; this is only a guard for a stuck ball.
    world.screen = SCREEN_OVER;
  }
  return world.screen === SCREEN_OVER ? SCREEN_OVER : SCREEN_PLAY;
}
