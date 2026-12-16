// features/sobrestock/SolicitudesSucursal.jsx
// Sucursal: bandeja de solicitudes de devolución al depósito (las pide Compras) y armado con pistoleo de código de barras.
// Además del pistoleo, la sucursal informa el lote y vencimiento de lo que manda (así el depósito lo recibe ya cargado).
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { API_URL } from "../../config/api";
import { useAuth } from "../../context/AuthContext";
import { num, fecha, normalizar, pitar, coincide } from "./pistoleo";
import {
    filaVacia, unidadesRetenidas, validarFilas, parseVto, formatearVtoTipeado, vtoAMesAnio,
    sumarUnidad, ajustarUnidades, faseDe, ponerLote, ponerVto, loteAnterior, repetirLoteAnterior,
} from "./lotes";
import BuscarPorNombre from "./BuscarPorNombre";
import LotesLinea from "./LotesLinea";
import "../../styles/solicitudesSobrestock.scss";

// "Queda pendiente": no es un motivo para descartar lo que falta, es dejarlo pendiente. El servidor crea una solicitud nueva con
// el resto, así la sucursal puede mandar de a poco y terminar después.
const MOTIVO_PENDIENTE = "Queda pendiente";
const MOTIVOS = [MOTIVO_PENDIENTE, "No tengo stock físico", "No lo encontré", "Producto vencido o en mal estado", "Otro"];

