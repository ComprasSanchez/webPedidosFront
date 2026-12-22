// features/sobrestock/hooks/useArmarSolicitud.js
// Armado de UNA solicitud en la sucursal: pistoleo del código de barras, lote y vencimiento de lo que se manda, motivos de lo que
// falta y confirmación del envío. La pantalla (ArmarSolicitud) solo dibuja lo que devuelve este hook.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "../../../context/AuthContext";
import { enviarSolicitud, fetchVencimientoLote } from "../../../services/sobrestock";
import { MOTIVO_PENDIENTE } from "../constants";
import {
    filaVacia, unidadesRetenidas, validarFilas, parseVto, formatearVtoTipeado, vtoAMesAnio,
    sumarUnidad, ajustarUnidades, faseDe, ponerLote, ponerVto, repetirLoteAnterior,
} from "../logic/lotes";
import { textoMotivo } from "../logic/motivos";
import { num } from "../utils/formato";
import { normalizar, pitar, coincide, centrarFila } from "../utils/pistoleo";
import useSolicitudBorrador from "./useSolicitudBorrador";

export default function useArmarSolicitud(id, onTerminada) {
    const { authFetch } = useAuth();
    const { sol, cargando, error, pist, setPist, motivo, setMotivo, lotesEdit, setLotesEdit, limpiarBorrador } = useSolicitudBorrador(id);

    const [codigo, setCodigo] = useState("");
    const [codigoVto, setCodigoVto] = useState("");   // vencimiento tipeado (segundo campo, a la derecha del lote)
    const [ultimo, setUltimo] = useState(null);       // { ok, texto } resultado del último pistoleo
    const [obs, setObs] = useState("");
    const [enviando, setEnviando] = useState(false);
    const [resaltado, setResaltado] = useState(null);
    const [filtro, setFiltro] = useState("");         // búsqueda por nombre (productos sin código o con código ilegible)
    const entrada = useRef(null);
    const entradaVto = useRef(null);
    // Qué se está pidiendo en el campo único: null = código de barras; { itemId, fase: "lote" | "vto", completando }
    const [modo, setModo] = useState(null);
    const [modalFalta, setModalFalta] = useState(false);       // aviso al confirmar: hay productos sin completar ni justificar
    const [seguirConfirmando, setSeguirConfirmando] = useState(false);
    // Espejos de estado: el lector escupe códigos muy rápido y cada uno tiene que ver lo que dejó el anterior
    const ultimoRef = useRef(null);   // id del último producto pistoleado (mismo código seguido = otra unidad del mismo lote)
    const pistRef = useRef({});
    const lotesRef = useRef({});
    pistRef.current = pist;
    lotesRef.current = lotesEdit;

    const items = useMemo(() => sol?.items || [], [sol]);

    // Vencimiento de un lote según Quantio. Es una ayuda: si falla, la sucursal lo escribe a mano.
    const buscarVencimiento = useCallback((idProducto, lote) => fetchVencimientoLote(authFetch, idProducto, lote), [authFetch]);

    // código de barras (normalizado) -> item
    const indice = useMemo(() => {
        const m = new Map();
        items.forEach((it) => {
            it.codebars.forEach((c) => m.set(normalizar(c), it));
            m.set(normalizar(it.idProducto), it);   // por si tipean el código Plex
        });
        return m;
    }, [items]);

    const itModo = modo ? items.find((i) => i.id === modo.itemId) : null;
    const modoActivo = itModo && (pist[itModo.id] || 0) > 0 ? modo : null;

    const faseRef = useRef(null);   // paso actual del campo (para devolver el cursor al campo que corresponde)
    faseRef.current = modoActivo?.fase || null;
    const enfocar = () => setTimeout(() => (faseRef.current === "vto" ? entradaVto : entrada).current?.focus(), 0);

    // ── Lotes de cada producto ──
    const aplicarFilas = (it, filas) => {
        const n = { ...lotesRef.current };
        if (filas) n[it.id] = filas; else delete n[it.id];
        lotesRef.current = n; setLotesEdit(n);
    };
    const filasRef = (i) => lotesRef.current[i.id] || [filaVacia(pistRef.current[i.id] || 0)];
    // Lote y vencimiento: solo de lo que se manda y de los productos que lo exigen. Arranca con una fila vacía: los lotes que
    // sugiere Compras NO se cargan solos, la sucursal tiene que elegir uno (o escribirlo) mirando la caja.
    const filasDe = (i) => {
        const p = pist[i.id] || 0;
        if (p <= 0 || !i.requiereLote) return [];
        return lotesEdit[i.id] || [filaVacia(p)];
    };
    // Productos con unidades armadas a los que todavía les falta lote o vencimiento (en orden de la solicitud)
    const pendientesLote = (excluirId) => items.filter((i) => i.id !== excluirId && i.requiereLote && (pistRef.current[i.id] || 0) > 0 && faseDe(filasRef(i)));

    // Suma una unidad (viene del pistoleo o de la búsqueda por nombre). El mismo producto escaneado seguido = otra unidad del
    // mismo lote (no pide nada). Un producto distinto deja el anterior pendiente de lote/vto sin bloquear: el campo pasa a pedir
    // el lote del que se acaba de pistolear.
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
        centrarFila(`sbs_fila_${it.id}`);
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
            centrarFila(`sbs_fila_${sig.id}`);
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

    const cancelarModo = () => { setModo(null); setCodigo(""); setCodigoVto(""); };

    // Tocar una fila de la lista: pasa a ser el producto en curso y, si le falta lote o vencimiento, el campo lo pide
    const elegirDeLista = (i) => {
        setResaltado(i.id);
        ultimoRef.current = null;
        const fase = i.requiereLote && (pistRef.current[i.id] || 0) > 0 ? faseDe(filasRef(i)) : null;
        setModo(fase ? { itemId: i.id, fase } : null);
        setCodigo("");
        enfocar();
    };

    // Recorre uno por uno los productos que quedaron sin lote/vto
    const completarLotes = () => {
        const lista = pendientesLote();
        if (!lista.length) return;
        const p = lista[0];
        setModo({ itemId: p.id, fase: faseDe(filasRef(p)), completando: true });
        ultimoRef.current = null;
        setFiltro(""); setResaltado(p.id);
        centrarFila(`sbs_fila_${p.id}`);
        enfocar();
    };

    // ── Totales y estado de cada línea ──
    const visibles = filtro.trim() ? items.filter((i) => coincide(i.producto, filtro)) : items;
    const totSolic = items.reduce((s, i) => s + i.cantidadSolicitada, 0);
    const totPist = items.reduce((s, i) => s + (pist[i.id] || 0), 0);
    const completas = items.filter((i) => (pist[i.id] || 0) >= i.cantidadSolicitada).length;
    const incompletas = items.filter((i) => (pist[i.id] || 0) < i.cantidadSolicitada);

    const motivoDe = (i) => textoMotivo(motivo[i.id]);
    const faltaMotivo = incompletas.filter((i) => !motivoDe(i));
    const esPendiente = (i) => motivo[i.id]?.tipo === MOTIVO_PENDIENTE && (pist[i.id] || 0) < i.cantidadSolicitada;
    const pendientes = incompletas.filter(esPendiente);
    const unidPendientes = pendientes.reduce((s, i) => s + (i.cantidadSolicitada - (pist[i.id] || 0)), 0);
    // Atajo: lo que quedó sin armar y todavía no tiene motivo pasa a pendiente de una sola vez (no pisa los motivos ya elegidos)
    const dejarPendienteLoQueFalta = () => setMotivo((prev) => {
        const n = { ...prev };
        faltaMotivo.forEach((i) => { n[i.id] = { tipo: MOTIVO_PENDIENTE }; });
        return n;
    });

    const conLote = items.filter((i) => (pist[i.id] || 0) > 0 && i.requiereLote);
    const lotesOk = conLote.filter((i) => validarFilas(filasDe(i), pist[i.id] || 0).ok).length;
    const sinLote = conLote.filter((i) => faseDe(filasDe(i)));
    // Producto en curso (el último pistoleado o el que se tocó en la lista) y estado de cada fila de la lista
    const actual = items.find((i) => i.id === resaltado) || null;
    const estadoDe = (i) => {
        const p = pist[i.id] || 0;
        if (p > 0 && i.requiereLote && faseDe(filasDe(i))) return { t: "Falta lote", c: "lote" };
        if (i.cantidadSolicitada <= 0) return { t: "Nada para mandar", c: "mot" };   // el stock de hoy no alcanza para lo que debe quedar
        if (p >= i.cantidadSolicitada) return { t: "Completo", c: "ok" };
        const mt = motivoDe(i);
        if (mt) return { t: mt === MOTIVO_PENDIENTE ? "Pendiente" : mt, c: "mot" };
        return p > 0 ? { t: "Incompleto", c: "inc" } : { t: "", c: "" };
    };

    // Lo que vence antes del mínimo se pistolea pero NO se manda (queda retenido en la sucursal, registrado). El servidor lo
    // vuelve a calcular con su fecha: esto es para que la sucursal lo vea antes de confirmar.
    const vtoMeses = sol?.vtoMinimoMeses ?? 2;
    const retenidasDe = (i) => unidadesRetenidas(filasDe(i), sol?.vtoMinimo);
    const totRet = items.reduce((s, i) => s + retenidasDe(i), 0);
    const totEnviar = totPist - totRet;

    const confirmar = async () => {
        if (faltaMotivo.length) { setModalFalta(true); return; }
        const lotesPorItem = new Map();
        for (const i of conLote) {
            const v = validarFilas(filasDe(i), pist[i.id] || 0);
            if (!v.ok) {
                toast.error(`${i.producto}: ${v.error}`);
                setFiltro(""); setResaltado(i.id);
                centrarFila(`sbs_fila_${i.id}`);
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
            const j = await enviarSolicitud(authFetch, id, {
                observaciones: obs.trim() || undefined,
                items: items.map((i) => {
                    const pendiente = esPendiente(i);
                    return { id: i.id, pedido: i.cantidadSolicitada, cantidad: pist[i.id] || 0, pendiente: pendiente || undefined, motivo: pendiente ? undefined : (motivoDe(i) || undefined), lotes: lotesPorItem.get(i.id) };
                }),
            });
            limpiarBorrador();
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

    // "Dejar pendiente y seguir": los motivos se cargan y recién con el estado nuevo se vuelve a confirmar
    const dejarPendienteYContinuar = () => { dejarPendienteLoQueFalta(); setModalFalta(false); setSeguirConfirmando(true); };
    const cerrarModalFalta = () => { setModalFalta(false); enfocar(); };

    // El mensaje del último pistoleo dura unos segundos y se va (si queda fijo confunde con el estado real de la lista)
    useEffect(() => {
        if (!ultimo) return undefined;
        const t = setTimeout(() => setUltimo(null), ultimo.ok ? 3000 : 5000);
        return () => clearTimeout(t);
    }, [ultimo]);

    // El cursor acompaña el paso: lote -> vencimiento -> de nuevo el código de barras
    const pasoFoco = modoActivo ? `${modoActivo.itemId}:${modoActivo.fase}` : "codigo";
    useEffect(() => {
        const t = setTimeout(() => (pasoFoco.endsWith(":vto") ? entradaVto : entrada).current?.focus(), 0);
        return () => clearTimeout(t);
    }, [pasoFoco]);

    useEffect(() => {
        if (seguirConfirmando && faltaMotivo.length === 0) { setSeguirConfirmando(false); confirmar(); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [seguirConfirmando, faltaMotivo.length]);

    return {
        // carga
        sol, cargando, error, items,
        // campo único de pistoleo
        entrada, entradaVto, codigo, setCodigo, codigoVto, setCodigoVto, ultimo, modoActivo, itModo,
        procesarEntrada, cancelarModo, enfocar, repetirLote, cargarLote, filasRef,
        // búsqueda por nombre y lista
        filtro, setFiltro, buscarEnter, visibles, resaltado, elegirDeLista, estadoDe,
        // producto en curso
        actual, pist, motivo, setMotivo, fijar, filasDe, retenidasDe, buscarVencimiento, setLotesEdit, vtoMeses,
        // totales y avisos
        totSolic, totPist, completas, conLote, lotesOk, totRet, totEnviar, sinLote, completarLotes, pendientes, unidPendientes,
        // confirmación
        obs, setObs, enviando, confirmar, modalFalta, faltaMotivo, dejarPendienteYContinuar, cerrarModalFalta,
    };
}
