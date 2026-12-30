// Cálculos del recap anual de truco. Módulo "puro": recibe el historial y las
// personas, devuelve números. No toca la pantalla ni la nube.
import { claveNombre } from './nombres.js';

// Personas cargadas con dos nombres: en el recap cuentan como una sola (el
// historial no se toca). Clave en minúsculas y sin tildes -> nombre que se ve.
const MISMA_PERSONA = { gordo: 'Renzo', mayu: 'Mateo' };
const unificar = (lista) => (lista || []).map((p) => ({ ...p, nombre: MISMA_PERSONA[claveNombre(p.nombre)] || p.nombre }));

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];
export const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

function aFecha(ts) {
  if (!ts) return new Date(); // recién guardada, el servidor todavía no confirmó
  return typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
}

const pct = (g, j) => (j ? Math.round((g / j) * 100) : 0);
const sumar = (obj, k) => { obj[k] = (obj[k] || 0) + 1; };
const mayor = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1])[0] || null;

// El recap se activa solo el 31 de diciembre (año en curso) y sigue disponible
// en enero y febrero (año que pasó). El resto del año devuelve null.
export function anioDelRecap(hoy = new Date()) {
  if (hoy.getMonth() === 11 && hoy.getDate() === 31) return hoy.getFullYear();
  if (hoy.getMonth() <= 1) return hoy.getFullYear() - 1;
  return null;
}

// Un partido de menos de 5 minutos casi seguro terminó por una contraflor al
// resto: no cuenta como paliza. De 10 minutos para arriba cuenta seguro. Lo que
// queda en el medio, o no se sabe, solo se usa si no hay ninguno seguro.
const NO_CUENTA = 0; const DUDOSO = 1; const SEGURO = 2;
const SIN_DATO = 3 * 60; // más de 3 horas desde el anterior: fue otra juntada

// Minutos que duró. Los partidos nuevos lo traen guardado; para los viejos se
// usa el tiempo desde el partido anterior de la misma mesa (duró eso o menos).
function minutosDe(i, chicos) {
  const c = chicos[i];
  if (typeof c.duracionSeg === 'number') return c.duracionSeg / 60;
  const claves = (x) => [...(x.personasA || []), ...(x.personasB || [])].map((p) => claveNombre(p.nombre));
  const mias = claves(c);
  for (let j = i - 1; j >= 0; j--) {
    const min = (c.cuando - chicos[j].cuando) / 60000;
    if (min > SIN_DATO) return null;
    const otras = claves(chicos[j]);
    if (!mias.length || !otras.length || mias.some((k) => otras.includes(k))) return min;
  }
  return null;
}

function valePaliza(min) {
  if (min === null) return DUDOSO;
  if (min < 5) return NO_CUENTA;
  return min >= 10 ? SEGURO : DUDOSO;
}

const esMasPaliza = (r, actual) => r.vale !== NO_CUENTA
  && (!actual || r.vale > actual.vale || (r.vale === actual.vale && r.dif > actual.dif));

// Cartas del truco uruguayo, de la más alta a la más baja. A cada uno le toca
// una según su puesto por partidos ganados; el último siempre es el 4 de copa.
// La muestra se dibuja de oro, por eso el 2, 4, 5, 10 y 11 de oro no se repiten.
const CARTAS = [
  [2, 'muestra'], [4, 'muestra'], [5, 'muestra'], [11, 'muestra'], [10, 'muestra'],
  [1, 'espada'], [1, 'basto'], [7, 'espada'], [7, 'oro'],
  [3, 'oro'], [3, 'espada'], [3, 'basto'], [3, 'copa'], [2, 'espada'], [2, 'basto'], [2, 'copa'],
  [1, 'oro'], [1, 'copa'], [12, 'oro'], [12, 'espada'], [12, 'basto'], [12, 'copa'], [11, 'espada'], [11, 'basto'],
  [10, 'espada'], [10, 'basto'], [7, 'copa'], [7, 'basto'], [6, 'oro'], [6, 'espada'], [5, 'espada'], [5, 'basto'],
].map(([numero, palo]) => ({ numero, palo }));
const PEOR_CARTA = { numero: 4, palo: 'copa' };

function cartaDe(i, total) {
  const c = total > 1 && i === total - 1 ? PEOR_CARTA : CARTAS[Math.min(i, CARTAS.length - 1)];
  return { ...c, archivo: `./img/cartas/${c.palo === 'muestra' ? 'oro' : c.palo}-${c.numero}.webp`, nombre: `${c.numero} de ${c.palo === 'muestra' ? 'la muestra' : c.palo}` };
}

