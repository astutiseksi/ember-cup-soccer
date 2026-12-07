// The match itself: players, ball, possession, goals and the clock. Everything here
// is pure numbers — no canvas, no audio — so the same world can be stepped by the
// live game, by the screenshot stager and by a headless test.
import {
  AWAY, BALL_RADIUS, DRIBBLE_SPEED, EVENT_GOAL, EVENT_KICK, EVENT_NONE, EVENT_OVER,
  FORMATION, GOAL_CELEBRATION_SECONDS, GOAL_DEPTH, GOAL_MOUTH, HOME,
  MATCH_SECONDS, NUMBERS, PASS_SPEED, PITCH, PLAYER_RADIUS, SCREEN_GOAL,
  SCREEN_OVER, SCREEN_PLAY, SHOT_SPEED, SPRINT_MULTIPLIER, STAMINA_DRAIN_PER_SECOND,
  STAMINA_MAX, STAMINA_REGEN_PER_SECOND, STEP, TACKLE_RADIUS, TRAP_RADIUS, VIEW,
} from './config.js';
import { makeRandom, range } from './random.js';

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a team's goal mouth sits: the line the other team attacks. */
export function goalLineX(team) {
  return team.attack === 1 ? PITCH.width : 0;
}

export function makePlayer(team, index) {
  const slot = FORMATION[index];
  const attackX = team.attack === 1 ? slot.x : 1 - slot.x;
  return {
    team,
    index,
    role: slot.role,
    number: NUMBERS[index],
    x: attackX * PITCH.width,
    y: slot.y * PITCH.height,
    vx: 0,
    vy: 0,
    homeX: attackX * PITCH.width,
    homeY: slot.y * PITCH.height,
    stamina: STAMINA_MAX,
    tackleTimer: 0,
    shotTimer: 0,
    speed: slot.role === 'FW' ? 252 : slot.role === 'GK' ? 218 : 238,
  };
}

export function makeWorld(seed) {
  const random = makeRandom(seed);
  const world = {
    random,
    seed,
    time: 0,
    clock: MATCH_SECONDS,
    scoreHome: 0,
    scoreAway: 0,
    screen: SCREEN_PLAY,
    goalTimer: 0,
    lastScorer: null, // 'home' | 'away' | null
    goalFlash: 0, // counts down from 1 after a goal, for the crowd and banner
    saveUntil: 0, // a keeper who just parried cannot parry again until this time
    players: [],
    ball: { x: PITCH.width / 2, y: PITCH.height / 2, vx: 0, vy: 0, owner: null, lastTouch: null },
    controlled: null, // the home player the human drives
    kickoffTeam: HOME,
    kickoffAt: 0, // the match time of the last kickoff: no tackles just yet
    shotsHome: 0,
    shotsAway: 0,
  };
  for (let i = 0; i < FORMATION.length; i += 1) {
    world.players.push(makePlayer(HOME, i));
    world.players.push(makePlayer(AWAY, i));
  }
  resetKickoff(world, HOME);
  return world;
}

/** Put everyone on their formation spots and give `team` the kickoff. */
export function resetKickoff(world, team) {
  for (const player of world.players) {
    player.x = player.homeX;
    player.y = player.homeY;
    player.vx = 0;
    player.vy = 0;
    player.tackleTimer = 0;
  }
  // The kickoff taker stands on the ball at the centre spot.
  const taker = world.players.find((p) => p.team === team && p.role === 'FW');
  taker.x = PITCH.width / 2 - team.attack * 26;
  taker.y = PITCH.height / 2;
  world.ball.x = PITCH.width / 2;
  world.ball.y = PITCH.height / 2;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.owner = taker;
  world.ball.lastTouch = taker;
  world.kickoffTeam = team;
  world.kickoffAt = world.time;
  world.controlled = team === HOME ? taker : nearestHomeOutfield(world);
}

