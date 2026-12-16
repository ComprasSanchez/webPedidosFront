// features/sobrestock/lotes.js
// Lote y vencimiento de lo que la sucursal manda al depósito: formato del vencimiento (MM/AAAA) y validación. Sin React: lo usan el armado (SolicitudesSucursal) y la recepción (RecepcionDeposito).

const dos = (n) => String(n).padStart(2, "0");

// "03/2029" | "03/29" | "2029-03-31" -> "2029-03-31" (último día del mes cuando solo viene mes y año); null si no es válido
export function parseVto(texto) {
    const t = String(texto ?? "").trim();
    let anio, mes, dia = null, m;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) { anio = +m[1]; mes = +m[2]; dia = +m[3]; }
    else if ((m = /^(\d{4})-(\d{1,2})$/.exec(t))) { anio = +m[1]; mes = +m[2]; }
    else if ((m = /^(\d{1,2})\/(\d{4})$/.exec(t))) { mes = +m[1]; anio = +m[2]; }
    else if ((m = /^(\d{1,2})\/(\d{2})$/.exec(t))) { mes = +m[1]; anio = 2000 + +m[2]; }
    else return null;
    if (mes < 1 || mes > 12 || anio < 2000 || anio > 2100) return null;
    const max = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
    if (dia === null) dia = max;
    if (dia < 1 || dia > max) return null;
    return `${anio}-${dos(mes)}-${dos(dia)}`;
}

// "2029-03-31" -> "03/2029"
export const vtoAMesAnio = (iso) => {
    const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(String(iso ?? ""));
    return m ? `${m[2]}/${m[1]}` : "";
};

// Mientras se tipea: solo dígitos y la barra después del mes (0328 -> 03/28, 032029 -> 03/2029)
export function formatearVtoTipeado(valor) {
    const d = String(valor ?? "").replace(/\D/g, "").slice(0, 6);
    return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
}

// ¿Ya venció? (el vencimiento es el último día del mes: vence recién cuando termina ese mes)
export const estaVencido = (iso, hoy = new Date()) => !!iso && iso < `${hoy.getFullYear()}-${dos(hoy.getMonth() + 1)}-${dos(hoy.getDate())}`;

// ¿No se puede mandar? Vence antes del mínimo (vtoMinimo "YYYY-MM-DD" lo calcula el servidor: hoy + 2 meses).
// Esas unidades se pistolean igual, pero quedan retenidas en la sucursal (registradas) y no van al depósito.
export const esRetenido = (iso, vtoMinimo) => !!iso && !!vtoMinimo && iso < vtoMinimo;

// Unidades de las filas que no se mandan por vencimiento
export const unidadesRetenidas = (filas, vtoMinimo) => (filas || []).reduce((s, f) => {
    const cant = Math.floor(Number(f.cant) || 0);
    return s + (cant > 0 && esRetenido(parseVto(f.vto), vtoMinimo) ? cant : 0);
}, 0);

// "2027-02-11" -> "11/02/2027"
export const fechaCorta = (iso) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ""));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};

export const filaVacia = (cant = 0) => ({ lote: "", vto: "", cant });

export const sumaFilas = (filas) => (filas || []).reduce((s, f) => s + (Math.floor(Number(f.cant) || 0) > 0 ? Math.floor(Number(f.cant)) : 0), 0);

// ─── Armado por escaneo: lote y vencimiento en el momento ───────────────────────────────────────────────────────────────
// Cada producto tiene filas { lote, vto, cant }. La fila "activa" es la última: ahí van las unidades que se van pistoleando.

export const filaEsVacia = (f) => !String(f?.lote ?? "").trim() && !String(f?.vto ?? "").trim();

/**
 * Suma UNA unidad pistoleada. `actual` = unidades que ya tenía el producto; `seguido` = el código anterior fue el mismo producto.
 * - Mismo código seguido: otra unidad del mismo lote (se suma a la fila activa).
 * - Producto distinto, o el mismo después de otros: si la fila activa sigue sin datos la absorbe; si ya tenía lote abre una fila nueva
 *   (pide el lote de nuevo, con la opción de repetir el anterior).
 */
export function sumarUnidad(filas, actual, seguido) {
    const base = filas && filas.length ? filas : (actual > 0 ? [filaVacia(actual)] : []);
    if (!base.length) return [filaVacia(1)];
    const k = base.length - 1;
    const ultima = base[k];
    if (seguido || filaEsVacia(ultima)) return base.map((f, j) => (j === k ? { ...f, cant: (Math.floor(Number(f.cant) || 0)) + 1 } : f));
    return [...base, filaVacia(1)];
}

