// Recap anual de truco, estilo "historias": primero los datos del grupo (iguales
// para todos), después cada uno elige su nombre y ve los suyos.
import * as ui from './ui.js';
import * as nube from './nube.js';
import * as musica from './recap-musica.js';
import { storage } from './storage.js';
import { compartirCanvas } from './historial.js';
import { calcularRecap, anioDelRecap } from './recap-datos.js';

const DURACION = 7000; // ms que dura cada pantalla antes de pasar sola

let datos = null; let laminas = []; let actual = 0; let persona = null;
let raiz = null; let conMusica = true; let restante = DURACION; let ultimo = 0; let pausado = false; let cuadro = null;

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lista = (n) => (n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}`);
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const veces = (n) => plural(n, 'vez', 'veces');
const fechaCorta = (f) => f.toLocaleDateString('es-UY', { day: 'numeric', month: 'long' });

/* ---------------- Piezas ---------------- */

const chico = (t) => `<p class="rc-texto">${t}</p>`;
const titulo = (t) => `<h2 class="rc-titulo">${t}</h2>`;
const numero = (n, sufijo = '') => `<p class="rc-numero"><span data-contar="${n}">${n}</span>${sufijo}</p>`;
const nombre = (t) => `<p class="rc-nombre">${esc(t)}</p>`;
const dato = (rotulo, valor, nota = '') => `<div class="rc-dato"><span class="rc-rotulo">${rotulo}</span><span class="rc-valor">${esc(valor)}</span>${nota ? `<span class="rc-nota">${nota}</span>` : ''}</div>`;
const marcador = (r) => `${r.puntosG} a ${r.puntosP}`;

const dibujoCarta = (c) => `<img class="rc-carta" src="${c.archivo}" alt="${esc(c.nombre)}" width="190" height="293">`;

const textoCarta = (p, d) => {
  if (p.carta.numero === 4 && p.carta.palo === 'copa') return 'La más baja del mazo. Alguien tenía que ser.';
  if (p.puesto === 1) return 'La más alta de todas. El que más ganó en el año.';
  if (p.carta.palo === 'muestra') return 'Sos pieza. Con vos en la mano se canta tranquilo.';
  return `Según tu puesto: ${p.puesto}º de ${d.personas.length} por partidos ganados.`;
};

function ranking(filas) {
  const tope = Math.max(...filas.map((f) => f.barra), 1);
  return `<ol class="rc-ranking">${filas.map((f) => `
    <li><div class="rc-fila"><span class="rc-fila-nombre">${esc(f.nombre)}</span><span class="rc-fila-valor">${f.valor}</span></div>
    <div class="rc-barra"><i style="width:${Math.max(3, (f.barra / tope) * 100)}%"></i></div></li>`).join('')}</ol>`;
}

/* ---------------- Láminas del grupo ---------------- */

function laminasGrupo(d) {
  const l = [];
  l.push({ color: 'amarillo', html: `<div class="rc-fantasma">${ui.svgFantasma('#f5f3ef', 150)}</div>${titulo(`El ${d.anio} de la VDK`)}${chico('Un año de truco, con testigos.')}` });
  l.push({ color: 'celeste', html: `${chico('Este año se jugaron')}${numero(d.total)}${titulo(d.total === 1 ? 'partido de truco' : 'partidos de truco')}${chico(`En ${plural(d.dias, 'día distinto', 'días distintos')}, y se anotaron ${d.puntos.toLocaleString('es-UY')} puntos.`)}` });
  // Nadie sale en las dos listas: los primeros van arriba y el resto compite abajo.
  const arriba = d.porGanados.slice(0, Math.min(5, Math.ceil(d.porGanados.length / 2)));
  const abajo = d.peores.filter((p) => !arriba.includes(p)).slice(0, 5);
  if (arriba.length) {
    l.push({ color: 'verde', html: `${titulo('Los que más ganaron')}${ranking(arriba.map((p) => ({ nombre: p.nombre, barra: p.ganados, valor: `${p.ganados} de ${p.jugados}` })))}${chico('Partidos ganados sobre jugados.')}` });
  }
  if (abajo.length) {
    l.push({ color: 'rojo', html: `${titulo('Los que menos ganaron')}${ranking(abajo.map((p) => ({ nombre: p.nombre, barra: p.pct, valor: `${p.pct}%` })))}${chico(`Porcentaje de partidos ganados, con al menos ${d.minimo} jugados.`)}` });
  }
  const equipo = (e) => ({ nombre: lista(e.nombres), barra: e.ganados, valor: `${e.ganados} de ${e.jugados}` });
  if (d.duos.length) l.push({ color: 'rosa', html: `${titulo('El dúo del año')}${nombre(lista(d.duos[0].nombres))}${ranking(d.duos.map(equipo))}${chico('Partidos ganados jugando de a dos.')}` });
  if (d.trios.length) l.push({ color: 'turquesa', html: `${titulo('El trío del año')}${nombre(lista(d.trios[0].nombres))}${ranking(d.trios.map(equipo))}${chico('Partidos ganados jugando de a tres.')}` });
  if (d.papa) l.push({ color: 'naranja', html: `${chico('La paternidad del año')}${nombre(d.papa.padre)}${titulo(`papá de ${esc(d.papa.hijo)}`)}${chico(`Le ganó ${veces(d.papa.ganados)} y perdió ${d.papa.perdidos}.`)}${d.clasico ? dato('El clásico más repetido', `${d.clasico.a} contra ${d.clasico.b}`, `${veces(d.clasico.jugados)}: ${d.clasico.ganadosA} a ${d.clasico.ganadosB}`) : ''}` });
  l.push({ color: 'violeta', html: `${titulo('Para el recuerdo')}${d.paliza ? dato('La paliza del año', marcador(d.paliza), `${esc(lista(d.paliza.ganadores))} contra ${esc(lista(d.paliza.perdedores))}, el ${fechaCorta(d.paliza.cuando)}`) : ''}${dato('El más peleado', marcador(d.renido), `${esc(lista(d.renido.ganadores))} contra ${esc(lista(d.renido.perdedores))}, el ${fechaCorta(d.renido.cuando)}`)}${d.racha && d.racha.mejorRacha > 1 ? dato('La mejor racha', d.racha.nombre, `${d.racha.mejorRacha} partidos ganados seguidos`) : ''}` });
  const tope = Math.max(...d.meses.map((m) => m.n));
  l.push({ color: 'amarillo', html: `${titulo('Cuándo jugamos')}<div class="rc-meses">${d.meses.map((m) => `<div class="${m.n === tope ? 'top' : ''}"><i style="height:${(m.n / tope) * 100}%"></i><span>${m.nombre[0].toUpperCase()}</span></div>`).join('')}</div>${dato('El mes más trucero', d.mesTop.nombre, plural(d.mesTop.n, 'partido', 'partidos'))}${dato('El día récord', fechaCorta(d.diaTop.fecha), `${plural(d.diaTop.n, 'partido', 'partidos')} en un solo día`)}${d.masJugo ? dato('El que más se sentó a la mesa', d.masJugo.nombre, plural(d.masJugo.jugados, 'partido', 'partidos')) : ''}` });
  if (d.personas.length) l.push({ tipo: 'elegir', color: 'celeste', quieta: true, html: '' });
  return l;
}

function htmlElegir(d) {
  return `${titulo('Ahora te toca a vos')}${chico('¿Quién sos?')}<div class="rc-elegir">${[...d.personas].sort((a, b) => a.nombre.localeCompare(b.nombre)).map((p) => `<button data-persona="${esc(p.clave)}" class="${p.clave === storage.getRecapPersona() ? 'activa' : ''}">${esc(p.nombre)}</button>`).join('')}</div>`;
}

/* ---------------- Láminas de cada persona ---------------- */

function laminasPersona(p, d) {
  const l = [];
  l.push({ color: 'verde', html: `${chico(`${esc(p.nombre)}, este año jugaste`)}${numero(p.jugados)}${titulo(p.jugados === 1 ? 'partido' : 'partidos')}${chico(`Ganaste ${p.ganados}. El mes que más jugaste fue ${p.mesTop.nombre}, con ${p.mesTop.n}.`)}` });
  l.push({ color: 'amarillo', html: `${chico('Ganaste el')}${numero(p.pct, '%')}${chico('de lo que jugaste')}${dato('Tu puesto por partidos ganados', `${p.puesto}º de ${d.personas.length}`)}${p.mejorRacha > 1 ? dato('Tu mejor racha', `${p.mejorRacha} seguidos`) : ''}${dato('Diferencia de puntos', `${p.diferencia > 0 ? '+' : p.diferencia < 0 ? '−' : ''}${Math.abs(p.diferencia)}`)}` });
  if (p.mejorCompanero) {
    const c = p.mejorCompanero;
    l.push({ color: 'rosa', html: `${chico('Tu mejor compañero fue')}${nombre(c.nombre)}${chico(`Ganaron ${c.ganados} de ${c.jugados} jugando juntos.`)}${p.trio ? dato('Tu mejor trío', `Con ${lista(p.trio.nombres)}`, `${p.trio.ganados} de ${p.trio.jugados}`) : ''}${p.mufa ? dato('Con quien peor te fue', p.mufa.nombre, `${p.mufa.ganados} de ${p.mufa.jugados}`) : ''}` });
  }
  if (p.hijo || p.papa) {
    l.push({ color: 'naranja', html: `${titulo('Asuntos de familia')}${p.hijo ? dato('Tu hijo del año', p.hijo.nombre, `Le ganaste ${p.hijo.ganados} y perdiste ${p.hijo.perdidos}`) : dato('Tu hijo del año', 'No tuviste', 'No le sacaste ventaja a nadie')}${p.papa ? dato('Tu papá del año', p.papa.nombre, `Te ganó ${p.papa.perdidos} y perdió ${p.papa.ganados}`) : dato('Tu papá del año', 'No tuviste', 'Nadie te sacó ventaja')}` });
  }
  if (p.paliza || p.derrota) l.push({ color: 'violeta', html: `${titulo('Tus extremos')}${p.paliza ? dato('Tu mejor paliza', marcador(p.paliza), `Contra ${esc(lista(p.paliza.perdedores))}, el ${fechaCorta(p.paliza.cuando)}`) : ''}${p.derrota ? dato('Tu peor derrota', `${p.derrota.puntosP} a ${p.derrota.puntosG}`, `Contra ${esc(lista(p.derrota.ganadores))}, el ${fechaCorta(p.derrota.cuando)}`) : ''}` });
  l.push({ color: 'amarillo', html: `${chico('Si fueras una carta, serías el')}${nombre(p.carta.nombre)}${dibujoCarta(p.carta)}${chico(textoCarta(p, d))}<p class="rc-credito">Naipes: Basquetteur, CC BY-SA 3.0</p>` });
  l.push({ color: 'amarillo', quieta: true, html: `${titulo(`El ${d.anio} de ${esc(p.nombre)}`)}<div class="rc-resumen">${resumenDe(p).map(([r, v]) => dato(r, v)).join('')}</div><div class="rc-botones"><button data-rc="compartir" class="principal">Compartir</button><button data-rc="otro">Ver el de otro</button><button data-rc="inicio">Ver de nuevo</button></div>` });
  return l;
}

function resumenDe(p) {
  return [
    ['Carta', p.carta.nombre[0].toUpperCase() + p.carta.nombre.slice(1)],
    ['Partidos ganados', `${p.ganados} de ${p.jugados} (${p.pct}%)`],
    ['Puesto en el grupo', `${p.puesto}º`],
    p.mejorCompanero && ['Mejor compañero', p.mejorCompanero.nombre],
    p.hijo && ['Hijo del año', p.hijo.nombre],
    p.papa && ['Papá del año', p.papa.nombre],
  ].filter(Boolean);
}

/* ---------------- Reproductor ---------------- */

function mostrar(i) {
  actual = Math.max(0, Math.min(i, laminas.length - 1));
  const lam = laminas[actual];
  restante = DURACION;
  raiz.style.setProperty('--rc-color', `var(--tiza-${lam.color})`);
  const cont = raiz.querySelector('.rc-contenido');
  cont.innerHTML = `<div class="rc-lamina">${lam.tipo === 'elegir' ? htmlElegir(datos) : lam.html}</div>`;
  cont.scrollTop = 0;
  [...cont.firstChild.children].forEach((el, n) => { el.style.animationDelay = `${n * 0.14}s`; });
  raiz.querySelector('.rc-progreso').innerHTML = laminas.map((_, n) => `<span><i style="width:${n < actual ? 100 : 0}%"></i></span>`).join('');
  cont.querySelectorAll('[data-contar]').forEach(contar);
}

function contar(el) {
  const fin = Number(el.dataset.contar);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const t0 = performance.now();
  el.textContent = '0';
  const tic = (t) => {
    const k = Math.max(0, Math.min(1, (t - t0) / 1100));
    el.textContent = Math.round(fin * (1 - (1 - k) ** 3));
    if (k < 1 && el.isConnected) requestAnimationFrame(tic);
  };
  requestAnimationFrame(tic);
}

function avanzarReloj(t) {
  if (!raiz) return;
  const dt = Math.min(100, t - ultimo); ultimo = t;
  const lam = laminas[actual];
  if (!pausado && !lam.quieta) {
    restante -= dt;
    const barra = raiz.querySelectorAll('.rc-progreso i')[actual];
    if (barra) barra.style.width = `${Math.min(100, (1 - restante / DURACION) * 100)}%`;
    if (restante <= 0) mostrar(actual + 1);
  }
  cuadro = requestAnimationFrame(avanzarReloj);
}

function elegir(clave) {
  persona = datos.personas.find((p) => p.clave === clave);
  if (!persona) return;
  storage.setRecapPersona(clave);
  const corte = laminas.findIndex((l) => l.tipo === 'elegir');
  laminas = [...laminas.slice(0, corte + 1), ...laminasPersona(persona, datos)];
  mostrar(corte + 1);
}

// Audio propio elegido del celular: suena en vez de la base. No se sube a
// ningún lado ni se guarda, vive en memoria hasta que se cierra la app.
let miAudio = null;

function sonar(si) {
  if (miAudio) { if (si) miAudio.play().catch(() => {}); else miAudio.pause(); return; }
  if (si) musica.iniciar(); else musica.detener();
}

function usarMiAudio(archivo) {
  if (!archivo) return;
  sonar(false);
  if (miAudio) URL.revokeObjectURL(miAudio.src);
  miAudio = new Audio(URL.createObjectURL(archivo));
  miAudio.loop = true;
  miAudio.onerror = () => { miAudio = null; ui.toast('No se pudo abrir ese audio'); mostrar(0); };
  // Se espera un toque para arrancar: así el celular deja sonar y todo sale junto.
  laminas[0].quieta = true;
  mostrar(0);
  raiz.querySelector('.rc-lamina').insertAdjacentHTML('beforeend', '<div class="rc-botones"><button data-rc="empezar" class="principal">Empezar con mi música</button></div>');
}

function desdeElPrincipio() {
  if (miAudio) miAudio.currentTime = 0;
  mostrar(0);
}

function ponerMusica(si) {
  conMusica = si;
  sonar(si);
  const b = raiz.querySelector('[data-rc="musica"]');
  b.textContent = si ? '♪ Sí' : '♪ No';
  b.setAttribute('aria-label', si ? 'Apagar la música' : 'Prender la música');
}

function alTocar(e) {
  const botonPersona = e.target.closest('[data-persona]');
  if (botonPersona) { elegir(botonPersona.dataset.persona); return; }
  const boton = e.target.closest('[data-rc]');
  if (boton) {
    const a = boton.dataset.rc;
    if (a === 'cerrar') cerrar();
    if (a === 'musica') ponerMusica(!conMusica);
    if (a === 'compartir') compartir();
    if (a === 'otro') mostrar(laminas.findIndex((l) => l.tipo === 'elegir'));
    if (a === 'inicio') desdeElPrincipio();
    if (a === 'mi-musica') { pausado = true; raiz.querySelector('input[type=file]').click(); }
    if (a === 'empezar') { laminas[0].quieta = false; desdeElPrincipio(); ponerMusica(true); }
    return;
  }
  if (toqueLargo) return; // fue para pausar, no para pasar
  if (e.clientX < raiz.getBoundingClientRect().left + raiz.clientWidth * 0.3) mostrar(actual - 1);
  else if (!laminas[actual].quieta) mostrar(actual + 1);
}

let inicioToque = 0; let toqueLargo = false;
function alBajar() { pausado = true; inicioToque = performance.now(); }
function alSoltar() { pausado = false; toqueLargo = performance.now() - inicioToque > 350; }
function alTeclear(e) {
  if (e.key === 'Escape') cerrar();
  if (e.key === 'ArrowLeft') mostrar(actual - 1);
  if (e.key === 'ArrowRight' && !laminas[actual].quieta) mostrar(actual + 1);
}
function alOcultar() {
  if (document.hidden) { pausado = true; sonar(false); } else { pausado = false; if (conMusica && !laminas[0].quieta) sonar(true); }
}

export function abrir() {
  datos = calcularRecap(nube.obtenerHistorial(), nube.obtenerPersonas(), anioDelRecap());
  if (!datos) { ui.toast('Todavía no hay partidos de truco este año'); return; }
  if (raiz) return;
  laminas = laminasGrupo(datos);
  raiz = document.createElement('div');
  raiz.className = 'recap';
  raiz.setAttribute('role', 'dialog');
  raiz.setAttribute('aria-label', `Recap ${datos.anio}`);
  raiz.innerHTML = `<div class="rc-progreso"></div><div class="rc-barra-sup"><button data-rc="musica"></button><button data-rc="mi-musica">Usar mi música</button><button data-rc="cerrar" aria-label="Cerrar">✕</button></div><div class="rc-contenido"></div><input type="file" accept="audio/*,.mp3,.m4a" hidden>`;
  document.getElementById('app').appendChild(raiz);
  raiz.addEventListener('click', alTocar);
  raiz.addEventListener('pointerdown', alBajar);
  raiz.addEventListener('pointerup', alSoltar);
  raiz.addEventListener('pointercancel', alSoltar);
  document.addEventListener('keydown', alTeclear);
  document.addEventListener('visibilitychange', alOcultar);
  const selector = raiz.querySelector('input[type=file]');
  selector.addEventListener('change', () => { pausado = false; usarMiAudio(selector.files[0]); selector.value = ''; });
  selector.addEventListener('cancel', () => { pausado = false; });
  pausado = false;
  if (miAudio) miAudio.currentTime = 0;
  mostrar(0);
  ponerMusica(conMusica);
  ultimo = performance.now();
  cuadro = requestAnimationFrame(avanzarReloj);
}

function cerrar() {
  cancelAnimationFrame(cuadro);
  sonar(false);
  musica.cerrar();
  document.removeEventListener('keydown', alTeclear);
  document.removeEventListener('visibilitychange', alOcultar);
  raiz.remove(); raiz = null;
}

/* ---------------- Imagen para compartir ---------------- */

async function compartir() {
  try { await document.fonts.load('40px "Tiza"'); } catch (e) { /* sigue con la fuente de respaldo */ }
  const W = 1080; const H = 1920;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#7c4f2c'; x.fillRect(0, 0, W, H);
  const g = x.createRadialGradient(W / 2, 0, 60, W / 2, H * 0.4, H);
  g.addColorStop(0, '#2a2526'); g.addColorStop(1, '#141414');
  x.fillStyle = g; x.fillRect(38, 38, W - 76, H - 76);
  const escribir = (t, y, tam, color) => {
    let s = tam;
    do { x.font = `${s}px "Tiza", cursive, sans-serif`; s -= 4; } while (x.measureText(t).width > W - 200 && s > 30);
    x.fillStyle = color; x.textAlign = 'center'; x.fillText(t, W / 2, y);
  };
  const carta = new Image(); carta.src = persona.carta.archivo;
  try { await carta.decode(); x.save(); x.beginPath(); if (x.roundRect) x.roundRect(W / 2 - 165, 110, 330, 509, 18); else x.rect(W / 2 - 165, 110, 330, 509); x.clip(); x.drawImage(carta, W / 2 - 165, 110, 330, 509); x.restore(); } catch (e) { /* sin la carta, sale igual */ }
  escribir(`El ${datos.anio} de ${persona.nombre}`, 750, 100, '#ffd873');
  const filas = resumenDe(persona); const alto = Math.min(170, (H - 180 - 860) / filas.length);
  let y = 870;
  filas.forEach(([r, v]) => { escribir(r, y, 40, 'rgba(245,243,239,.65)'); escribir(v, y + 68, 68, '#fdfdfb'); y += alto; });
  escribir('Anotador VDK', H - 90, 44, 'rgba(245,243,239,.65)');
  escribir('Naipes: Basquetteur, CC BY-SA 3.0', H - 54, 22, 'rgba(245,243,239,.5)');
  compartirCanvas(c, `truco-${datos.anio}-${persona.clave.replace(/[^a-z0-9]+/g, '-')}.png`);
}

/* ---------------- Botón e invitación del inicio ---------------- */

// Desde el 31 de diciembre muestra el botón y, la primera vez que se entra en
// cada celular, una invitación que aparece sola. No arranca directo porque los
// celulares no dejan sonar música hasta que la persona toca algo.
function revisarInicio() {
  const anio = anioDelRecap();
  const hay = !!anio && !!calcularRecap(nube.obtenerHistorial(), nube.obtenerPersonas(), anio);
  const boton = document.getElementById('boton-recap');
  boton.hidden = !hay;
  boton.querySelector('span').textContent = `Tu ${anio} de truco`;
  if (!hay || storage.getRecapVisto() === anio) return;
  if (document.getElementById('pantalla-inicio').classList.contains('oculta')) return;
  if (raiz || document.querySelector('.overlay:not(.oculta)')) return;
  document.getElementById('recap-aviso-fantasma').innerHTML = ui.svgFantasma('#f5f3ef', 96);
  document.getElementById('recap-aviso-titulo').textContent = `Llegó tu ${anio} de truco`;
  ui.abrirOverlay('overlay-recap');
}

function marcarVisto() {
  storage.setRecapVisto(anioDelRecap());
  ui.cerrarOverlay('overlay-recap');
}

export function init() {
  nube.onHistorialCambia(revisarInicio);
  // Por si la app quedó abierta de fondo y se vuelve a ella ya entrado el 31.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) revisarInicio(); });
}

export const acciones = {
  'abrir-recap': () => { marcarVisto(); abrir(); },
  'recap-despues': marcarVisto,
};