/** The home outfield player nearest the ball — who the human drives. */
function nearestHomeOutfield(world) {
  let best = null;
  let bestDistance = Infinity;
  for (const player of world.players) {
    if (player.team !== HOME || player.role === 'GK') continue;
    const d = distance(player.x, player.y, world.ball.x, world.ball.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  return best;
}

function teamOf(player) {
  return player.team;
}

function opponentsOf(world, player) {
  return world.players.filter((p) => p.team !== player.team);
}

function teammatesOf(world, player) {
  return world.players.filter((p) => p.team === player.team && p !== player);
}

/** A pass target: the teammate furthest upfield who is also open. */
function choosePassTarget(world, passer) {
  const mates = teammatesOf(world, passer);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const forward = (mate.x - passer.x) * passer.team.attack;
    const open = Math.min(...opponentsOf(world, mate).map((o) => distance(mate.x, mate.y, o.x, o.y)));
    const score = forward * 1.4 + open * 0.9 + range(world.random, -14, 14);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function passBall(world, passer) {
  const target = choosePassTarget(world, passer);
  if (!target) return false;
  const dx = target.x - world.ball.x;
  const dy = target.y - world.ball.y;
  const length = Math.hypot(dx, dy) || 1;
  const lead = 0.35; // aim where the runner will be, not where they are
  const aimX = target.x + target.vx * lead;
  const aimY = target.y + target.vy * lead;
  const adx = aimX - world.ball.x;
  const ady = aimY - world.ball.y;
  const alength = Math.hypot(adx, ady) || 1;
  void dx; void dy; void length;
  world.ball.vx = (adx / alength) * PASS_SPEED;
  world.ball.vy = (ady / alength) * PASS_SPEED;
  world.ball.owner = null;
  world.ball.lastTouch = passer;
  return true;
}

function shootBall(world, shooter, aimPoint) {
  const goalX = goalLineX(shooter.team); // the goal this team attacks
  const goalY = PITCH.height / 2;
  let aimX = goalX;
  let aimY = goalY;
  if (aimPoint) {
    aimX = aimPoint.x;
    aimY = aimPoint.y;
  } else {
    // Aim at a corner of the mouth, away from the keeper.
    const keeper = world.players.find((p) => p.team !== shooter.team && p.role === 'GK');
    const farPost = keeper.y > PITCH.height / 2 ? -1 : 1;
    aimY = goalY + farPost * (GOAL_MOUTH / 2 - 26) + range(world.random, -18, 18);
    aimX = goalX;
  }
  const dx = aimX - world.ball.x;
  const dy = aimY - world.ball.y;
  const length = Math.hypot(dx, dy) || 1;
  const speed = SHOT_SPEED * (aimPoint ? 0.92 : 1);
  world.ball.vx = (dx / length) * speed;
  world.ball.vy = (dy / length) * speed;
  world.ball.owner = null;
  world.ball.lastTouch = shooter;
  if (shooter.team === HOME) world.shotsHome += 1;
  else world.shotsAway += 1;
  return true;
}

/** Drive one player toward a point at up to `speed`, with simple separation. */
function movePlayerToward(world, player, tx, ty, speed, dt) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const length = Math.hypot(dx, dy);
  if (length < 4) {
    player.vx = 0;
    player.vy = 0;
    return;
  }
  player.vx = (dx / length) * speed;
  player.vy = (dy / length) * speed;
  player.x = clamp(player.x + player.vx * dt, PLAYER_RADIUS, PITCH.width - PLAYER_RADIUS);
  player.y = clamp(player.y + player.vy * dt, PLAYER_RADIUS, PITCH.height - PLAYER_RADIUS);
}

/** Where a player should stand when their team does not have the ball. */
function defensiveTarget(world, player) {
  const ball = world.ball;
  if (player.role === 'GK') {
    const goalX = player.team.attack === 1 ? 0 : PITCH.width;
    return {
      x: goalX + (player.team.attack === 1 ? 34 : -34),
      y: clamp(ball.y, PITCH.height / 2 - 90, PITCH.height / 2 + 90),
    };
  }
  // Press the carrier when close, otherwise hold a goal-side line.
  const carrier = ball.owner;
  if (carrier && carrier.team !== player.team) {
    const d = distance(player.x, player.y, carrier.x, carrier.y);
    const nearest = opponentsOf(world, carrier)
      .filter((o) => o.role !== 'GK')
      .sort((a, b) => distance(a.x, a.y, carrier.x, carrier.y) - distance(b.x, b.y, carrier.x, carrier.y))[0];
    if (nearest === player || d < 170) {
      return { x: carrier.x, y: carrier.y };
    }
  }
  const goalX = player.team.attack === 1 ? 0 : PITCH.width;
  const pull = 0.55;
  return {
    x: player.homeX + (ball.x - player.homeX) * pull * 0.45 + (goalX - player.homeX) * 0.08,
    y: player.homeY + (ball.y - player.homeY) * 0.35,
  };
}

/** Where a player should stand when their team has the ball. */
function attackingTarget(world, player) {
  const ball = world.ball;
  if (player.role === 'GK') {
    const goalX = player.team.attack === 1 ? 0 : PITCH.width;
    return {
      x: goalX + (player.team.attack === 1 ? 60 : -60),
      y: PITCH.height / 2 + (ball.y - PITCH.height / 2) * 0.25,
    };
  }
  const carrier = ball.owner;
  if (carrier === player) return { x: player.x, y: player.y };
  // Spread out ahead of the ball and offer a lane.
  const forward = player.team.attack;
  const spread = player.index % 2 === 0 ? 1 : -1;
  return {
    x: clamp(ball.x + forward * (90 + player.index * 46), 60, PITCH.width - 60),
    y: clamp(ball.y + spread * (110 + player.index * 26), 70, PITCH.height - 70),
  };
}

/** One AI brain tick for a player the human is not driving. */
function aiStep(world, player, dt) {
  const ball = world.ball;
  // A keeper dives at a shot heading for their goal.
  if (player.role === 'GK' && ball.owner === null && Math.hypot(ball.vx, ball.vy) > 300) {
    const ownLineX = player.team.attack === 1 ? 0 : PITCH.width;
    const towardGoal = player.team.attack === 1 ? ball.vx < 0 : ball.vx > 0;
    if (towardGoal && Math.abs(ball.x - ownLineX) < 300) {
      movePlayerToward(world, player, ball.x, ball.y, 400, dt);
      return EVENT_NONE;
    }
  }
  const hasBall = ball.owner !== null && ball.owner.team === player.team;
  if (ball.owner === player) {
    // With the ball: dribble upfield, pass when pressed, shoot when in range.
    const goalX = goalLineX(player.team);
    const goalDistance = distance(player.x, player.y, goalX, PITCH.height / 2);
    const presser = opponentsOf(world, player)
      .sort((a, b) => distance(a.x, a.y, player.x, player.y) - distance(b.x, b.y, player.x, player.y))[0];
    const pressed = presser && distance(presser.x, presser.y, player.x, player.y) < 58;
    player.shotTimer = Math.max(0, player.shotTimer - dt);
    if (player.role !== 'GK' && player.shotTimer <= 0 && goalDistance < 380 && world.random() < 0.05) {
      shootBall(world, player, null);
      return EVENT_KICK;
    }
    if (pressed && world.random() < 0.03) {
      passBall(world, player);
      return EVENT_KICK;
    }
    // Dribble upfield, veering around the nearest defender instead of running
    // straight into them.
    const nearestFoe = opponentsOf(world, player)
      .sort((a, b) => distance(a.x, a.y, player.x, player.y) - distance(b.x, b.y, player.x, player.y))[0];
    const foeDistance = nearestFoe ? distance(nearestFoe.x, nearestFoe.y, player.x, player.y) : Infinity;
    let targetY = PITCH.height / 2 + (player.index % 2 === 0 ? -70 : 70);
    if (nearestFoe && foeDistance < 90) {
      const dodge = nearestFoe.y > player.y ? -1 : 1;
      targetY = clamp(player.y + dodge * 130, 60, PITCH.height - 60);
    }
    const targetX = goalX;
    movePlayerToward(world, player, targetX, targetY, player.speed * 0.82, dt);
    return EVENT_NONE;
  }
  if (ball.owner === null) {
    // Loose ball: the nearest two of each team chase it, the rest hold shape.
    const chasers = world.players
      .filter((p) => p.team === player.team && p.role !== 'GK')
      .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y));
    if (chasers[0] === player || chasers[1] === player) {
      movePlayerToward(world, player, ball.x, ball.y, player.speed, dt);
      return EVENT_NONE;
    }
  }
  const target = hasBall ? attackingTarget(world, player) : defensiveTarget(world, player);
  movePlayerToward(world, player, target.x, target.y, player.speed * 0.78, dt);
  return EVENT_NONE;
}

