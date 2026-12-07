// Everything the eye sees, drawn on one canvas: the striped pitch, the marked
// areas, both goals with nets, the two teams in readable kits, the ball, the
// scoreboard and clock, the crowd around the ground, and the title, goal and
// full-time screens over the top.
import {
  AWAY, BALL_RADIUS, GOAL_DEPTH, GOAL_MOUTH, HOME, MATCH_SECONDS, PITCH,
  PLAYER_RADIUS, SCREEN_GOAL, SCREEN_OVER, SCREEN_TITLE, STAMINA_MAX, VIEW,
} from './config.js';
import { makeRandom } from './random.js';

const CROWD_COUNT = 420;

// The crowd never moves between frames except to jump: its seats are fixed at
// load from a fixed seed, so a screenshot is stable.
const crowd = [];
{
  const random = makeRandom(777);
  for (let i = 0; i < CROWD_COUNT; i += 1) {
    const side = Math.floor(random() * 4);
    let x;
    let y;
    if (side === 0) { x = random() * PITCH.width; y = -14 - random() * 26; }
    else if (side === 1) { x = random() * PITCH.width; y = PITCH.height + 14 + random() * 26; }
    else if (side === 2) { x = -14 - random() * 26; y = random() * PITCH.height; }
    else { x = PITCH.width + 14 + random() * 26; y = random() * PITCH.height; }
    crowd.push({
      x, y,
      color: ['#f4d35e', '#ee964b', '#f95738', '#8ecae6', '#e0fbfc', '#ff8fa3'][Math.floor(random() * 6)],
      phase: random() * Math.PI * 2,
      size: 3 + random() * 3,
    });
  }
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 10;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#3d9e4d' : '#379147';
    ctx.fillRect((PITCH.width / stripes) * i, 0, PITCH.width / stripes + 1, PITCH.height);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  // Touchlines and halfway line.
  ctx.strokeRect(1.5, 1.5, PITCH.width - 3, PITCH.height - 3);
  ctx.beginPath();
  ctx.moveTo(PITCH.width / 2, 0);
  ctx.lineTo(PITCH.width / 2, PITCH.height);
  ctx.stroke();
  // Centre circle and spot.
  ctx.beginPath();
  ctx.arc(PITCH.width / 2, PITCH.height / 2, 86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(PITCH.width / 2, PITCH.height / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes and penalty spots, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : PITCH.width;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(x0 === 0 ? 1.5 : PITCH.width - 176.5, PITCH.height / 2 - 178, 175, 356);
    ctx.strokeRect(x0 === 0 ? 1.5 : PITCH.width - 76.5, PITCH.height / 2 - 108, 75, 216);
    ctx.beginPath();
    ctx.arc(x0 + dir * 128, PITCH.height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    ctx.beginPath();
    ctx.arc(x0, 0, 18, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x0, PITCH.height, 18, side === 0 ? -Math.PI / 2 : Math.PI, side === 0 ? 0 : Math.PI * 1.5);
    ctx.stroke();
  }
}

function drawGoal(ctx, side) {
  const x0 = side === 0 ? 0 : PITCH.width;
  const dir = side === 0 ? -1 : 1;
  const top = PITCH.height / 2 - GOAL_MOUTH / 2;
  // Net, drawn as a faint mesh behind the posts.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(Math.min(x0, x0 + dir * GOAL_DEPTH), top, GOAL_DEPTH, GOAL_MOUTH);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let y = top + 12; y < top + GOAL_MOUTH; y += 12) {
    ctx.beginPath();
    ctx.moveTo(Math.min(x0, x0 + dir * GOAL_DEPTH), y);
    ctx.lineTo(Math.max(x0, x0 + dir * GOAL_DEPTH), y);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x0, top);
  ctx.lineTo(x0, top + GOAL_MOUTH);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x0, top);
  ctx.lineTo(x0 + dir * GOAL_DEPTH, top);
  ctx.moveTo(x0, top + GOAL_MOUTH);
  ctx.lineTo(x0 + dir * GOAL_DEPTH, top + GOAL_MOUTH);
  ctx.stroke();
}