export function calcularRecap(historial, personas, anio) {
  const chicos = historial
    .filter((h) => h.tipo === 'truco')
    .map((h) => ({ ...h, personasA: unificar(h.personasA), personasB: unificar(h.personasB), cuando: aFecha(h.fecha) }))
    .filter((h) => h.cuando.getFullYear() === anio)
    .sort((a, b) => a.cuando - b.cuando);
  if (!chicos.length) return null;

  const colores = {};
  const nombres = {};
  unificar(personas).forEach((p) => { const k = claveNombre(p.nombre); colores[k] = p.color; nombres[k] = p.nombre; });

  const gente = {};
  const equipos = {};
  const obtener = (k) => {
    if (!gente[k]) gente[k] = { clave: k, nombre: nombres[k], color: colores[k], jugados: 0, ganados: 0, diferencia: 0, racha: 0, mejorRacha: 0, companeros: {}, rivales: {}, meses: {}, paliza: null, derrota: null };
    return gente[k];
  };
  const contar = (obj, k, gano) => {
    if (!obj[k]) obj[k] = { clave: k, jugados: 0, ganados: 0 };
    obj[k].jugados += 1;
    if (gano) obj[k].ganados += 1;
  };

  const porMes = {}; const porDia = {}; const porDiaSemana = {};
  let puntos = 0; let paliza = null; let renido = null;

  chicos.forEach((c, i) => {
    puntos += c.puntosA + c.puntosB;
    sumar(porMes, c.cuando.getMonth());
    sumar(porDia, new Date(c.cuando.getFullYear(), c.cuando.getMonth(), c.cuando.getDate()).getTime());
    sumar(porDiaSemana, c.cuando.getDay());

    const lados = [c.personasA || [], c.personasB || []].map((lado) => {
      const claves = [];
      lado.forEach((p) => {
        const k = claveNombre(p.nombre);
        if (!nombres[k]) nombres[k] = p.nombre;
        if (!colores[k]) colores[k] = p.color;
        if (!claves.includes(k)) claves.push(k);
      });
      return claves.sort();
    });
    const dif = Math.abs(c.puntosA - c.puntosB);
    const g = c.equipoGanadorIdx;
    const etiqueta = (i) => (lados[i].length ? lados[i].map((k) => nombres[k]) : [i === 0 ? c.equipoA : c.equipoB]);
    const resumen = {
      dif,
      ganadores: etiqueta(g), perdedores: etiqueta(1 - g),
      puntosG: g === 0 ? c.puntosA : c.puntosB, puntosP: g === 0 ? c.puntosB : c.puntosA,
      cuando: c.cuando,
      vale: valePaliza(minutosDe(i, chicos)),
    };
    if (esMasPaliza(resumen, paliza)) paliza = resumen;
    if (!renido || dif < renido.dif) renido = resumen;

    lados.forEach((lado, i) => {
      const gano = i === g;
      if (lado.length === 2 || lado.length === 3) {
        const k = lado.join('|');
        if (!equipos[k]) equipos[k] = { claves: lado, jugados: 0, ganados: 0 };
        equipos[k].jugados += 1;
        if (gano) equipos[k].ganados += 1;
      }
      lado.forEach((k) => {
        const p = obtener(k);
        p.jugados += 1;
        p.diferencia += gano ? dif : -dif;
        sumar(p.meses, c.cuando.getMonth());
        if (gano) {
          p.ganados += 1;
          p.racha += 1;
          p.mejorRacha = Math.max(p.mejorRacha, p.racha);
          if (esMasPaliza(resumen, p.paliza)) p.paliza = resumen;
        } else {
          p.racha = 0;
          if (esMasPaliza(resumen, p.derrota)) p.derrota = resumen;
        }
        lado.forEach((o) => { if (o !== k) contar(p.companeros, o, gano); });
        lados[1 - i].forEach((o) => { if (o !== k) contar(p.rivales, o, gano); });
      });
    });
  });

  const vestir = (r) => ({ ...r, nombre: nombres[r.clave], color: colores[r.clave], perdidos: r.jugados - r.ganados, neto: 2 * r.ganados - r.jugados, pct: pct(r.ganados, r.jugados) });
  const lista = Object.values(gente).map((p) => ({
    ...p, nombre: nombres[p.clave], color: colores[p.clave], pct: pct(p.ganados, p.jugados),
    companeros: Object.values(p.companeros).map(vestir), rivales: Object.values(p.rivales).map(vestir),
  }));

  // Mínimo de chicos para entrar en los rankings por porcentaje: sin esto, el
  // que jugó una sola vez y perdió sale último con 0%.
  const maxJugados = Math.max(0, ...lista.map((p) => p.jugados));
  const minimo = Math.min(10, Math.max(3, Math.round(maxJugados * 0.2)));

  const porGanados = [...lista].sort((a, b) => b.ganados - a.ganados || b.pct - a.pct || a.nombre.localeCompare(b.nombre));
  porGanados.forEach((p, i) => {
    p.carta = cartaDe(i, porGanados.length);
    p.puesto = 1 + porGanados.filter((o) => o.ganados > p.ganados || (o.ganados === p.ganados && o.pct > p.pct)).length;
  });
  const peores = lista.filter((p) => p.jugados >= minimo).sort((a, b) => a.pct - b.pct || b.jugados - a.jugados);

  const rankingEquipos = (n) => Object.values(equipos)
    .filter((e) => e.claves.length === n && e.ganados > 0)
    .map((e) => ({ ...e, nombres: e.claves.map((k) => nombres[k]), pct: pct(e.ganados, e.jugados) }))
    .sort((a, b) => b.ganados - a.ganados || b.pct - a.pct)
    .slice(0, 3);

  // Clásico: el cruce de personas más repetido. Papá: el cruce más desparejo.
  let clasico = null; let papa = null;
  lista.forEach((p) => p.rivales.forEach((r) => {
    if (p.clave < r.clave && (!clasico || r.jugados > clasico.jugados)) clasico = { a: p.nombre, b: r.nombre, jugados: r.jugados, ganadosA: r.ganados, ganadosB: r.perdidos };
    if (r.neto > 0 && (!papa || r.neto > papa.neto)) papa = { padre: p.nombre, hijo: r.nombre, ganados: r.ganados, perdidos: r.perdidos, neto: r.neto };
  }));

  const mes = mayor(porMes); const dia = mayor(porDia); const semana = mayor(porDiaSemana);
  const recap = {
    anio, minimo, puntos, paliza, renido, clasico, papa,
    total: chicos.length,
    dias: Object.keys(porDia).length,
    meses: MESES.map((nombre, i) => ({ nombre, n: porMes[i] || 0 })),
    mesTop: { nombre: MESES[mes[0]], n: mes[1] },
    diaTop: { fecha: new Date(Number(dia[0])), n: dia[1] },
    semanaTop: { nombre: DIAS[semana[0]], n: semana[1] },
    personas: lista, porGanados, peores,
    duos: rankingEquipos(2), trios: rankingEquipos(3),
    masJugo: [...lista].sort((a, b) => b.jugados - a.jugados)[0] || null,
    racha: [...lista].sort((a, b) => b.mejorRacha - a.mejorRacha)[0] || null,
  };
  lista.forEach((p) => completarPersona(p, equipos, nombres));
  return recap;
}

