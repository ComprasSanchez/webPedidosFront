// features/sobrestock/utils/borrador.js
// El pistoleo en curso se guarda en sessionStorage para recuperarlo si se cierra la pantalla a medias.
// Todo es "mejor esfuerzo": si el navegador no deja usar sessionStorage, simplemente no se guarda.

export function leerBorrador(clave) {
    try { return JSON.parse(sessionStorage.getItem(clave) || "null"); } catch { return null; }
}

export function guardarBorrador(clave, datos) {
    try { sessionStorage.setItem(clave, JSON.stringify(datos)); } catch { /* noop */ }
}

export function borrarBorrador(clave) {
    try { sessionStorage.removeItem(clave); } catch { /* noop */ }
}
