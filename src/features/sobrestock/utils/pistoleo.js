// features/sobrestock/utils/pistoleo.js
// Utilidades compartidas por el armado de la sucursal y la recepción del depósito.

// EAN-13 y UPC-12 pueden diferir en ceros a la izquierda: se comparan sin ellos
export const normalizar = (c) => String(c || "").trim().replace(/^0+/, "");

// Búsqueda por nombre dentro de la lista: sin tildes ni mayúsculas, y tienen que estar TODAS las palabras escritas
const simple = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const coincide = (nombre, q) => {
    const palabras = simple(q).split(/\s+/).filter(Boolean);
    if (!palabras.length) return true;
    const n = simple(nombre);
    return palabras.every((p) => n.includes(p));
};

// Pitido corto de confirmación / error (si el navegador no deja usar audio, no pasa nada)
export function pitar(ok) {
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = ok ? 880 : 220;
        gain.gain.value = 0.08;
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + (ok ? 0.08 : 0.3));
        osc.onended = () => ctx.close();
    } catch { /* sin audio */ }
}

// Lleva la lista hasta la fila indicada (por id de DOM) una vez que ya está visible
export function centrarFila(domId) {
    setTimeout(() => document.getElementById(domId)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 50);
}