function completarPersona(p, equipos, nombres) {
  // Compañeros: con quién ganó más, y con quién le fue peor (si jugaron 3+).
  p.mejorCompanero = [...p.companeros].filter((c) => c.ganados > 0).sort((a, b) => b.ganados - a.ganados || b.pct - a.pct)[0] || null;
  p.mufa = [...p.companeros]
    .filter((c) => c.jugados >= 3 && c.pct < 50 && (!p.mejorCompanero || c.clave !== p.mejorCompanero.clave))
    .sort((a, b) => a.pct - b.pct || b.jugados - a.jugados)[0] || null;
  const mejorEquipo = (n) => Object.values(equipos)
    .filter((e) => e.claves.length === n && e.claves.includes(p.clave) && e.ganados > 0)
    .sort((a, b) => b.ganados - a.ganados || a.jugados - b.jugados)
    .map((e) => ({ ...e, nombres: e.claves.filter((k) => k !== p.clave).map((k) => nombres[k]) }))[0] || null;
  p.trio = mejorEquipo(3);
  p.hijo = p.rivales.filter((r) => r.neto > 0).sort((a, b) => b.neto - a.neto || b.ganados - a.ganados)[0] || null;
  p.papa = p.rivales.filter((r) => r.neto < 0).sort((a, b) => a.neto - b.neto || b.perdidos - a.perdidos)[0] || null;
  const m = mayor(p.meses);
  p.mesTop = { nombre: MESES[m[0]], n: m[1] };
}