/** A defender glued to the carrier pokes the ball loose. */
function tackleStep(world, dt) {
  const carrier = world.ball.owner;
  if (!carrier) return EVENT_NONE;
  // Right after a kickoff the taker gets a moment to play out.
  if (world.time - world.kickoffAt < 1.5) return EVENT_NONE;
  for (const defender of opponentsOf(world, carrier)) {
    if (defender.role === 'GK') continue;
    const d = distance(defender.x, defender.y, carrier.x, carrier.y);
    if (d < TACKLE_RADIUS) {
      defender.tackleTimer += dt;
      if (defender.tackleTimer > 0.8) {
        defender.tackleTimer = 0;
        const angle = Math.atan2(carrier.y - defender.y, carrier.x - defender.x) + range(world.random, -0.7, 0.7);
        world.ball.vx = Math.cos(angle) * 320;
        world.ball.vy = Math.sin(angle) * 320;
        world.ball.owner = null;
        return EVENT_KICK;
      }
    } else {
      defender.tackleTimer = Math.max(0, defender.tackleTimer - dt);
    }
  }
  return EVENT_NONE;
}

function goalScored(world, scoringTeam) {
  if (scoringTeam === HOME) {
    world.scoreHome += 1;
    world.lastScorer = 'home';
  } else {
    world.scoreAway += 1;
    world.lastScorer = 'away';
  }
  world.screen = SCREEN_GOAL;
  world.goalTimer = GOAL_CELEBRATION_SECONDS;
  world.goalFlash = 1;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.owner = null;
  return EVENT_GOAL;
}

