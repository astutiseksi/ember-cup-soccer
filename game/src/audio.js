// All sound is synthesised with WebAudio — no audio files, no network. The context
// is created on the first user gesture (a key or a click), so a silent page load in a
// headless browser never touches it. M mutes everything.
let context = null;
let muted = false;

function audio() {
  if (muted) return null;
  if (context === null) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
  }
  if (context.state === 'suspended') void context.resume();
  return context;
}

/** Arm the context from a gesture so the first whistle is not lost. */
export function unlockAudio() {
  audio();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

/** A short filtered thump for a kick, a pass or a tackle. */
export function playKick(hard) {
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(hard ? 150 : 110, now);
  osc.frequency.exponentialRampToValueAtTime(45, now + 0.12);
  gain.gain.setValueAtTime(hard ? 0.5 : 0.3, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.16);
}

/** A referee whistle: one blast, or two short blasts for full time. */
export function playWhistle(doubleBlast) {
  const ctx = audio();
  if (!ctx) return;
  const blasts = doubleBlast ? [0, 0.28] : [0];
  for (const delay of blasts) {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const tremolo = ctx.createOscillator();
    const tremoloGain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 2350;
    tremolo.frequency.value = 32;
    tremoloGain.gain.value = 0.35;
    tremolo.connect(tremoloGain).connect(gain.gain);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.03);
    gain.gain.setValueAtTime(0.12, now + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
    tremolo.start(now);
    tremolo.stop(now + 0.3);
  }
}

/** Crowd noise: filtered white noise swelling up, then fading. */
export function playCheer() {
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const length = Math.floor(ctx.sampleRate * 1.6);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  filter.Q.value = 0.6;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.32, now + 0.25);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(now);
}

/** A little two-note horn that rides over a goal cheer. */
export function playGoalHorn() {
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const [frequency, delay] of [[392, 0], [523.25, 0.18]]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, now + delay);
    gain.gain.exponentialRampToValueAtTime(0.1, now + delay + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.5);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + 0.55);
  }
}

/** A soft click for menu keys. */
export function playClick() {
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = 660;
  gain.gain.setValueAtTime(0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.08);
}