function drawCrowd(ctx, excitement) {
  const now = performance.now() / 1000;
  for (const fan of crowd) {
    const jump = excitement > 0 ? Math.abs(Math.sin(now * 9 + fan.phase)) * 12 * excitement : 0;
    ctx.fillStyle = fan.color;
    ctx.beginPath();
    ctx.arc(fan.x, fan.y - jump, fan.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, player, isControlled, time) {
  const team = player.team;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(player.x + 3, player.y + PLAYER_RADIUS - 2, PLAYER_RADIUS - 2, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: shirt circle with trim ring, shorts arc below, head above.
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER_RADIUS - 1.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = team.shorts;
  ctx.beginPath();
  ctx.arc(player.x, player.y + 9, 9, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = team.skin;
  ctx.beginPath();
  ctx.arc(player.x, player.y - 7, 7.5, 0, Math.PI * 2);
  ctx.fill();
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, player.y + 2);
  // The controlled player gets a ring, a marker and a stamina bar.
  if (isControlled) {
    const pulse = 1 + Math.sin(time * 5) * 0.08;
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, (PLAYER_RADIUS + 7) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - PLAYER_RADIUS - 16);
    ctx.lineTo(player.x - 6, player.y - PLAYER_RADIUS - 26);
    ctx.lineTo(player.x + 6, player.y - PLAYER_RADIUS - 26);
    ctx.closePath();
    ctx.fill();
    const barWidth = 44;
    const ratio = player.stamina / STAMINA_MAX;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, player.x - barWidth / 2, player.y + PLAYER_RADIUS + 6, barWidth, 6, 3);
    ctx.fill();
    ctx.fillStyle = ratio > 0.35 ? '#7ee081' : '#ff6b6b';
    roundRect(ctx, player.x - barWidth / 2, player.y + PLAYER_RADIUS + 6, barWidth * ratio, 6, 3);
    ctx.fill();
  }
}

function drawBall(ctx, ball, time) {
  const speed = Math.hypot(ball.vx, ball.vy);
  const stretch = Math.min(1.35, 1 + speed / 2400);
  const angle = speed > 40 ? Math.atan2(ball.vy, ball.vx) : 0;
  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(3, 6, BALL_RADIUS, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(0, 0, BALL_RADIUS * stretch, BALL_RADIUS / stretch, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, 0, BALL_RADIUS * stretch, BALL_RADIUS / stretch, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Pentagon patches so the ball reads at speed.
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 + time * 0.4;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 7.5, Math.sin(a) * 7.5, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawScoreboard(ctx, world) {
  const width = 420;
  const height = 46;
  const x = (PITCH.width - width) / 2;
  const y = 12;
  ctx.fillStyle = 'rgba(10,16,12,0.82)';
  roundRect(ctx, x, y, width, height, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, width, height, 10);
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = HOME.shirt;
  ctx.textAlign = 'right';
  ctx.fillText(HOME.short, x + 92, y + height / 2 + 1);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`${world.scoreHome} – ${world.scoreAway}`, x + 168, y + height / 2 + 1);
  ctx.fillStyle = AWAY.shirt;
  ctx.textAlign = 'left';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText(AWAY.short, x + 244, y + height / 2 + 1);
  ctx.fillStyle = '#ffd166';
  ctx.textAlign = 'right';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(formatClock(world.clock), x + width - 18, y + height / 2 + 1);
}

function drawHint(ctx, world) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const line = world.ball.owner === world.controlled
    ? 'SPACE pass · X / click shoot · SHIFT sprint · M mute'
    : 'Arrows / WASD move · chase the ball — control switches to the nearest Fox';
  ctx.fillText(line, PITCH.width / 2, PITCH.height - 16);
}

function drawGoalBanner(ctx, world) {
  const alpha = Math.min(1, world.goalFlash + 0.35);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(10,16,12,0.72)';
  ctx.fillRect(0, PITCH.height / 2 - 74, PITCH.width, 148);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillStyle = world.lastScorer === 'home' ? '#ffd166' : '#9fd8ff';
  ctx.fillText('GOAL!', PITCH.width / 2, PITCH.height / 2 - 18);
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  const scorer = world.lastScorer === 'home' ? HOME.name : AWAY.name;
  ctx.fillText(`${scorer}  ${world.scoreHome} – ${world.scoreAway}`, PITCH.width / 2, PITCH.height / 2 + 34);
  ctx.restore();
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(8,14,10,0.66)';
  ctx.fillRect(0, 0, PITCH.width, PITCH.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillText('EMBER CUP', PITCH.width / 2, PITCH.height / 2 - 108);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('Ember Foxes  vs  Azure Herons', PITCH.width / 2, PITCH.height / 2 - 52);
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText('5-a-side arcade soccer · one 2-minute match · first to the final whistle wins', PITCH.width / 2, PITCH.height / 2 - 12);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD — move      SPACE — pass      X or click — shoot', PITCH.width / 2, PITCH.height / 2 + 34);
  ctx.fillText('SHIFT — sprint (stamina)      R — restart      M — mute', PITCH.width / 2, PITCH.height / 2 + 62);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 20px system-ui, sans-serif';
  const blink = Math.sin(performance.now() / 350) > 0 ? 1 : 0.25;
  ctx.globalAlpha = blink;
  ctx.fillText('Press any key to kick off', PITCH.width / 2, PITCH.height / 2 + 112);
  ctx.globalAlpha = 1;
  void world;
}

function drawFullTime(ctx, world) {
  ctx.fillStyle = 'rgba(8,14,10,0.72)';
  ctx.fillRect(0, 0, PITCH.width, PITCH.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const homeWon = world.scoreHome > world.scoreAway;
  const drawn = world.scoreHome === world.scoreAway;
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText('FULL TIME', PITCH.width / 2, PITCH.height / 2 - 96);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(`${HOME.short} ${world.scoreHome} – ${world.scoreAway} ${AWAY.short}`, PITCH.width / 2, PITCH.height / 2 - 30);
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = drawn ? '#ffffff' : homeWon ? '#ffd166' : '#9fd8ff';
  ctx.fillText(
    drawn ? 'A hard-fought draw.' : homeWon ? 'Ember Foxes take the cup!' : 'Azure Herons take the cup.',
    PITCH.width / 2,
    PITCH.height / 2 + 22,
  );
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(`Shots — Foxes ${world.shotsHome} · Herons ${world.shotsAway}`, PITCH.width / 2, PITCH.height / 2 + 60);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('Press R for a rematch', PITCH.width / 2, PITCH.height / 2 + 104);
}

/** Draw one frame of `world` into `ctx` at the view's own coordinates. */
export function drawWorld(ctx, world) {
  const time = world.time;
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  // The ground beyond the pitch: dark green stands for the crowd.
  ctx.fillStyle = '#1d5c2e';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.save();
  ctx.translate(VIEW.margin, VIEW.margin);
  drawCrowd(ctx, world.goalFlash);
  drawPitch(ctx);
  drawGoal(ctx, 0);
  drawGoal(ctx, 1);
  // Players, sorted so lower ones draw over higher ones.
  const players = [...world.players].sort((a, b) => a.y - b.y);
  for (const player of players) drawPlayer(ctx, player, player === world.controlled, time);
  drawBall(ctx, world.ball, time);
  drawScoreboard(ctx, world);
  if (world.screen === SCREEN_GOAL) drawGoalBanner(ctx, world);
  if (world.screen === SCREEN_TITLE) drawTitle(ctx, world);
  if (world.screen === SCREEN_OVER) drawFullTime(ctx, world);
  if (world.screen !== SCREEN_TITLE && world.screen !== SCREEN_OVER) drawHint(ctx, world);
  ctx.restore();
}

export { formatClock, MATCH_SECONDS, VIEW };