function ballStep(world, dt) {
  const ball = world.ball;
  if (ball.owner) {
    // Dribble: the ball rides a step ahead of its owner.
    const owner = ball.owner;
    const facing = owner.vx !== 0 || owner.vy !== 0
      ? Math.atan2(owner.vy, owner.vx)
      : (owner.team.attack === 1 ? 0 : Math.PI);
    ball.x = owner.x + Math.cos(facing) * (PLAYER_RADIUS + BALL_RADIUS - 2);
    ball.y = owner.y + Math.sin(facing) * (PLAYER_RADIUS + BALL_RADIUS - 2);
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    return EVENT_NONE;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const friction = Math.pow(0.42, dt); // the ball slows on grass
  ball.vx *= friction;
  ball.vy *= friction;
  if (Math.hypot(ball.vx, ball.vy) < 12) {
    ball.vx = 0;
    ball.vy = 0;
  }
  // A keeper who gets a glove to a shot parries it back into play.
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  if (ballSpeed > 300 && world.time > world.saveUntil) {
    for (const keeper of world.players.filter((p) => p.role === 'GK')) {
      const ownLineX = keeper.team.attack === 1 ? 0 : PITCH.width;
      const towardGoal = keeper.team.attack === 1 ? ball.vx < 0 : ball.vx > 0;
      const nearLine = Math.abs(ball.x - ownLineX) < 150;
      if (towardGoal && nearLine && distance(keeper.x, keeper.y, ball.x, ball.y) < 42) {
        const away = keeper.team.attack === 1 ? 1 : -1;
        ball.vx = away * 480;
        ball.vy = range(world.random, -260, 260);
        ball.lastTouch = keeper;
        world.saveUntil = world.time + 0.8;
        return EVENT_KICK;
      }
    }
  }
  // Top and bottom touchlines always bounce.
  if (ball.y < BALL_RADIUS) {
    ball.y = BALL_RADIUS;
    ball.vy = Math.abs(ball.vy);
  }
  if (ball.y > PITCH.height - BALL_RADIUS) {
    ball.y = PITCH.height - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy);
  }
  // Goal lines: inside the mouth a crossing of the line is a goal, outside it a bounce.
  const mouthTop = PITCH.height / 2 - GOAL_MOUTH / 2;
  const mouthBottom = PITCH.height / 2 + GOAL_MOUTH / 2;
  const inMouth = ball.y > mouthTop && ball.y < mouthBottom;
  if (ball.x < 0) {
    if (inMouth && ball.vx < 0) return goalScored(world, AWAY);
    ball.x = BALL_RADIUS;
    ball.vx = Math.abs(ball.vx);
  }
  if (ball.x > PITCH.width) {
    if (inMouth && ball.vx > 0) return goalScored(world, HOME);
    ball.x = PITCH.width - BALL_RADIUS;
    ball.vx = -Math.abs(ball.vx);
  }
  // A slow loose ball near a player is trapped.
  if (Math.hypot(ball.vx, ball.vy) < 560) {
    let best = null;
    let bestDistance = TRAP_RADIUS;
    for (const player of world.players) {
      const d = distance(player.x, player.y, ball.x, ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = player;
      }
    }
    if (best) {
      ball.owner = best;
      ball.lastTouch = best;
      best.shotTimer = 0.6; // a fresh trap needs a touch before a shot
      ball.vx = 0;
      ball.vy = 0;
    }
  }
  return EVENT_NONE;
}

