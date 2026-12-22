// features/sobrestock/hooks/useRecibirEnvio.js
// Recepción en el depósito de UN envío: pistoleo de lo que llega contra lo que la sucursal dijo que mandó, motivos de las
// diferencias, bultos de la hoja y confirmación. El avance se guarda en sessionStorage por si se cierra la pantalla a medias.
import { useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "../../../context/AuthContext";
import { fetchSolicitud, recibirEnvio } from "../../../services/sobrestock";
import { textoMotivo } from "../logic/motivos";
import { borrarBorrador, guardarBorrador, leerBorrador } from "../utils/borrador";
import { num } from "../utils/formato";
import { normalizar, pitar, coincide, centrarFila } from "../utils/pistoleo";

export default function useRecibirEnvio(id, onTerminada) {
    const { authFetch } = useAuth();
    const clave = `sbs_recepcion_${id}`;
    const [env, setEnv] = useState(null);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState(null);
    const [pist, setPist] = useState({});        // itemId -> unidades pistoleadas (productos sin lotes)
    const [porLote, setPorLote] = useState({});  // loteId -> unidades recibidas de ese lote (productos con lotes)
    const [motivo, setMotivo] = useState({});    // itemId -> { tipo, texto }
    const [codigo, setCodigo] = useState("");
    const [ultimo, setUltimo] = useState(null);  // { ok, texto } resultado del último pistoleo
    const [obs, setObs] = useState("");
    const [bultos, setBultos] = useState("");    // bultos que contó el depósito (obligatorio)
    const [guardando, setGuardando] = useState(false);
    const [resaltado, setResaltado] = useState(null);
    const [filtro, setFiltro] = useState("");    // búsqueda por nombre (productos sin código o con código ilegible)
    const entrada = useRef(null);

    useEffect(() => {
        let vivo = true;
        (async () => {
            try {
                const j = await fetchSolicitud(authFetch, id);
                if (!vivo) return;
                setEnv(j);
                // Recupera el pistoleo en curso si se cerró la pantalla a medias
                const g = leerBorrador(clave);
                if (g?.pist) setPist(g.pist);
                if (g?.porLote) setPorLote(g.porLote);
                if (g?.motivo) setMotivo(g.motivo);
                if (g?.bultos !== undefined && g?.bultos !== "") setBultos(String(g.bultos));
            } catch (e) { if (vivo) setError(e.message); }
            finally { if (vivo) setCargando(false); }
        })();
        return () => { vivo = false; };
    }, [id, authFetch, clave]);

    useEffect(() => {
        if (!env) return;
        guardarBorrador(clave, { pist, porLote, motivo, bultos });
    }, [pist, porLote, motivo, bultos, env, clave]);

    // Solo se controlan las líneas que la sucursal efectivamente mandó
    const items = useMemo(() => (env?.items || []).filter((i) => i.cantidadEnviada > 0), [env]);

    // código de barras (normalizado) -> item
    const indice = useMemo(() => {
        const m = new Map();
        items.forEach((it) => {
            it.codebars.forEach((c) => m.set(normalizar(c), it));
            m.set(normalizar(it.idProducto), it);   // por si tipean el código Plex
        });
        return m;
    }, [items]);

    const enfocar = () => setTimeout(() => entrada.current?.focus(), 0);

    // Unidades recibidas de un producto: la suma de sus lotes (si los tiene) o lo pistoleado
    const recibidoDe = (i) => (i.lotes?.length ? i.lotes.reduce((s, l) => s + (porLote[l.id] || 0), 0) : (pist[i.id] || 0));

    // Suma una unidad de un producto (viene del pistoleo o de la búsqueda por nombre)
    const sumar = (it) => {
        const actual = recibidoDe(it);
        if (actual >= it.cantidadEnviada) {
            setUltimo({ ok: false, texto: `${it.producto}: la sucursal registró ${it.cantidadEnviada} y ya las pistoleaste. Si llegó más, avisá a Compras.` }); pitar(false);
            setResaltado(it.id); return;
        }
        if (it.lotes?.length) {
            // El código de barras no dice de qué lote es: se llena primero el lote que vence antes (si llega todo, queda exacto;
            // si falta algo de un lote en particular, se corrige con los botones de cada lote)
            const l = it.lotes.find((x) => (porLote[x.id] || 0) < x.cantidad);
            setPorLote((p) => ({ ...p, [l.id]: (p[l.id] || 0) + 1 }));
            setUltimo({ ok: true, texto: `${it.producto} · lote ${l.lote} · ${actual + 1} de ${it.cantidadEnviada}` });
        } else {
            setPist((p) => ({ ...p, [it.id]: actual + 1 }));
            setUltimo({ ok: true, texto: `${it.producto} · ${actual + 1} de ${it.cantidadEnviada}` });
        }
        setResaltado(it.id); pitar(true);
        setFiltro("");   // vuelve la lista completa; la fila se centra cuando ya está visible
        centrarFila(`sbs_rec_fila_${it.id}`);
    };

    const pistolear = (texto) => {
        const c = normalizar(texto);
        if (!c) return;
        const it = indice.get(c);
        if (!it) { setUltimo({ ok: false, texto: `El código ${texto.trim()} no está en este envío` }); pitar(false); return; }
        sumar(it);
    };

    // Enter en el buscador por nombre: si es un código de barras que cayó ahí, se pistolea; si queda un solo producto, suma 1
    const buscarEnter = (texto) => {
        const t = texto.trim();
        if (!t) return;
        if (/^\d{4,}$/.test(t) && indice.has(normalizar(t))) { pistolear(t); enfocar(); return; }
        const hallados = items.filter((i) => coincide(i.producto, t));
        if (hallados.length === 1) { sumar(hallados[0]); enfocar(); return; }
        setUltimo({ ok: false, texto: hallados.length ? `Hay ${hallados.length} productos que coinciden: tocá + en el que corresponda` : `Ningún producto del envío coincide con "${t}"` });
        pitar(false);
    };

    // Enter en el campo del lector
    const procesarCodigo = (texto) => { pistolear(texto); setCodigo(""); enfocar(); };

    const fijar = (it, v) => setPist((p) => ({ ...p, [it.id]: Math.min(it.cantidadEnviada, Math.max(0, Math.floor(Number(v) || 0))) }));
    const fijarLote = (l, v) => setPorLote((p) => ({ ...p, [l.id]: Math.min(l.cantidad, Math.max(0, Math.floor(Number(v) || 0))) }));

    const visibles = filtro.trim() ? items.filter((i) => coincide(i.producto, filtro)) : items;
    const totEnv = items.reduce((s, i) => s + i.cantidadEnviada, 0);
    const totPist = items.reduce((s, i) => s + recibidoDe(i), 0);
    const completas = items.filter((i) => recibidoDe(i) >= i.cantidadEnviada).length;
    const conDiferencia = items.filter((i) => recibidoDe(i) < i.cantidadEnviada);

    const motivoDe = (i) => textoMotivo(motivo[i.id]);
    const faltaMotivo = conDiferencia.filter((i) => !motivoDe(i));

    // Hoja en la que viaja el envío (la sucursal declaró los bultos al armarla). Se cuentan una vez por hoja: si ya se recibió otro envío
    // de la misma hoja, los bultos ya están contados y no se piden de nuevo.
    const hoja = env?.hoja || null;
    const pideBultos = !!hoja && hoja.bultosRecibidos == null;
    const hermanos = (hoja?.envios || []).filter((x) => x !== env?.id);

    const confirmar = async () => {
        if (faltaMotivo.length) { toast.error(`Indicá el motivo de lo que no llegó (${faltaMotivo.length} producto${faltaMotivo.length > 1 ? "s" : ""})`); return; }
        // Bultos de la hoja: se cuentan UNA sola vez (con el primer envío de la hoja que se recibe), aparte del control producto por producto.
        // 0 solo si de este envío no llegó nada.
        let nBultos;
        let avisoBultos = "";
        if (pideBultos) {
            nBultos = bultos === "" ? NaN : Number(bultos);
            if (!Number.isInteger(nBultos) || nBultos < 0 || (nBultos === 0 && totPist > 0)) {
                toast.error(totPist === 0 ? "Indicá cuántos bultos de la hoja llegaron (0 si no llegó ninguno)" : "Indicá cuántos bultos de la hoja recibiste");
                document.getElementById("sbs_bultos_rec")?.focus();
                return;
            }
            const declarados = hoja.bultosEnviados;
            if (nBultos !== declarados) avisoBultos = `\nOjo: la sucursal declaró ${declarados} bulto${declarados > 1 ? "s" : ""} y vos contaste ${nBultos}.`;
        }
        const msg = totPist === 0
            ? `No pistoleaste ningún producto: se va a registrar que NO llegó nada.${avisoBultos}\n¿Confirmás?`
            : `¿Confirmás la recepción de ${num(totPist)} de ${num(totEnv)} unidades?${conDiferencia.length ? `\nHay ${conDiferencia.length} producto(s) con diferencia: ${num(totEnv - totPist)} unidad(es) faltantes.` : ""}${avisoBultos}`;
        if (!window.confirm(msg)) return;
        setGuardando(true);
        try {
            const j = await recibirEnvio(authFetch, id, {
                observaciones: obs.trim() || undefined,
                bultos: pideBultos ? nBultos : undefined,
                items: items.map((i) => ({
                    id: i.id,
                    cantidadRecibida: recibidoDe(i),
                    lotes: i.lotes?.length ? i.lotes.map((l) => ({ id: l.id, cantidadRecibida: porLote[l.id] || 0 })) : undefined,
                    motivo: motivoDe(i) || undefined,
                })),
            });
            borrarBorrador(clave);
            toast.success(j.lineasConDiferencia
                ? `Recepción registrada con ${j.lineasConDiferencia} línea(s) con diferencia.`
                : "Recepción registrada sin diferencias.");
            onTerminada();
        } catch (e) {
            toast.error(e.message);
        } finally {
            setGuardando(false);
        }
    };

    return {
        env, cargando, error, items, visibles, hoja, pideBultos, hermanos,
        entrada, codigo, setCodigo, procesarCodigo, ultimo,
        filtro, setFiltro, buscarEnter, resaltado,
        porLote, motivo, setMotivo, recibidoDe, fijar, fijarLote,
        totEnv, totPist, completas,
        obs, setObs, bultos, setBultos, guardando, confirmar,
    };
}
