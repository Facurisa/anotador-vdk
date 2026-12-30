// Música del recap: tema electrónico propio, generado en el momento con Web
// Audio. No usa archivos ni canciones ajenas, así que anda sin internet.
// Arranca con colchón y arpegio, y a los 4 compases entra la batería.
let ctx = null; let salida = null; let eco = null; let bajo = null; let reloj = null; let paso = 0; let proximo = 0; let ruido = null;

const TEMPO = 108;
const SEMI = 60 / TEMPO / 4;
const INTRO = 64; // semicorcheas antes de que entre la batería
// Un acorde por compase: [bajo, notas] en números MIDI.
const ACORDES = [[41, [60, 65, 69, 72]], [45, [60, 64, 69, 76]], [43, [59, 62, 67, 74]], [40, [59, 64, 67, 71]]];
const ARPEGIO = [0, 2, 1, 3, 2, 1, 3, 2];
const MELODIA = { 0: 81, 6: 79, 12: 76, 16: 77, 24: 76, 28: 72, 32: 74, 38: 76, 44: 79, 48: 76, 56: 71, 60: 74 };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

function nota(m, t, dur, vol, tipo, destino, ataque = 0.005, desafinar = 0) {
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = tipo; o.frequency.value = hz(m); o.detune.value = desafinar;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + ataque);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(destino); o.start(t); o.stop(t + dur + 0.03);
}

function bombo(t) {
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
  g.gain.setValueAtTime(0.75, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
  o.connect(g).connect(salida); o.start(t); o.stop(t + 0.3);
}

function golpe(t, tipo, frec, vol, dur, conEco) {
  const s = ctx.createBufferSource(); s.buffer = ruido;
  const f = ctx.createBiquadFilter(); f.type = tipo; f.frequency.value = frec;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g); g.connect(salida); if (conEco) g.connect(eco);
  s.start(t); s.stop(t + dur);
}

function tocar(n, t) {
  const s = n % 16; const [raiz, notas] = ACORDES[Math.floor(n / 16) % 4];
  const bateria = n >= INTRO;
  if (s === 0) notas.slice(0, 3).forEach((m) => [-9, 9].forEach((d) => nota(m, t, SEMI * 17, 0.035, 'sawtooth', bajo, 0.25, d))); // colchón
  if (s % 2 === 0) nota(notas[ARPEGIO[s / 2]] + 12, t, 0.22, 0.075, 'square', eco);
  if (bateria) {
    if (s % 4 === 0) bombo(t); else nota(raiz, t, 0.16, 0.26, 'sawtooth', bajo); // el bajo le deja lugar al bombo
    if (s % 8 === 4) { golpe(t, 'bandpass', 1700, 0.5, 0.2, true); nota(55, t, 0.12, 0.18, 'triangle', salida); }
    if (s % 4 === 2) golpe(t, 'highpass', 7500, 0.16, 0.06);
  } else if (n >= INTRO - 16 && s >= 8) golpe(t, 'bandpass', 900 + s * 160, 0.05 + s * 0.015, 0.09); // redoble antes de entrar
  const m = n >= INTRO * 2 && MELODIA[n % 64];
  if (m) [-6, 6].forEach((d) => nota(m, t, 0.75, 0.06, 'sawtooth', eco, 0.02, d));
}

function agendar() {
  while (proximo < ctx.currentTime + 0.25) { tocar(paso, proximo); proximo += SEMI; paso += 1; }
}

function armarMesa() {
  salida = ctx.createGain();
  const comp = ctx.createDynamicsCompressor(); salida.connect(comp).connect(ctx.destination);
  bajo = ctx.createBiquadFilter(); bajo.type = 'lowpass'; bajo.frequency.value = 950; bajo.Q.value = 2; bajo.connect(salida);
  eco = ctx.createGain(); const demora = ctx.createDelay(1); const vuelta = ctx.createGain(); const suave = ctx.createBiquadFilter();
  demora.delayTime.value = SEMI * 3; vuelta.gain.value = 0.42; suave.type = 'lowpass'; suave.frequency.value = 3200;
  eco.connect(suave); suave.connect(salida); suave.connect(demora); demora.connect(vuelta); vuelta.connect(demora); vuelta.connect(salida);
  ruido = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate);
  const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

// Hay que llamarla desde un toque: los celulares no dejan arrancar sonido solos.
export function iniciar() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio || reloj) return;
  // En iPhone, sin esto el sonido se calla cuando el teléfono está en silencio.
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* no-op */ }
  if (!ctx) { ctx = new Audio(); armarMesa(); }
  ctx.resume();
  salida.gain.cancelScheduledValues(ctx.currentTime);
  salida.gain.setValueAtTime(0.7, ctx.currentTime);
  proximo = ctx.currentTime + 0.08;
  reloj = setInterval(agendar, 60);
}

export function detener() {
  if (!reloj) return;
  clearInterval(reloj); reloj = null;
  salida.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
}

// Corta y deja el tema listo para arrancar de cero la próxima vez.
export function cerrar() { detener(); paso = 0; }