// ─────────────────────────────────────────────────────────────────────────────
// Armado de UNA solicitud
// ─────────────────────────────────────────────────────────────────────────────
function ArmarSolicitud({ id, onVolver, onTerminada }) {
    const { authFetch } = useAuth();
    const clave = `sbs_armado_${id}`;
    const [sol, setSol] = useState(null);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState(null);
    const [pist, setPist] = useState({});        // itemId -> unidades pistoleadas
    const [motivo, setMotivo] = useState({});    // itemId -> { tipo, texto }
    const [lotesEdit, setLotesEdit] = useState({}); // itemId -> filas de lote que la sucursal cargó (si no cargó, una fila vacía)
    const [codigo, setCodigo] = useState("");
    const [ultimo, setUltimo] = useState(null);  // { ok, texto } resultado del último pistoleo
    const [obs, setObs] = useState("");
    const [enviando, setEnviando] = useState(false);
    const [resaltado, setResaltado] = useState(null);
    const [filtro, setFiltro] = useState("");    // búsqueda por nombre (productos sin código o con código ilegible)
    const entrada = useRef(null);
    // Qué se está pidiendo en el campo único: null = código de barras; { itemId, fase: "lote" | "vto", completando }
    const [modo, setModo] = useState(null);
    // Espejos de estado: el lector escupe códigos muy rápido y cada uno tiene que ver lo que dejó el anterior
    const ultimoRef = useRef(null);   // id del último producto pistoleado (mismo código seguido = otra unidad del mismo lote)
    const pistRef = useRef({});
    const lotesRef = useRef({});
    pistRef.current = pist;
    lotesRef.current = lotesEdit;

    useEffect(() => {
        let vivo = true;
        (async () => {
            try {
                const r = await authFetch(`${API_URL}/api/sobrestock/solicitudes/${id}`);
                const j = await r.json();
                if (!r.ok) throw new Error(j.error || "Error");
                if (!vivo) return;
                setSol(j);
                // Recupera el pistoleo en curso si se cerró la pantalla a medias
                try {
                    const g = JSON.parse(sessionStorage.getItem(clave) || "null");
                    if (g?.pist) setPist(g.pist);
                    if (g?.motivo) setMotivo(g.motivo);
                    if (g?.lotes) setLotesEdit(g.lotes);                } catch { /* sin guardado */ }
            } catch (e) { if (vivo) setError(e.message); }
            finally { if (vivo) setCargando(false); }
        })();
        return () => { vivo = false; };
    }, [id, authFetch, clave]);

    useEffect(() => {
        if (!sol) return;
        try { sessionStorage.setItem(clave, JSON.stringify({ pist, motivo, lotes: lotesEdit })); } catch { /* noop */ }
    }, [pist, motivo, lotesEdit, sol, clave]);

    // Vencimiento de un lote según Quantio ("YYYY-MM-DD" o null). Es una ayuda: si falla, la sucursal lo escribe a mano.
    const buscarVencimiento = useCallback(async (idProducto, lote) => {
        try {
            const r = await authFetch(`${API_URL}/api/sobrestock/lotes/vencimiento?idProducto=${encodeURIComponent(idProducto)}&lote=${encodeURIComponent(lote)}`);
            if (!r.ok) return null;
            const j = await r.json();
            return j?.vencimiento || null;
        } catch { return null; }
    }, [authFetch]);

    // código de barras (normalizado) -> item
    const indice = useMemo(() => {
        const m = new Map();
        (sol?.items || []).forEach((it) => {
            it.codebars.forEach((c) => m.set(normalizar(c), it));
            m.set(normalizar(it.idProducto), it);   // por si tipean el código Plex
        });
        return m;
    }, [sol]);

    const enfocar = () => setTimeout(() => entrada.current?.focus(), 0);

    // Suma una unidad de un producto (viene del pistoleo o de la búsqueda por nombre)
    const aplicarFilas = (it, filas) => {
        const n = { ...lotesRef.current };
        if (filas) n[it.id] = filas; else delete n[it.id];
        lotesRef.current = n; setLotesEdit(n);
    };
    const filasRef = (i) => lotesRef.current[i.id] || [filaVacia(pistRef.current[i.id] || 0)];
    // Productos con unidades armadas a los que todavía les falta lote o vencimiento (en orden de la solicitud)
    const pendientesLote = (excluirId) => items.filter((i) => i.id !== excluirId && i.requiereLote && (pistRef.current[i.id] || 0) > 0 && faseDe(filasRef(i)));

    // Suma una unidad. El mismo producto escaneado seguido = otra unidad del mismo lote (no pide nada). Un producto distinto
    // deja el anterior pendiente de lote/vto sin bloquear: el campo pasa a pedir el lote del que se acaba de pistolear.
    const sumar = (it) => {
        const actual = pistRef.current[it.id] || 0;
        if (actual >= it.cantidadSolicitada) {
            setUltimo({ ok: false, texto: `${it.producto}: ya completaste las ${it.cantidadSolicitada} pedidas` }); pitar(false);
            setResaltado(it.id); return;
        }
        const seguido = ultimoRef.current === it.id;
        ultimoRef.current = it.id;
        pistRef.current = { ...pistRef.current, [it.id]: actual + 1 };
        setPist(pistRef.current);
        let fase = null;
        if (it.requiereLote) {
            const filas = sumarUnidad(lotesRef.current[it.id], actual, seguido);
            aplicarFilas(it, filas);
            fase = faseDe(filas);
        }
        setModo(fase ? { itemId: it.id, fase } : null);
        const falta = fase === "lote" ? " · falta lote y vencimiento" : fase === "vto" ? " · falta vencimiento" : "";
        setUltimo({ ok: true, texto: `${it.producto} · ${actual + 1} de ${it.cantidadSolicitada}${falta}` });
        setResaltado(it.id); pitar(true);
        setFiltro("");   // vuelve la lista completa; la fila se centra cuando ya está visible
        setTimeout(() => document.getElementById(`sbs_fila_${it.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 50);
    };

    const pistolear = (texto) => {
        const c = normalizar(texto);
        if (!c) return;
        const it = indice.get(c);
        if (!it) { setUltimo({ ok: false, texto: `El código ${texto.trim()} no está en esta solicitud` }); pitar(false); return; }
        sumar(it);
    };

    // Enter en el buscador por nombre: si es un código de barras que cayó ahí, se pistolea; si queda un solo producto, suma 1
    const buscarEnter = (texto) => {
        const t = texto.trim();
        if (!t) return;
        if (/^\d{4,}$/.test(t) && indice.has(normalizar(t))) { pistolear(t); enfocar(); return; }
        const hallados = items.filter((i) => coincide(i.producto, t));
        if (hallados.length === 1) { sumar(hallados[0]); enfocar(); return; }
        setUltimo({ ok: false, texto: hallados.length ? `Hay ${hallados.length} productos que coinciden: tocá + en el que corresponda` : `Ningún producto de la solicitud coincide con "${t}"` });
        pitar(false);
    };

    // Cantidad escrita a mano o con +/−: las filas de lote acompañan (suma o resta sobre las últimas)
    const fijar = (it, v) => {
        const n = Math.min(it.cantidadSolicitada, Math.max(0, Math.floor(Number(v) || 0)));
        pistRef.current = { ...pistRef.current, [it.id]: n };
        setPist(pistRef.current);
        ultimoRef.current = null;
        if (it.requiereLote) {
            const filas = n > 0 ? ajustarUnidades(lotesRef.current[it.id], n) : null;
            aplicarFilas(it, filas);
            if (!filas) setModo((m) => (m?.itemId === it.id ? null : m));
        }
    };

    // ── Campo único: código de barras, o el lote / vencimiento del último producto pistoleado ──
    // Termina con un producto: sigue con el próximo pendiente si se estaba recorriendo la lista, si no vuelve a pedir códigos
    const terminarItem = (it) => {
        setModo((m) => {
            if (m?.itemId !== it.id) return m;
            if (!m.completando) return null;
            const sig = pendientesLote(it.id)[0];
            if (!sig) return null;
            setResaltado(sig.id);
            setTimeout(() => document.getElementById(`sbs_fila_${sig.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 50);
            return { itemId: sig.id, fase: faseDe(filasRef(sig)), completando: true };
        });
    };

    const cargarLote = async (it, lote, vtoIso) => {
        const lt = lote.trim().toUpperCase().slice(0, 40);
        const sug = it.lotesSugeridos || [];
        const iso = vtoIso || sug.find((s) => String(s.lote).toUpperCase() === lt)?.vencimiento || null;
        let filas = ponerLote(filasRef(it), iso ? { lote: lt, vto: vtoAMesAnio(iso), vtoAuto: true } : { lote: lt });
        aplicarFilas(it, filas);
        if (iso) {
            setUltimo({ ok: true, texto: `${it.producto} · lote ${lt} · vto ${vtoAMesAnio(iso)}` }); pitar(true);
            terminarItem(it); return;
        }
        setModo((m) => (m?.itemId === it.id ? { ...m, fase: "vto" } : m));
        setUltimo({ ok: true, texto: `${it.producto} · lote ${lt} · falta el vencimiento` });
        // Ayuda: si Quantio conoce el vencimiento de ese lote, se completa solo (y se sigue)
        const buscado = await buscarVencimiento(it.idProducto, lt);
        if (!buscado) return;
        const actual = lotesRef.current[it.id];
        const ult = actual?.[actual.length - 1];
        if (!ult || String(ult.lote).toUpperCase() !== lt || String(ult.vto || "").trim()) return;
        filas = ponerLote(actual, { lote: ult.lote, vto: vtoAMesAnio(buscado), vtoAuto: true });
        aplicarFilas(it, filas);
        setUltimo({ ok: true, texto: `${it.producto} · lote ${lt} · vto ${vtoAMesAnio(buscado)}` });
        terminarItem(it);
    };

    const cargarVto = (it, texto) => {
        const v = formatearVtoTipeado(texto);
        if (!parseVto(v)) { setUltimo({ ok: false, texto: `Vencimiento inválido: escribí mes y año (ej. 0327 = 03/2027)` }); pitar(false); return; }
        aplicarFilas(it, ponerVto(filasRef(it), v));
        setUltimo({ ok: true, texto: `${it.producto} · vto ${v}` }); pitar(true);
        terminarItem(it);
    };

    // "mismo lote que antes": las unidades de la fila activa pasan a la fila del lote anterior
    const repetirLote = (it) => {
        const filas = repetirLoteAnterior(filasRef(it));
        if (!filas) { setUltimo({ ok: false, texto: "Todavía no hay un lote anterior de este producto: escribí el lote" }); pitar(false); return; }
        aplicarFilas(it, filas);
        setUltimo({ ok: true, texto: `${it.producto} · mismo lote que antes` }); pitar(true);
        terminarItem(it);
    };

    const procesarEntrada = (texto) => {
        const t = String(texto || "").trim();
        if (!modoActivo) { pistolear(t); return; }
        const it = itModo;
        if (!t) { if (modoActivo.fase === "lote") repetirLote(it); return; }
        // Un código de barras de esta solicitud siempre es un pistoleo, esté pidiendo lo que esté pidiendo
        const sug = it.lotesSugeridos || [];
        const eligeSugerido = modoActivo.fase === "lote" && /^[1-9]$/.test(t) && sug[Number(t) - 1];
        if (!eligeSugerido && indice.has(normalizar(t))) { pistolear(t); return; }
        if (modoActivo.fase === "lote") {
            if (eligeSugerido) cargarLote(it, sug[Number(t) - 1].lote, sug[Number(t) - 1].vencimiento);
            else cargarLote(it, t);
        } else cargarVto(it, t);
    };

    // Recorre uno por uno los productos que quedaron sin lote/vto
    const completarLotes = () => {
        const lista = pendientesLote();
        if (!lista.length) return;
        const p = lista[0];
        setModo({ itemId: p.id, fase: faseDe(filasRef(p)), completando: true });
        ultimoRef.current = null;
        setFiltro(""); setResaltado(p.id);
        setTimeout(() => document.getElementById(`sbs_fila_${p.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 50);
        enfocar();
    };

    const items = sol?.items || [];
    const itModo = modo ? items.find((i) => i.id === modo.itemId) : null;
    const modoActivo = itModo && (pist[itModo.id] || 0) > 0 ? modo : null;
    const visibles = filtro.trim() ? items.filter((i) => coincide(i.producto, filtro)) : items;
    const totSolic = items.reduce((s, i) => s + i.cantidadSolicitada, 0);
    const totPist = items.reduce((s, i) => s + (pist[i.id] || 0), 0);
    const completas = items.filter((i) => (pist[i.id] || 0) >= i.cantidadSolicitada).length;
    const incompletas = items.filter((i) => (pist[i.id] || 0) < i.cantidadSolicitada);

    const textoMotivo = (i) => {
        const m = motivo[i.id];
        if (!m?.tipo) return "";
        return m.tipo === "Otro" ? (m.texto || "").trim() : m.tipo;
    };
    const faltaMotivo = incompletas.filter((i) => !textoMotivo(i));
    const esPendiente = (i) => motivo[i.id]?.tipo === MOTIVO_PENDIENTE && (pist[i.id] || 0) < i.cantidadSolicitada;
    const pendientes = incompletas.filter(esPendiente);
    const unidPendientes = pendientes.reduce((s, i) => s + (i.cantidadSolicitada - (pist[i.id] || 0)), 0);
    // Atajo: lo que quedó sin armar y todavía no tiene motivo pasa a pendiente de una sola vez (no pisa los motivos ya elegidos)
    const dejarPendienteLoQueFalta = () => setMotivo((prev) => {
        const n = { ...prev };
        faltaMotivo.forEach((i) => { n[i.id] = { tipo: MOTIVO_PENDIENTE }; });
        return n;
    });

    // Lote y vencimiento: solo de lo que se manda y de los productos que lo exigen. Arranca con una fila vacía: los lotes que
    // sugiere Compras NO se cargan solos, la sucursal tiene que elegir uno (o escribirlo) mirando la caja.
    const filasDe = (i) => {
        const p = pist[i.id] || 0;
        if (p <= 0 || !i.requiereLote) return [];
        return lotesEdit[i.id] || [filaVacia(p)];
    };
    const conLote = items.filter((i) => (pist[i.id] || 0) > 0 && i.requiereLote);
    const lotesOk = conLote.filter((i) => validarFilas(filasDe(i), pist[i.id] || 0).ok).length;
    const sinLote = conLote.filter((i) => faseDe(filasDe(i)));

    // Lo que vence antes del mínimo se pistolea pero NO se manda (queda retenido en la sucursal, registrado). El servidor lo
    // vuelve a calcular con su fecha: esto es para que la sucursal lo vea antes de confirmar.
    const vtoMeses = sol?.vtoMinimoMeses ?? 2;
    const retenidasDe = (i) => unidadesRetenidas(filasDe(i), sol?.vtoMinimo);
    const totRet = items.reduce((s, i) => s + retenidasDe(i), 0);
    const totEnviar = totPist - totRet;

    const confirmar = async () => {
        if (faltaMotivo.length) { toast.error(`Indicá el motivo de lo que no mandás (${faltaMotivo.length} producto${faltaMotivo.length > 1 ? "s" : ""})`); return; }
        const lotesPorItem = new Map();
        for (const i of conLote) {
            const v = validarFilas(filasDe(i), pist[i.id] || 0);
            if (!v.ok) {
                toast.error(`${i.producto}: ${v.error}`);
                setFiltro(""); setResaltado(i.id);
                setTimeout(() => document.getElementById(`sbs_fila_${i.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 50);
                return;
            }
            lotesPorItem.set(i.id, v.lotes);
        }
        const sinNada = totEnviar === 0;
        // Dejar algo pendiente solo tiene sentido si sale algo ahora: si no se armó nada, la solicitud simplemente sigue pendiente
        if (sinNada && pendientes.length) { toast.error("Todavía no armaste nada para mandar: la solicitud sigue pendiente. Pistoleá lo que tengas y dejá el resto pendiente."); return; }
        const avisoPend = pendientes.length ? `\nQuedan pendientes ${num(unidPendientes)} u. de ${pendientes.length} producto${pendientes.length > 1 ? "s" : ""}: te van a quedar en una solicitud nueva para armar después.` : "";
        const avisoRet = totRet > 0 ? `\n${num(totRet)} u. NO se mandan porque vencen en menos de ${vtoMeses} meses: dejalas en la sucursal (quedan registradas).` : "";
        const msg = sinNada
            ? (totPist === 0
                ? "No pistoleaste ningún producto: la solicitud se va a cerrar SIN envío. ¿Confirmás?"
                : `Todo lo que pistoleaste vence en menos de ${vtoMeses} meses: la solicitud se va a cerrar SIN envío.${avisoRet}\n¿Confirmás?`)
            : `¿Confirmás el envío de ${num(totEnviar)} de ${num(totSolic)} unidades al depósito?${avisoRet}${avisoPend}${incompletas.length - pendientes.length > 0 ? `\nHay ${incompletas.length - pendientes.length} producto(s) con menos de lo pedido.` : ""}`;
        if (!window.confirm(msg)) return;
        setEnviando(true);
        try {
            const r = await authFetch(`${API_URL}/api/sobrestock/solicitudes/${id}/enviar`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    observaciones: obs.trim() || undefined,
                    items: items.map((i) => {
                        const pendiente = esPendiente(i);
                        return { id: i.id, cantidad: pist[i.id] || 0, pendiente: pendiente || undefined, motivo: pendiente ? undefined : (textoMotivo(i) || undefined), lotes: lotesPorItem.get(i.id) };
                    }),
                }),
            });
            const j = await r.json();
            if (!r.ok) throw new Error(j.error || "Error");
            try { sessionStorage.removeItem(clave); } catch { /* noop */ }
            toast.success(j.estado === "enviado"
                ? `Envío registrado. Imprimí la hoja y mandala con la mercadería al depósito.${j.pendiente ? ` Lo que falta quedó pendiente en la solicitud #${j.pendiente.envioId}.` : ""}`
                : "Solicitud cerrada sin envío.");
            window.dispatchEvent(new Event("sobrestock:actualizar"));
            onTerminada(j);
        } catch (e) {
            toast.error(e.message);
        } finally {
            setEnviando(false);
        }
    };

    if (cargando) return <div className="sbs_msg">Cargando solicitud…</div>;
    if (error) return <div className="sbs_msg sbs_msg--err">{error} <button className="sbs_btn sbs_btn--sec" onClick={onVolver}>Volver</button></div>;
    if (sol.estado !== "solicitado") {
        return <div className="sbs_msg">Esta solicitud ya fue {sol.estado === "enviado" ? "enviada" : sol.estado}. <button className="sbs_btn sbs_btn--sec" onClick={onVolver}>Volver</button></div>;
    }

    return (
        <div className="sol">
            <div className="sol_cab">
                <button type="button" className="sbs_btn sbs_btn--sec sol_volver" onClick={onVolver}>‹ Volver</button>
                <div>
                    <h2>Solicitud #{sol.id}</h2>
                    <span className="sol_meta">Pedida por {sol.solicitadoPor || "Compras"} · {fecha(sol.solicitadoAt)}</span>
                </div>
            </div>
            {sol.observaciones && <div className="sol_nota">💬 {sol.observaciones}</div>}

            <div className={`sol_scan ${modoActivo ? "sol_scan--dato" : ""}`}>
                <label htmlFor="sbs_scan">
                    {!modoActivo && "Pistoleá el código de barras de cada producto"}
                    {modoActivo?.fase === "lote" && <>Lote de <b>{itModo.producto}</b></>}
                    {modoActivo?.fase === "vto" && <>Vencimiento de <b>{itModo.producto}</b> (MM/AAAA)</>}
                </label>
                <input
                    id="sbs_scan" ref={entrada} autoFocus type="text" inputMode={modoActivo?.fase === "lote" ? "text" : "numeric"} autoComplete="off" value={codigo}
                    onChange={(e) => setCodigo(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") { e.preventDefault(); procesarEntrada(codigo); setCodigo(""); enfocar(); }
                        else if (e.key === "Escape" && modoActivo) { setModo(null); setCodigo(""); }
                    }}
                    placeholder={!modoActivo ? "Apuntá el lector acá…" : modoActivo.fase === "lote" ? "Escribí el lote… o pistoleá el siguiente producto" : "Ej: 0327… o pistoleá el siguiente producto"}
                />
                {modoActivo?.fase === "lote" && (() => {
                    const sug = itModo.lotesSugeridos || [];
                    const ant = loteAnterior(filasRef(itModo));
                    return (sug.length > 0 || ant) ? (
                        <div className="sol_scan_sug">
                            {ant && <button type="button" className="sbs_btn sbs_btn--sec" onClick={() => { repetirLote(itModo); enfocar(); }}>↵ Mismo lote que antes: {ant.lote}</button>}
                            {sug.map((s, k) => (
                                <button key={`${s.lote}|${s.vencimiento}`} type="button" className="sbs_btn sbs_btn--sec" onClick={() => { cargarLote(itModo, s.lote, s.vencimiento); enfocar(); }}>
                                    <b>{k + 1 <= 9 ? k + 1 : "·"}</b> {s.lote}{s.vencimiento ? ` · ${vtoAMesAnio(s.vencimiento)}` : ""}
                                </button>
                            ))}
                        </div>
                    ) : null;
                })()}
                {modoActivo && <div className="sol_scan_ayuda">Tocá Esc o pistoleá otro producto para dejar el lote para después.</div>}
                {ultimo && <div className={`sol_ultimo ${ultimo.ok ? "ok" : "err"}`}>{ultimo.ok ? "✔" : "✖"} {ultimo.texto}</div>}
            </div>

            {sinLote.length > 0 && (
                <div className="sol_pendiente_atajo">
                    <span>Falta lote y vencimiento en <b>{sinLote.length}</b> producto{sinLote.length > 1 ? "s" : ""}. No podés enviar hasta completarlos.</span>
                    <button type="button" className="sbs_btn sbs_btn--sec" onClick={completarLotes}>Completar uno por uno</button>
                </div>
            )}

            <BuscarPorNombre id="sbs_buscar" valor={filtro} onChange={setFiltro} onEnter={buscarEnter} visibles={visibles.length} total={items.length} />

            <div className="sol_kpis">
                <div><span>Pistoleadas</span><b>{num(totPist)}</b><small> de {num(totSolic)} u.</small></div>
                <div><span>Líneas completas</span><b>{completas}</b><small> de {items.length}</small></div>
                {conLote.length > 0 && <div><span>Lote y vencimiento</span><b>{lotesOk}</b><small> de {conLote.length} líneas</small></div>}
                {totRet > 0 && <div className="sol_kpi_ret"><span>No se mandan (vto. &lt; {vtoMeses} meses)</span><b>{num(totRet)}</b><small> u.</small></div>}
                <div className="sol_barra"><i style={{ width: `${totSolic ? Math.min(100, (100 * totPist) / totSolic) : 0}%` }} /></div>
            </div>

            {faltaMotivo.length > 0 && (
                <div className="sol_pendiente_atajo">
                    <span>Te faltan <b>{faltaMotivo.length}</b> producto{faltaMotivo.length > 1 ? "s" : ""} por completar o justificar. ¿No te dio el tiempo? Mandá lo que ya armaste y dejá el resto para después.</span>
                    <button type="button" className="sbs_btn sbs_btn--sec" onClick={dejarPendienteLoQueFalta}>Dejar pendiente lo que falta</button>
                </div>
            )}
            {pendientes.length > 0 && (
                <div className="sol_nota">🕓 Quedan pendientes <b>{num(unidPendientes)}</b> u. de {pendientes.length} producto{pendientes.length > 1 ? "s" : ""}: al confirmar se crea una solicitud nueva con ese resto para armarlo después.</div>
            )}

            <div className="sbs_tabla_wrap">
                <table className="sbs_tabla sol_tabla">
                    <thead>
                        <tr><th>Producto</th><th className="n">Pedido</th><th className="n">Pistoleado</th><th>Si mandás menos, ¿por qué?</th></tr>
                    </thead>
                    <tbody>
                        {!visibles.length && <tr><td colSpan="4" className="vacio">Ningún producto coincide con “{filtro.trim()}”.</td></tr>}
                        {visibles.map((i) => {
                            const p = pist[i.id] || 0;
                            const completa = p >= i.cantidadSolicitada;
                            const m = motivo[i.id] || {};
                            const filas = filasDe(i);
                            const ret = retenidasDe(i);
                            return (
                                <Fragment key={i.id}>
                                <tr id={`sbs_fila_${i.id}`} className={`${completa ? "sol_ok" : ""} ${resaltado === i.id ? "sol_res" : ""}`}>
                                    <td>
                                        {i.producto}
                                        {i.codebars.length > 0 && <small className="sol_ident" title="Código de barras">EAN {i.codebars.find((c) => /^\d{13}$/.test(c)) || i.codebars[0]}</small>}
                                        {i.troquel && <small className="sol_ident" title="Troquel">Troquel {i.troquel}</small>}
                                        {!i.codebars.length && <small className="sbs_tag" title="Sin código de barras en Plex: buscalo por nombre y cargá la cantidad a mano">sin código</small>}
                                        {ret > 0 && <small className="sbs_tag sol_lotes_venc" title={`Vencen en menos de ${vtoMeses} meses: no se mandan, quedan registradas`}>{ret} u. no se mandan</small>}
                                    </td>
                                    <td className="n"><b>{i.cantidadSolicitada}</b></td>
                                    <td className="n">
                                        <div className="sol_cant">
                                            <button type="button" onClick={() => fijar(i, p - 1)} disabled={p <= 0}>−</button>
                                            <input type="number" min="0" max={i.cantidadSolicitada} value={p} onChange={(e) => fijar(i, e.target.value)} />
                                            <button type="button" onClick={() => fijar(i, p + 1)} disabled={completa}>+</button>
                                        </div>
                                    </td>
                                    <td>
                                        {completa ? <span className="sol_check">Completo</span> : (
                                            <div className="sol_motivo">
                                                <select value={m.tipo || ""} onChange={(e) => setMotivo({ ...motivo, [i.id]: { ...m, tipo: e.target.value } })}>
                                                    <option value="">— Elegí un motivo —</option>
                                                    {MOTIVOS.map((x) => <option key={x} value={x}>{x}</option>)}
                                                </select>
                                                {m.tipo === "Otro" && (
                                                    <input type="text" maxLength={120} value={m.texto || ""} placeholder="Escribí el motivo"
                                                        onChange={(e) => setMotivo({ ...motivo, [i.id]: { ...m, texto: e.target.value } })} />
                                                )}
                                            </div>
                                        )}
                                    </td>
                                </tr>
                                {p > 0 && i.requiereLote && (
                                    <tr className={`sol_lotes_tr ${resaltado === i.id ? "sol_res" : ""}`}>
                                        <td colSpan="4">
                                            <LotesLinea
                                                item={i} cantidad={p} filas={filas} buscarVencimiento={buscarVencimiento}
                                                vtoMinimo={sol.vtoMinimo} vtoMinimoMeses={vtoMeses}
                                                onCambiar={(nuevas) => setLotesEdit((prev) => ({ ...prev, [i.id]: nuevas }))}                                            />
                                        </td>
                                    </tr>
                                )}
                                </Fragment>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            <div className="sbs_barra sol_pie">
                <input type="text" maxLength={150} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Comentario para el depósito (opcional)" />
                <button type="button" className="sbs_btn" disabled={enviando} onClick={confirmar}>
                    {enviando ? "Enviando…" : `Confirmar envío (${num(totEnviar)} u.)`}
                </button>
            </div>
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// Bandeja: solicitudes pendientes de armar
// ─────────────────────────────────────────────────────────────────────────────
export default function SolicitudesSucursal({ onIrAEnvios }) {
    const { authFetch } = useAuth();
    const [lista, setLista] = useState(null);
    const [error, setError] = useState(null);
    const [armando, setArmando] = useState(null);

    const cargar = useCallback(async () => {
        try {
            const r = await authFetch(`${API_URL}/api/sobrestock/solicitudes/pendientes`);
            const j = await r.json();
            if (!r.ok) throw new Error(j.error || "Error");
            setLista(j.solicitudes); setError(null);
        } catch (e) { setError(e.message); }
    }, [authFetch]);

    useEffect(() => { cargar(); }, [cargar]);

    if (armando) {
        // Al terminar pasa el resultado ({ id, estado }) para ofrecer imprimir la hoja del envío
        return <ArmarSolicitud id={armando} onVolver={() => { setArmando(null); cargar(); }} onTerminada={(r) => { setArmando(null); cargar(); onIrAEnvios?.(r); }} />;
    }

    return (
        <div className="sol">
            {error && <div className="sbs_msg sbs_msg--err">{error}</div>}
            {lista === null && !error && <div className="sbs_msg">Cargando…</div>}
            {lista && !lista.length && (
                <div className="sol_vacio">
                    <b>No tenés solicitudes pendientes.</b>
                    <span>Cuando Compras te pida devolver mercadería al depósito, te va a aparecer acá y en el menú.</span>
                </div>
            )}
            <div className="sol_lista">
                {(lista || []).map((s) => (
                    <div key={s.id} className="sol_card">
                        <div>
                            <h3>Solicitud #{s.id}</h3>
                            <span className="sol_meta">Pedida por {s.solicitado_por || "Compras"} · {fecha(s.solicitado_at)}</span>
                            <div className="sol_cifras"><b>{s.total_renglones}</b> productos · <b>{num(s.total_unidades)}</b> unidades</div>
                            {s.observaciones && <div className="sol_nota">💬 {s.observaciones}</div>}
                        </div>
                        <button type="button" className="sbs_btn" onClick={() => setArmando(s.id)}>Armar</button>
                    </div>
                ))}
            </div>
        </div>
    );
}
