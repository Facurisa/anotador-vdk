// Dos nombres se consideran el mismo si solo cambian mayúsculas, tildes o
// espacios de más ("Fer", "fer ", "FER").
export function claveNombre(nombre) {
  return String(nombre || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
}