/**
 * Advance the match by `dt` seconds. `control` is what the human asked for this
 * step: { move: [x, y], sprint, pass, shoot, shootPoint } — all optional.
 * Returns an event bitmask (EVENT_GOAL, EVENT_OVER, EVENT_KICK).
 */
export function stepWorld(world, dt, control) {
  let events = EVENT_NONE;
  if (world.screen === SCREEN_OVER) return events;
  if (world.screen === SCREEN_GOAL) {
    world.goalTimer -= dt;
    world.goalFlash = Math.max(0, world.goalFlash - dt * 0.5);
    if (world.goalTimer <= 0) {
      const conceding = world.lastScorer === 'home' ? AWAY : HOME;
      resetKickoff(world, conceding);
      world.screen = SCREEN_PLAY;
    }
    return events;
  }

  world.time += dt;
  world.clock = Math.max(0, MATCH_SECONDS - world.time);
  if (world.clock <= 0) {
    world.screen = SCREEN_OVER;
    world.ball.vx = 0;
    world.ball.vy = 0;
    return EVENT_OVER;
  }

  const controlled = world.controlled;
  // The human drives the home player nearest the ball; control follows possession.
  if (!world.ball.owner || world.ball.owner.team !== HOME) {
    const next = nearestHomeOutfield(world);
    if (next !== controlled) world.controlled = next;
  } else if (world.ball.owner.team === HOME && world.ball.owner.role !== 'GK') {
    world.controlled = world.ball.owner;
  }

  const driver = world.controlled;
  if (driver) {
    const [mx, my] = (control && control.move) || [0, 0];
    const sprinting = Boolean(control && control.sprint) && driver.stamina > 1 && (mx !== 0 || my !== 0);
    const speed = driver.speed * (world.ball.owner === driver ? 0.92 : 1) * (sprinting ? SPRINT_MULTIPLIER : 1);
    driver.vx = mx * speed;
    driver.vy = my * speed;
    driver.x = clamp(driver.x + driver.vx * dt, PLAYER_RADIUS, PITCH.width - PLAYER_RADIUS);
    driver.y = clamp(driver.y + driver.vy * dt, PLAYER_RADIUS, PITCH.height - PLAYER_RADIUS);
    if (sprinting) driver.stamina = Math.max(0, driver.stamina - STAMINA_DRAIN_PER_SECOND * dt);
    else driver.stamina = Math.min(STAMINA_MAX, driver.stamina + STAMINA_REGEN_PER_SECOND * dt);
    if (control && world.ball.owner === driver) {
      if (control.pass) {
        if (passBall(world, driver)) events |= EVENT_KICK;
      } else if (control.shoot) {
        let aim = null;
        if (control.shootPoint) {
          // The click is a fraction of the canvas; convert it to pitch coordinates.
          aim = {
            x: control.shootPoint.fx * VIEW.width - VIEW.margin,
            y: control.shootPoint.fy * VIEW.height - VIEW.margin,
          };
        }
        if (shootBall(world, driver, aim)) events |= EVENT_KICK;
      }
    }
  }

  for (const player of world.players) {
    if (player === driver) continue;
    if (player !== driver) {
      player.stamina = Math.min(STAMINA_MAX, player.stamina + STAMINA_REGEN_PER_SECOND * dt);
    }
    events |= aiStep(world, player, dt);
  }
  events |= tackleStep(world, dt);
  events |= ballStep(world, dt);

  // Keep players from standing on top of each other.
  for (let i = 0; i < world.players.length; i += 1) {
    for (let j = i + 1; j < world.players.length; j += 1) {
      const a = world.players[i];
      const b = world.players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_RADIUS * 2 - 4;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
  return events;
}

/** Start a fresh match from the title screen. */
export function resetMatch(world) {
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
}
