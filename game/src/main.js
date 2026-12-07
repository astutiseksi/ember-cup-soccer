// Ember Cup Soccer — boot and the frame loop. The canvas scales the 1050 x 680
// pitch to the window; the world steps at a fixed 1/60 s so the match plays the
// same on any machine. ?shot=start|play|end stages one frozen scene for a
// screenshot instead of starting the live game.
import { EVENT_GOAL, EVENT_KICK, EVENT_OVER, PITCH, SCREEN_OVER, SCREEN_TITLE, SEED, STEP } from './config.js';
import { makeWorld, resetMatch, stepWorld } from './world.js';
import { drawWorld, VIEW } from './render.js';
import { createInput } from './input.js';
import { playCheer, playClick, playGoalHorn, playKick, playWhistle, toggleMute, unlockAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number.parseInt(params.get('seed') || String(SEED), 10) || SEED;

const world = makeWorld(seed);
const input = createInput(canvas);

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  const width = Math.floor(VIEW.width * scale);
  const height = Math.floor(VIEW.height * scale);
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const s = canvas.width / VIEW.width;
  ctx.setTransform(s, 0, 0, s, 0, 0);
}

function announce() {
  status.textContent = `Ember Cup: Ember Foxes ${world.scoreHome}, Azure Herons ${world.scoreAway}, `
    + `${Math.ceil(world.clock)} seconds left.`;
}

function render() {
  fitCanvas();
  drawWorld(ctx, world);
}

if (shot) {
  // A staged screenshot: play the scene, draw it once, and hold it still.
  stageShot(shot, world);
  render();
  announce();
} else {
  world.screen = SCREEN_TITLE;
  render();
  let last = performance.now();
  let accumulator = 0;
  let titleShown = true;

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (input.takeMute()) {
      const muted = toggleMute();
      status.textContent = muted ? 'Sound muted.' : 'Sound on.';
    }
    if (titleShown) {
      if (input.takeAnyKey()) {
        titleShown = false;
        world.screen = 'play';
        unlockAudio();
        playWhistle(false);
        playClick();
        announce();
      }
      render();
      return;
    }
    if (world.screen === SCREEN_OVER) {
      if (input.takeRestart()) {
        resetMatch(world);
        titleShown = false;
        playWhistle(false);
        announce();
      }
      render();
      return;
    }
    accumulator += elapsed;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const control = {
        move: input.moveDirection(),
        sprint: input.sprintHeld(),
        pass: input.takePass(),
        shoot: input.takeShoot(),
        shootPoint: input.takeShootPoint(),
      };
      const events = stepWorld(world, STEP, control);
      if (events & EVENT_KICK) playKick(false);
      if (events & EVENT_GOAL) {
        playCheer();
        playGoalHorn();
        playWhistle(false);
        announce();
      }
      if (events & EVENT_OVER) {
        playWhistle(true);
        announce();
      }
    }
    render();
  }

  window.addEventListener('resize', render);
  requestAnimationFrame(frame);
}