/** Lleva las filas a `total` unidades (botones +/− o cantidad escrita a mano): suma o resta sobre las últimas filas. Devuelve null si queda sin unidades. */
export function ajustarUnidades(filas, total) {
    let lista = (filas || []).map((f) => ({ ...f }));
    let dif = total - sumaFilas(lista);
    if (dif > 0) {
        if (!lista.length) return [filaVacia(dif)];
        lista[lista.length - 1].cant = (Math.floor(Number(lista[lista.length - 1].cant) || 0)) + dif;
    }
    while (dif < 0 && lista.length) {
        const k = lista.length - 1;
        const c = Math.floor(Number(lista[k].cant) || 0);
        if (c <= -dif) { dif += c; lista = lista.slice(0, k); } else { lista[k].cant = c + dif; dif = 0; }
    }
    return lista.length ? lista : null;
}

/** ¿Qué le falta a la fila activa? "lote" (sin lote), "vto" (tiene lote pero no un vencimiento válido) o null (completa). */
export function faseDe(filas) {
    const ultima = (filas || [])[(filas || []).length - 1];
    if (!ultima) return null;
    if (!String(ultima.lote ?? "").trim()) return "lote";
    if (!parseVto(ultima.vto)) return "vto";
    return null;
}

/** Completa la fila activa (la última) con lote y, si viene, vencimiento (texto MM/AAAA). */
export function ponerLote(filas, { lote, vto, vtoAuto = false }) {
    const lista = filas || [];
    if (!lista.length) return lista;
    const k = lista.length - 1;
    return lista.map((f, j) => (j === k ? { ...f, lote, ...(vto !== undefined ? { vto, vtoAuto } : {}) } : f));
}

export function ponerVto(filas, vto) {
    const lista = filas || [];
    if (!lista.length) return lista;
    const k = lista.length - 1;
    return lista.map((f, j) => (j === k ? { ...f, vto, vtoAuto: false } : f));
}

/** Último lote ya cargado antes de la fila activa (para "mismo lote que antes"), o null. */
export function loteAnterior(filas) {
    const lista = filas || [];
    for (let j = lista.length - 2; j >= 0; j--) {
        if (String(lista[j].lote ?? "").trim() && parseVto(lista[j].vto)) return { lote: lista[j].lote, vto: lista[j].vto, indice: j };
    }
    return null;
}

/** Repite el lote anterior: las unidades de la fila activa pasan a la fila de ese lote. Devuelve null si no hay lote anterior. */
export function repetirLoteAnterior(filas) {
    const ant = loteAnterior(filas);
    if (!ant) return null;
    const k = filas.length - 1;
    return filas.slice(0, -1).map((f, j) => (j === ant.indice ? { ...f, cant: (Math.floor(Number(f.cant) || 0)) + (Math.floor(Number(filas[k].cant) || 0)) } : f));
}

/**
 * Valida las filas de una línea con `cantidad` unidades. Devuelve { ok, error?, lotes? } con lotes listos para mandar
 * al servidor ([{ lote, vencimiento: "YYYY-MM-DD", cantidad }]).
 */
export function validarFilas(filas, cantidad) {
    const lista = filas || [];
    if (!lista.length) return { ok: false, error: "falta cargar lote y vencimiento" };
    const lotes = [];
    for (const f of lista) {
        const lote = String(f.lote || "").trim();
        if (!lote) return { ok: false, error: "hay un lote sin número" };
        const vencimiento = parseVto(f.vto);
        if (!vencimiento) return { ok: false, error: `el vencimiento del lote ${lote} tiene que ser mes y año (por ejemplo 08/2028)` };
        const cant = Math.floor(Number(f.cant) || 0);
        if (cant <= 0) return { ok: false, error: `indicá cuántas unidades son del lote ${lote}` };
        lotes.push({ lote, vencimiento, cantidad: cant });
    }
    const suma = lotes.reduce((s, l) => s + l.cantidad, 0);
    if (suma !== cantidad) return { ok: false, error: suma > cantidad ? `los lotes suman ${suma} y son ${cantidad} unidades` : `faltan asignar ${cantidad - suma} unidades a un lote` };
    return { ok: true, lotes };
}
