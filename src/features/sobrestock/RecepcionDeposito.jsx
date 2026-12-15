// features/sobrestock/RecepcionDeposito.jsx
// Depósito: bandeja de envíos en camino (los armó la sucursal) y recepción con pistoleo de código de barras.
// Se controla lo que llega contra lo que la sucursal dijo que mandó. Si falta algo, se deja el motivo.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { API_URL } from "../../config/api";
import { useAuth } from "../../context/AuthContext";
import { num, fecha, normalizar, pitar, coincide } from "./pistoleo";
import { vtoAMesAnio } from "./lotes";
import BuscarPorNombre from "./BuscarPorNombre";
import "../../styles/solicitudesSobrestock.scss";

const MOTIVOS = ["No llegó en la caja", "Llegó dañado o roto", "Llegó vencido", "Otro"];

// ─────────────────────────────────────────────────────────────────────────────
// Recepción de UN envío
// ─────────────────────────────────────────────────────────────────────────────
function RecibirEnvio({ id, onVolver, onTerminada }) {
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
                const r = await authFetch(`${API_URL}/api/sobrestock/solicitudes/${id}`);
                const j = await r.json();
                if (!r.ok) throw new Error(j.error || "Error");
                if (!vivo) return;
                setEnv(j);
                // Recupera el pistoleo en curso si se cerró la pantalla a medias
                try {
                    const g = JSON.parse(sessionStorage.getItem(clave) || "null");
                    if (g?.pist) setPist(g.pist);
                    if (g?.porLote) setPorLote(g.porLote);
                    if (g?.motivo) setMotivo(g.motivo);
                    if (g?.bultos !== undefined && g?.bultos !== "") setBultos(String(g.bultos));
                } catch { /* sin guardado */ }
            } catch (e) { if (vivo) setError(e.message); }
            finally { if (vivo) setCargando(false); }
        })();
        return () => { vivo = false; };
    }, [id, authFetch, clave]);

    useEffect(() => {
        if (!env) return;
        try { sessionStorage.setItem(clave, JSON.stringify({ pist, porLote, motivo, bultos })); } catch { /* noop */ }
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
        setTimeout(() => document.getElementById(`sbs_rec_fila_${it.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 50);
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

    const fijar = (it, v) => setPist((p) => ({ ...p, [it.id]: Math.min(it.cantidadEnviada, Math.max(0, Math.floor(Number(v) || 0))) }));
    const fijarLote = (l, v) => setPorLote((p) => ({ ...p, [l.id]: Math.min(l.cantidad, Math.max(0, Math.floor(Number(v) || 0))) }));

    const visibles = filtro.trim() ? items.filter((i) => coincide(i.producto, filtro)) : items;
    const totEnv = items.reduce((s, i) => s + i.cantidadEnviada, 0);
    const totPist = items.reduce((s, i) => s + recibidoDe(i), 0);
    const completas = items.filter((i) => recibidoDe(i) >= i.cantidadEnviada).length;
    const conDiferencia = items.filter((i) => recibidoDe(i) < i.cantidadEnviada);

    const textoMotivo = (i) => {
        const m = motivo[i.id];
        if (!m?.tipo) return "";
        return m.tipo === "Otro" ? (m.texto || "").trim() : m.tipo;
    };
    const faltaMotivo = conDiferencia.filter((i) => !textoMotivo(i));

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
            const r = await authFetch(`${API_URL}/api/sobrestock/envios/${id}/recibir`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    observaciones: obs.trim() || undefined,
                    bultos: pideBultos ? nBultos : undefined,
                    items: items.map((i) => ({
                        id: i.id,
                        cantidadRecibida: recibidoDe(i),
                        lotes: i.lotes?.length ? i.lotes.map((l) => ({ id: l.id, cantidadRecibida: porLote[l.id] || 0 })) : undefined,
                        motivo: textoMotivo(i) || undefined,
                    })),
                }),
            });
            const j = await r.json();
            if (!r.ok) throw new Error(j.error || "Error");
            try { sessionStorage.removeItem(clave); } catch { /* noop */ }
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

    if (cargando) return <div className="sbs_msg">Cargando envío…</div>;
    if (error) return <div className="sbs_msg sbs_msg--err">{error} <button className="sbs_btn sbs_btn--sec" onClick={onVolver}>Volver</button></div>;
    if (env.estado !== "enviado") {
        return <div className="sbs_msg">Este envío ya está {env.estado}. <button className="sbs_btn sbs_btn--sec" onClick={onVolver}>Volver</button></div>;
    }

    return (
        <div className="sol">
            <div className="sol_cab">
                <button type="button" className="sbs_btn sbs_btn--sec sol_volver" onClick={onVolver}>‹ Volver</button>
                <div>
                    <h2>Recepción del envío #{env.id} · {env.sucursal}</h2>
                    <span className="sol_meta">Enviado por la sucursal el {fecha(env.enviadoAt)}</span>
                </div>
            </div>
            {env.observaciones && <div className="sol_nota">💬 {env.observaciones}</div>}
            {hoja && (
                <div className="sol_nota">
                    📦 Hoja Nº {hoja.id}: la sucursal declaró <b>{hoja.bultosEnviados}</b> bulto{hoja.bultosEnviados > 1 ? "s" : ""}
                    {hermanos.length > 0 && <> (también trae los envíos {hermanos.map((x) => `#${x}`).join(", ")})</>}.
                    {pideBultos
                        ? " Contalos y cargá la cantidad abajo; además de eso, controlá los productos de cada bulto."
                        : ` El depósito ya los contó: ${hoja.bultosRecibidos} recibido${hoja.bultosRecibidos > 1 ? "s" : ""}. Controlá los productos de este envío.`}
                </div>
            )}

            <div className="sol_scan">
                <label htmlFor="sbs_scan_rec">Pistoleá el código de barras de cada producto que llegó</label>
                <input
                    id="sbs_scan_rec" ref={entrada} autoFocus type="text" inputMode="numeric" autoComplete="off" value={codigo}
                    onChange={(e) => setCodigo(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); pistolear(codigo); setCodigo(""); enfocar(); } }}
                    placeholder="Apuntá el lector acá…"
                />
                {ultimo && <div className={`sol_ultimo ${ultimo.ok ? "ok" : "err"}`}>{ultimo.ok ? "✔" : "✖"} {ultimo.texto}</div>}
            </div>

            <BuscarPorNombre id="sbs_buscar_rec" valor={filtro} onChange={setFiltro} onEnter={buscarEnter} visibles={visibles.length} total={items.length} />

            <div className="sol_kpis">
                <div><span>Recibidas</span><b>{num(totPist)}</b><small> de {num(totEnv)} u. enviadas</small></div>
                <div><span>Líneas completas</span><b>{completas}</b><small> de {items.length}</small></div>
                <div className="sol_barra"><i style={{ width: `${totEnv ? Math.min(100, (100 * totPist) / totEnv) : 0}%` }} /></div>
            </div>

            <div className="sbs_tabla_wrap">
                <table className="sbs_tabla sol_tabla">
                    <thead>
                        <tr><th>Producto</th><th className="n">Enviado</th><th className="n">Recibido</th><th>Si recibís menos, ¿por qué?</th></tr>
                    </thead>
                    <tbody>
                        {!visibles.length && <tr><td colSpan="4" className="vacio">Ningún producto coincide con “{filtro.trim()}”.</td></tr>}
                        {visibles.map((i) => {
                            const p = recibidoDe(i);
                            const completa = p >= i.cantidadEnviada;
                            const m = motivo[i.id] || {};
                            return (
                                <tr key={i.id} id={`sbs_rec_fila_${i.id}`} className={`${completa ? "sol_ok" : ""} ${resaltado === i.id ? "sol_res" : ""}`}>
                                    <td>
                                        {i.producto}{!i.codebars.length && <small className="sbs_tag" title="Sin código de barras en Plex: buscalo por nombre y cargá la cantidad a mano">sin código</small>}
                                    </td>
                                    <td className="n"><b>{i.cantidadEnviada}</b></td>
                                    <td className="n">
                                        {/* Estación de preparación a la izquierda, al costado del lote (o del contador si el producto no tiene lote) */}
                                        <div className="sol_rec_celda">
                                            {i.estacion && <div title="Estación de preparación del depósito: dónde se guarda este producto"> Estación <b className="sol_estacion"> {i.estacion}</b> ·</div>}
                                            {i.lotes?.length > 0 ? (
                                                <div className="sol_lotes_rec" title="Lote y vencimiento que informó la sucursal: contá cuántas unidades llegaron de cada uno">
                                                    {i.lotes.map((l) => {
                                                        const c = porLote[l.id] || 0;
                                                        return (
                                                            <div key={l.id} className="sol_lote_rec">
                                                                <span className="sol_lote_txt">Lote <b>{l.lote}</b> · vto {vtoAMesAnio(l.vencimiento)} · de {num(l.cantidad)}</span>
                                                                <div className="sol_cant">
                                                                    <button type="button" onClick={() => fijarLote(l, c - 1)} disabled={c <= 0}>−</button>
                                                                    <input type="number" min="0" max={l.cantidad} value={c} onChange={(e) => fijarLote(l, e.target.value)} aria-label={`Unidades recibidas del lote ${l.lote}`} />
                                                                    <button type="button" onClick={() => fijarLote(l, c + 1)} disabled={c >= l.cantidad}>+</button>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                    {i.lotes.length > 1 && <div className="sol_lote_total">Total: <b>{num(p)}</b> de {num(i.cantidadEnviada)}</div>}
                                                </div>
                                            ) : (
                                                <div className="sol_cant">
                                                    <button type="button" onClick={() => fijar(i, p - 1)} disabled={p <= 0}>−</button>
                                                    <input type="number" min="0" max={i.cantidadEnviada} value={p} onChange={(e) => fijar(i, e.target.value)} />
                                                    <button type="button" onClick={() => fijar(i, p + 1)} disabled={completa}>+</button>
                                                </div>
                                            )}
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
                            );
                        })}
                    </tbody>
                </table>
            </div>

            <div className="sbs_barra sol_pie">
                <input type="text" maxLength={150} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Comentario sobre la recepción (opcional)" />
                {pideBultos && (
                    <label className="sol_bultos" htmlFor="sbs_bultos_rec">
                        Bultos de la hoja que recibís
                        <input id="sbs_bultos_rec" type="number" min="0" max="999" inputMode="numeric" value={bultos}
                            onChange={(e) => setBultos(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="Nº" />
                        <small>(declarados: {hoja.bultosEnviados})</small>
                    </label>
                )}
                <button type="button" className="sbs_btn" disabled={guardando} onClick={confirmar}>
                    {guardando ? "Guardando…" : `Confirmar recepción (${num(totPist)} u.)`}
                </button>
            </div>
        </div>
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// Bandeja: envíos en camino (enviados por la sucursal, todavía sin recibir)
// ─────────────────────────────────────────────────────────────────────────────
export default function RecepcionDeposito({ onIrAEnvios }) {
    const { authFetch } = useAuth();
    const [lista, setLista] = useState(null);
    const [error, setError] = useState(null);
    const [recibiendo, setRecibiendo] = useState(null);

    const cargar = useCallback(async () => {
        try {
            const r = await authFetch(`${API_URL}/api/sobrestock/envios?estado=enviado`);
            const j = await r.json();
            if (!r.ok) throw new Error(j.error || "Error");
            setLista(j); setError(null);
        } catch (e) { setError(e.message); }
    }, [authFetch]);

    useEffect(() => { cargar(); }, [cargar]);

    if (recibiendo) {
        return <RecibirEnvio id={recibiendo} onVolver={() => { setRecibiendo(null); cargar(); }} onTerminada={() => { setRecibiendo(null); cargar(); onIrAEnvios?.(); }} />;
    }

    return (
        <div className="sol">
            {error && <div className="sbs_msg sbs_msg--err">{error}</div>}
            {lista === null && !error && <div className="sbs_msg">Cargando…</div>}
            {lista && !lista.length && (
                <div className="sol_vacio">
                    <b>No hay envíos en camino.</b>
                    <span>Cuando una sucursal confirme un envío, te aparece acá para recibirlo escaneando los productos.</span>
                </div>
            )}
            <div className="sol_lista">
                {(lista || []).map((e) => (
                    <div key={e.id} className="sol_card">
                        <div>
                            <h3>Envío #{e.id} · {e.sucursal_codigo}</h3>
                            <span className="sol_meta">Enviado el {fecha(e.enviado_at || e.created_at)}</span>
                            <div className="sol_cifras"><b>{e.total_renglones}</b> productos · <b>{num(e.total_unidades)}</b> unidades{e.bultos_id != null && e.bultos_enviados != null && <> · hoja Nº {e.bultos_id}: <b>{e.bultos_enviados}</b> bulto{e.bultos_enviados > 1 ? "s" : ""}</>}</div>
                            {e.observaciones && <div className="sol_nota">💬 {e.observaciones}</div>}
                        </div>
                        <button type="button" className="sbs_btn" onClick={() => setRecibiendo(e.id)}>Recibir</button>
                    </div>
                ))}
            </div>
        </div>
    );
}
