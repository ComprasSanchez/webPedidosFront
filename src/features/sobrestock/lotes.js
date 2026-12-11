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
