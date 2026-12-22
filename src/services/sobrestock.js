// services/sobrestock.js
// Llamadas a la API de Sobrestock. Todas reciben `authFetch` (del AuthContext) como primer argumento, igual que services/convenios.js.
// Devuelven el JSON ya leído y lanzan Error(mensaje del servidor) si la respuesta no es ok: la pantalla decide cómo mostrarlo.
import { API_URL } from "../config/api";

const BASE = `${API_URL}/api/sobrestock`;
const JSON_HEADERS = { "Content-Type": "application/json" };

// Lee el JSON; si el servidor respondió con error, lanza su mensaje
async function leer(r, porDefecto = "Error") {
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || porDefecto);
    return j;
}

const postJson = (authFetch, url, body) =>
    authFetch(url, { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(body) });

// ── Habilitación ─────────────────────────────────────────────────────────────

// true / false si el back respondió de forma definitiva; lanza si no hay respuesta confiable (401, 5xx, red)
export async function consultarHabilitado(authFetch) {
    const r = await authFetch(`${BASE}/habilitado`);
    if (r.ok) {
        const { habilitado } = await r.json();
        return habilitado === true;
    }
    if (r.status === 403) {
        const j = await r.json().catch(() => ({}));
        if (j.habilitado === false) return false;   // "no habilitado" explícito
    }
    throw new Error(`HTTP ${r.status}`);
}

// ── Solicitudes (sucursal) ───────────────────────────────────────────────────

export async function fetchSolicitudesPendientes(authFetch) {
    const j = await leer(await authFetch(`${BASE}/solicitudes/pendientes`));
    return j.solicitudes;
}

// Una solicitud / envío con sus renglones (la usa el armado de la sucursal y la recepción del depósito)
export async function fetchSolicitud(authFetch, id) {
    return leer(await authFetch(`${BASE}/solicitudes/${id}`));
}

export async function enviarSolicitud(authFetch, id, body) {
    return leer(await postJson(authFetch, `${BASE}/solicitudes/${id}/enviar`, body));
}

// Vencimiento de un lote según Quantio ("YYYY-MM-DD" o null). Es una ayuda: si falla devuelve null, no lanza.
export async function fetchVencimientoLote(authFetch, idProducto, lote) {
    try {
        const r = await authFetch(`${BASE}/lotes/vencimiento?idProducto=${encodeURIComponent(idProducto)}&lote=${encodeURIComponent(lote)}`);
        if (!r.ok) return null;
        const j = await r.json();
        return j?.vencimiento || null;
    } catch { return null; }
}

// ── Envíos ───────────────────────────────────────────────────────────────────

// params: { estado, detalle, sucursal, ... }
export async function fetchEnvios(authFetch, params = {}) {
    return leer(await authFetch(`${BASE}/envios?${new URLSearchParams(params)}`));
}

export async function crearEnvio(authFetch, { sucursal, items }) {
    return leer(await postJson(authFetch, `${BASE}/envios`, { sucursal, items }));
}

export async function recibirEnvio(authFetch, id, body) {
    return leer(await postJson(authFetch, `${BASE}/envios/${id}/recibir`, body));
}

export async function cancelarEnvio(authFetch, id) {
    return leer(await authFetch(`${BASE}/envios/${id}/cancelar`, { method: "POST" }));
}

// Archivo de alta/baja de un envío recibido -> { blob, nombre }
export async function descargarArchivoEnvio(authFetch, id, tipo) {
    const r = await authFetch(`${BASE}/envios/${id}/archivo-${tipo}`);
    if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        const extra = j.productos ? `: ${j.productos.map((p) => p.producto).join(", ")}` : "";
        throw new Error((j.error || "Error") + extra);
    }
    const blob = await r.blob();
    const m = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") || "");
    return { blob, nombre: m ? m[1] : `${tipo}_envio${id}.txt` };
}

// Datos de la hoja impresa de envíos ya recibidos (reimpresión, sin registrar bultos)
export async function fetchHojaEnvios(authFetch, ids) {
    return leer(await authFetch(`${BASE}/envios/imprimir?ids=${ids.join(",")}`), "No se pudo armar la hoja");
}

// Registra la hoja con la cantidad de bultos y devuelve sus datos para imprimir
export async function registrarHoja(authFetch, ids, bultos) {
    return leer(await postJson(authFetch, `${BASE}/envios/hoja`, { ids, bultos }), "No se pudo armar la hoja");
}

// ── Informe de sobrestock (compras / admin) ──────────────────────────────────

export async function fetchSucursales(authFetch) {
    const r = await authFetch(`${API_URL}/api/sucursales`);
    return r.json();
}

// { laboratorios, rubros, subrubros }
export async function fetchFiltros(authFetch) {
    const r = await authFetch(`${BASE}/filtros`);
    return r.json();
}

// params: URLSearchParams con sucursal, minPesos, limite y los filtros
export async function fetchInforme(authFetch, params) {
    const r = await authFetch(`${BASE}/sobrestock?${params}`);
    const j = await r.json();
    if (!r.ok) throw new Error(j.detalle || j.error || "Error");
    return j;
}

// Búsqueda por nombre en Quantio (el mismo servicio que el buscador del inicio) -> [{ idQuantio, descripcion, laboratorio }]
export async function buscarProductosQuantio(authFetch, texto, sucursal) {
    const url = `${API_URL}/api/stock/productos/quantio?busqueda=${encodeURIComponent(texto.replace(/\s+/g, "%"))}&sucursal=${encodeURIComponent(sucursal || "")}`;
    const r = await authFetch(url);
    const j = r.ok ? await r.json() : {};
    return (j.resultados || []).filter((p) => p.idQuantio);
}
