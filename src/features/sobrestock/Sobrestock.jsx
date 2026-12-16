// features/sobrestock/Sobrestock.jsx
// Sobrestock: la sucursal elige qué sobrestock manda al depósito; el depósito confirma la recepción.
import { Fragment, useEffect, useRef, useState, useMemo, useCallback } from "react";
import toast from "react-hot-toast";
import { API_URL } from "../../config/api";
import { useAuth } from "../../context/AuthContext";
import { GuiaSobrestock } from "./NovedadSobrestock";
import SolicitudesSucursal from "./SolicitudesSucursal";
import RecepcionDeposito from "./RecepcionDeposito";
import HojaDevolucion from "./HojaDevolucion";
import "../../styles/sobrestock.scss";

const pesos = (n) => Number(n || 0).toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
const num = (n) => Number(n || 0).toLocaleString("es-AR");
const fecha = (s) => (s ? String(s).replace("T", " ").slice(0, 16) : "—");
const ESTADOS = { solicitado: "Pendiente de armar", enviado: "Enviado", recibido: "Recibido", cancelado: "Cancelado" };

// Selector múltiple con búsqueda. opciones: [{ id, nombre }], valor: [id]
function MultiSelect({ etiqueta, opciones, valor, onChange, cargando = false }) {
    const [abierto, setAbierto] = useState(false);
    const [q, setQ] = useState("");
    const visibles = opciones.filter(o => o.nombre.toLowerCase().includes(q.trim().toLowerCase()));
    const alternar = (id) => onChange(valor.includes(id) ? valor.filter(v => v !== id) : [...valor, id]);

    return (
        <div className="sbs_multi">
            <button type="button" className="sbs_multi_btn" disabled={cargando} onClick={() => setAbierto(!abierto)}>
                {cargando ? "Cargando…" : <>{etiqueta}{valor.length ? ` (${valor.length})` : ": todos"} ▾</>}
            </button>
            {abierto && (
                <>
                    <div className="sbs_multi_fondo" onClick={() => setAbierto(false)} />
                    <div className="sbs_multi_panel">
                        <input autoFocus type="text" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar…" />
                        <div className="sbs_multi_acc">
                            <button type="button" onClick={() => onChange([...new Set([...valor, ...visibles.map(o => o.id)])])}>Marcar visibles</button>
                            <button type="button" onClick={() => onChange([])}>Limpiar</button>
                        </div>
                        <ul>
                            {visibles.slice(0, 300).map(o => (
                                <li key={o.id}>
                                    <label><input type="checkbox" checked={valor.includes(o.id)} onChange={() => alternar(o.id)} /> {o.nombre}</label>
                                </li>
                            ))}
                            {!visibles.length && <li className="vacio">Sin resultados</li>}
                            {visibles.length > 300 && <li className="vacio">Mostrando 300: seguí escribiendo para acotar</li>}
                        </ul>
                    </div>
                </>
            )}
        </div>
    );
}

// Buscador de productos por nombre (el mismo servicio que el buscador del inicio) con selección múltiple.
// valor: [{ id, nombre }]
function BuscadorProductos({ valor, onChange, sucursal, authFetch }) {
    const [abierto, setAbierto] = useState(false);
    const [q, setQ] = useState("");
    const [res, setRes] = useState([]);
    const [buscando, setBuscando] = useState(false);
    const seq = useRef(0);

    useEffect(() => {
        const t = q.trim();
        if (!abierto || t.length < 2) { setRes([]); setBuscando(false); return; }
        const mi = ++seq.current;
        setBuscando(true);
        const h = setTimeout(async () => {
            try {
                const url = `${API_URL}/api/stock/productos/quantio?busqueda=${encodeURIComponent(t.replace(/\s+/g, "%"))}&sucursal=${encodeURIComponent(sucursal || "")}`;
                const r = await authFetch(url);
                const j = r.ok ? await r.json() : {};
                if (mi === seq.current) setRes((j.resultados || []).filter(p => p.idQuantio));
            } catch { if (mi === seq.current) setRes([]); }
            finally { if (mi === seq.current) setBuscando(false); }
        }, 400);
        return () => clearTimeout(h);
    }, [q, abierto, sucursal, authFetch]);

    const esta = (p) => valor.some(v => v.id === Number(p.idQuantio));
    const alternar = (p) => onChange(esta(p)
        ? valor.filter(v => v.id !== Number(p.idQuantio))
        : [...valor, { id: Number(p.idQuantio), nombre: p.descripcion }]);

    return (
        <div className="sbs_multi">
            <button type="button" className="sbs_multi_btn" onClick={() => setAbierto(!abierto)}>
                Productos{valor.length ? ` (${valor.length})` : ": todos"} ▾
            </button>
            {abierto && (
                <>
                    <div className="sbs_multi_fondo" onClick={() => setAbierto(false)} />
                    <div className="sbs_multi_panel sbs_multi_panel--ancho">
                        <input autoFocus type="text" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar producto por nombre…" />
                        <div className="sbs_multi_acc">
                            <span className="sbs_multi_hint">{valor.length} seleccionados</span>
                            <button type="button" onClick={() => onChange([])}>Limpiar</button>
                        </div>
                        <ul>
                            {buscando && <li className="vacio">Buscando…</li>}
                            {!buscando && q.trim().length >= 2 && !res.length && <li className="vacio">Sin resultados</li>}
                            {!buscando && q.trim().length < 2 && <li className="vacio">Escribí al menos 2 letras</li>}
                            {!buscando && res.map(p => (
                                <li key={p.idQuantio}>
                                    <label>
                                        <input type="checkbox" checked={esta(p)} onChange={() => alternar(p)} />
                                        <span className="sbs_multi_txt">{p.descripcion}{p.laboratorio ? <small> · {p.laboratorio}</small> : null}</span>
                                    </label>
                                </li>
                            ))}
                        </ul>
                    </div>
                </>
            )}
        </div>
    );
}

export default function Sobrestock() {
    const { usuario, authFetch } = useAuth();
    const esSucursal = usuario?.rol === "sucursal";
    const puedeRecibir = ["deposito", "admin"].includes(usuario?.rol);
    // El comprador dispara las devoluciones desde el sistema de Compras. Acá la sucursal solo ARMA lo que le piden.
    // El informe de sobrestock propio queda solo para compras/admin (camino anterior).
    const puedeEnviar = ["compras", "admin"].includes(usuario?.rol);

    const [tab, setTab] = useState(esSucursal ? "solicitudes" : puedeRecibir && !puedeEnviar ? "recepcion" : "informe");
    const [sucursales, setSucursales] = useState([]);
    const [sucursal, setSucursal] = useState(esSucursal ? usuario.sucursal_codigo : "");
    const [minPesos, setMinPesos] = useState(20000);
    const [laboratorios, setLaboratorios] = useState([]);
    const [rubro, setRubro] = useState("");
    const [subrubro, setSubrubro] = useState("");
    const [limite, setLimite] = useState(50);   // máx. de renglones (productos), no unidades
    const [opc, setOpc] = useState({ laboratorios: [], rubros: [], subrubros: [] });
    const aplicados = useRef(null);   // filtros usados en el último cálculo (para re-filtrar por límite/mínimo sin recalcular)
    const [data, setData] = useState(null);
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState(null);
    const [cant, setCant] = useState({});      // idProducto -> cantidad a enviar
    const [sel, setSel] = useState({});        // idProducto -> bool
    const [enviando, setEnviando] = useState(false);
    const [envios, setEnvios] = useState([]);
    const [abierto, setAbierto] = useState(null);
    const [productos, setProductos] = useState([]);   // [{ id, nombre }] filtro por producto individual
    const [minUnid, setMinUnid] = useState(0);   // mostrar solo renglones con al menos N unidades para devolver
    const [cargandoFiltros, setCargandoFiltros] = useState(true);
    const [guia, setGuia] = useState(false);
    // Hoja impresa: envíos elegidos para imprimir juntos (misma sucursal), datos de la hoja mientras se imprime y el envío
    // recién armado (para ofrecer imprimirlo apenas se confirma)
    const [selImp, setSelImp] = useState([]);
    const [hoja, setHoja] = useState(null);
    const [preparando, setPreparando] = useState(false);
    const [pedirBultos, setPedirBultos] = useState(null);   // { ids, valor }: pregunta de cuántos bultos lleva la hoja antes de imprimirla
    const [recien, setRecien] = useState(null);

    useEffect(() => {
        if (esSucursal) return;
        authFetch(`${API_URL}/api/sucursales`).then(r => r.json()).then(setSucursales).catch(() => { });
    }, [esSucursal, authFetch]);

    // Opciones de filtros (se cargan antes de calcular, así se filtra ANTES de pedirle el cálculo a Compras)
    useEffect(() => {
        authFetch(`${API_URL}/api/sobrestock/filtros`).then(r => r.json()).then(j => { if (j.laboratorios) setOpc(j); }).catch(() => { }).finally(() => setCargandoFiltros(false));
    }, [authFetch]);

    const cargarInforme = useCallback(async ({ forzar = false, reaplicar = false } = {}) => {
        if (!sucursal) return;
        const f = reaplicar && aplicados.current ? aplicados.current : { rubro, subrubro, laboratorios, productos };
        if (!reaplicar && !f.rubro && !f.subrubro && !f.laboratorios.length && !f.productos.length &&
            !window.confirm("Sin filtros se calcula toda la sucursal y puede tardar varios minutos. ¿Continuar?")) return;
        aplicados.current = f;
        setCargando(true); setError(null);
        try {
            const q = new URLSearchParams({ sucursal, minPesos, limite });
            if (f.rubro) q.set("rubro", f.rubro);
            if (f.subrubro) q.set("subrubro", f.subrubro);
            f.laboratorios.forEach(l => q.append("laboratorio", l));
            f.productos.forEach(p => q.append("producto", p.id));
            if (forzar) q.set("forzar", "1");
            const r = await authFetch(`${API_URL}/api/sobrestock/sobrestock?${q}`);
            const j = await r.json();
            if (!r.ok) throw new Error(j.detalle || j.error || "Error");
            setData(j);
            const c = {}; const sl = {};
            j.items.forEach(i => { c[i.idProducto] = i.disponible; sl[i.idProducto] = true; });
            setCant(c); setSel(sl);
        } catch (e) {
            setError(e.message); setData(null);
        } finally {
            setCargando(false);
        }
    }, [sucursal, minPesos, limite, rubro, subrubro, laboratorios, productos, authFetch]);

    const cargarEnvios = useCallback(async () => {
        const q = new URLSearchParams({ detalle: "1" });
        if (!esSucursal && sucursal) q.set("sucursal", sucursal);
        const r = await authFetch(`${API_URL}/api/sobrestock/envios?${q}`);
        if (r.ok) {
            const lista = await r.json();
            // El depósito solo ve lo que ya fue armado y enviado por la sucursal
            setEnvios(usuario?.rol === "deposito" ? lista.filter((e) => e.estado !== "solicitado") : lista);
        }
    }, [esSucursal, sucursal, authFetch, usuario?.rol]);

    // Rubro/subrubro/laboratorio solo se aplican con el botón "Calcular" (cada combinación es un cálculo nuevo).
    // Límite y mínimo en pesos se re-aplican solos sobre lo ya calculado (sale del caché del back).
    const primera = useRef(true);
    useEffect(() => {
        if (primera.current) { primera.current = false; return; }
        if (tab !== "informe" || !aplicados.current) return;
        const t = setTimeout(() => cargarInforme({ reaplicar: true }), 400);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [limite, minPesos]);

    const cambiarRubro = (v) => { setRubro(v); setSubrubro(""); };
    const cambiarSubrubro = (v) => setSubrubro(v);
    useEffect(() => { if (tab === "envios") cargarEnvios(); }, [tab, cargarEnvios]);

    const items = useMemo(
        () => (data?.items || []).filter(i => i.disponible >= minUnid),
        [data, minUnid]);

    // KPIs: salen de lo que se ve en la tabla, así siguen a los filtros
    const kpi = useMemo(() => ({
        lineas: items.length,
        unidades: items.reduce((s, i) => s + i.disponible, 0),
        valor: items.reduce((s, i) => s + i.valorCosto, 0),
    }), [items]);

    // Solo se envía lo que se ve en la tabla (respeta el mínimo de unidades)
    const elegidos = useMemo(() => items.filter(i => sel[i.idProducto] && cant[i.idProducto] > 0), [items, sel, cant]);
    const todosMarcados = items.length > 0 && items.every(i => sel[i.idProducto]);
    const marcarTodos = (v) => setSel(prev => { const n = { ...prev }; items.forEach(i => { n[i.idProducto] = v; }); return n; });
    const totUnid = elegidos.reduce((s, i) => s + Number(cant[i.idProducto]), 0);
    const totCosto = elegidos.reduce((s, i) => s + Number(cant[i.idProducto]) * i.costo, 0);

    const enviar = async () => {
        if (!elegidos.length) return;
        if (!window.confirm(`¿Confirmás el envío de ${num(totUnid)} unidades (${pesos(totCosto)} a costo) al depósito?`)) return;
        setEnviando(true);
        try {
            const r = await authFetch(`${API_URL}/api/sobrestock/envios`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    sucursal,
                    items: elegidos.map(i => ({ idProducto: i.idProducto, cantidad: Number(cant[i.idProducto]) })),
                }),
            });
            const j = await r.json();
            if (!r.ok) throw new Error(j.error || "Error");
            toast.success(`Envío #${j.envioId} registrado`);
            cargarInforme({ reaplicar: true });
            setTab("envios");
        } catch (e) {
            toast.error(e.message);
        } finally {
            setEnviando(false);
        }
    };

    const descargar = async (id, tipo) => {
        const r = await authFetch(`${API_URL}/api/sobrestock/envios/${id}/archivo-${tipo}`);
        if (!r.ok) {
            const j = await r.json().catch(() => ({}));
            const extra = j.productos ? `: ${j.productos.map(p => p.producto).join(", ")}` : "";
            return toast.error((j.error || "Error") + extra);
        }
        const blob = await r.blob();
        const m = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") || "");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = m ? m[1] : `${tipo}_envio${id}.txt`;
        a.click();
        URL.revokeObjectURL(a.href);
    };

    const imprimible = (e) => e.estado === "enviado" || e.estado === "recibido";

    // Elegir envíos para una misma hoja: solo de UNA sucursal (el servidor también lo controla)
    const alternarImp = (e) => {
        if (selImp.includes(e.id)) { setSelImp(selImp.filter((x) => x !== e.id)); return; }
        const otro = envios.find((x) => selImp.includes(x.id) && x.sucursal_codigo !== e.sucursal_codigo);
        if (otro) { toast.error("Solo se pueden imprimir juntos envíos de la misma sucursal"); return; }
        setSelImp([...selImp, e.id]);
    };

    // Imprime la hoja. Si todos los envíos elegidos siguen en camino se pide la cantidad de BULTOS (un bulto puede llevar varios envíos)
    // y se registra la hoja; si alguno ya fue recibido, se reimprime tal como salió.
    const imprimir = (ids) => {
        if (!ids.length) return;
        const elegidosImp = envios.filter((e) => ids.includes(e.id));
        if (elegidosImp.length && elegidosImp.every((e) => e.estado === "enviado")) {
            const hojas = [...new Set(elegidosImp.map((e) => e.bultos_id))];
            const previo = hojas.length === 1 && hojas[0] != null ? elegidosImp[0].bultos_enviados : null;
            setPedirBultos({ ids, valor: previo != null ? String(previo) : "" });
            return;
        }
        abrirHoja(ids);
    };

    const abrirHoja = async (ids, bultos) => {
        setPreparando(true);
        try {
            const r = bultos == null
                ? await authFetch(`${API_URL}/api/sobrestock/envios/imprimir?ids=${ids.join(",")}`)
                : await authFetch(`${API_URL}/api/sobrestock/envios/hoja`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ ids, bultos }),
                });
            const j = await r.json();
            if (!r.ok) throw new Error(j.error || "No se pudo armar la hoja");
            setPedirBultos(null);
            setHoja(j);   // HojaDevolucion abre el diálogo de impresión
            cargarEnvios();
        } catch (e) {
            toast.error(e.message);
        } finally {
            setPreparando(false);
        }
    };

    const confirmarBultos = () => {
        const n = Number(pedirBultos?.valor);
        if (!Number.isInteger(n) || n < 1 || n > 999) { toast.error("Indicá cuántos bultos lleva la hoja (al menos 1)"); return; }
        abrirHoja(pedirBultos.ids, n);
    };

    const cancelar = async (id) => {
        if (!window.confirm(`¿Cancelar el envío #${id}?`)) return;
        const r = await authFetch(`${API_URL}/api/sobrestock/envios/${id}/cancelar`, { method: "POST" });
        const j = await r.json();
        if (!r.ok) return toast.error(j.error || "Error");
        cargarEnvios();
    };

    return (
        <div className="sbs">
            <div className="sbs_cab">
                <h1 className="sbs_titulo">Devolución de sobrestock</h1>
                <button type="button" className="sbs_btn sbs_btn--sec" onClick={() => setGuia(true)}>¿Cómo funciona?</button>
            </div>
            {guia && <GuiaSobrestock onCerrar={() => setGuia(false)} />}

            <div className="sbs_tabs">
                {esSucursal && <button className={tab === "solicitudes" ? "on" : ""} onClick={() => setTab("solicitudes")}>Solicitudes para armar</button>}
                {puedeEnviar && <button className={tab === "informe" ? "on" : ""} onClick={() => setTab("informe")}>Sobrestock a enviar</button>}
                {puedeRecibir && <button className={tab === "recepcion" ? "on" : ""} onClick={() => setTab("recepcion")}>Para recibir</button>}
                <button className={tab === "envios" ? "on" : ""} onClick={() => setTab("envios")}>Envíos al depósito</button>
            </div>

            {!esSucursal && tab !== "solicitudes" && tab !== "recepcion" && (
                <div className="sbs_filtros">
                    <label>Sucursal
                        <select value={sucursal} onChange={e => { setSucursal(e.target.value); setData(null); aplicados.current = null; setRubro(""); setSubrubro(""); setLaboratorios([]); setProductos([]); }}>
                            <option value="">— Elegí —</option>
                            {sucursales.map(s => <option key={s.codigo} value={s.codigo}>{s.codigo}</option>)}
                        </select>
                    </label>
                    
                </div>
            )}

            {tab === "solicitudes" && esSucursal && (
                <SolicitudesSucursal onIrAEnvios={(r) => {
                    setTab("envios");
                    if (r?.estado === "enviado") { setRecien(r.id); setSelImp([r.id]); }
                }} />
            )}
            {tab === "recepcion" && puedeRecibir && <RecepcionDeposito onIrAEnvios={() => setTab("envios")} />}

            {tab === "informe" && (
                <>
                    <div className="sbs_filtros">
                        <label>Rubro
                            <select value={rubro} onChange={e => cambiarRubro(e.target.value)}>
                                <option value="">Todos</option>
                                {opc.rubros.map(r => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                            </select>
                        </label>
                        <label>Subrubro
                            <select value={subrubro} onChange={e => cambiarSubrubro(e.target.value)} disabled={!rubro}>
                                <option value="">{rubro ? "Todos" : "Elegí un rubro"}</option>
                                {opc.subrubros.filter(x => String(x.idRubro) === String(rubro)).map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                            </select>
                        </label>
                        <div className="sbs_filtros_lab">
                            <span>Laboratorio</span>
                            <MultiSelect etiqueta="Laboratorios" opciones={opc.laboratorios} valor={laboratorios} onChange={setLaboratorios} cargando={cargandoFiltros} />
                        </div>
                        <div className="sbs_filtros_lab">
                            <span>Producto</span>
                            <BuscadorProductos valor={productos} onChange={setProductos} sucursal={sucursal} authFetch={authFetch} />
                        </div>
                        <label>Máx. líneas
                            <input type="number" min="1" step="10" value={limite} onChange={e => setLimite(Math.max(1, Number(e.target.value) || 1))} />
                        </label>
                        <label>Mínimo por línea ($ a costo)
                            <input type="number" min="0" step="5000" value={minPesos} onChange={e => setMinPesos(Number(e.target.value) || 0)} />
                        </label>
                        <label>Mínimo de unidades a mandar por producto
                            <input type="number" min="0" step="1" value={minUnid} onChange={e => setMinUnid(Math.max(0, Number(e.target.value) || 0))} />
                        </label>
                        <button className="sbs_btn" disabled={!sucursal || cargando} onClick={() => cargarInforme()}>Calcular</button>
                        <button className="sbs_btn sbs_btn--sec" disabled={!sucursal || cargando || !aplicados.current} onClick={() => cargarInforme({ forzar: true, reaplicar: true })}>Recalcular</button>
                    </div>

                    {productos.length > 0 && (
                        <div className="sbs_chips">
                            {productos.map(p => (
                                <span key={p.id} className="sbs_chip">{p.nombre}
                                    <button type="button" title="Quitar" onClick={() => setProductos(productos.filter(x => x.id !== p.id))}>×</button>
                                </span>
                            ))}
                        </div>
                    )}

                    {cargando && (
                        <div className="revisar_loader">
                            <div className="spinner"></div>
                            <p>Calculando sobrestock…</p>
                        </div>
                    )}
                    {error && <div className="sbs_msg sbs_msg--err">{error}</div>}

                    {data && !cargando && (
                        <>
                            <div className="sbs_kpis">
                                <div><span>Líneas</span><b>{num(kpi.lineas)}</b>{data.coinciden > data.items.length && <small> (hay {num(data.coinciden)} en total)</small>}</div>
                                <div><span>Unidades</span><b>{num(kpi.unidades)}</b></div>
                                <div><span>Valor a costo</span><b>{pesos(kpi.valor)}</b></div>
                                <div className="sbs_kpis_nota">{data.desdeCache ? "Dato guardado (hasta 30 min)" : "Calculado recién"} · {fecha(data.generado)}</div>
                            </div>

                            <div className="sbs_tabla_wrap">
                                <table className="sbs_tabla">
                                    <thead>
                                        <tr>
                                            <th><input type="checkbox" title="Seleccionar todos" checked={todosMarcados} onChange={e => marcarTodos(e.target.checked)} /></th><th>Producto</th><th>Laboratorio</th>
                                            <th className="n">Stock</th><th className="n">Surtido</th><th className="n">Vta 90d</th>
                                            <th className="n">Sobrante</th><th className="n">Costo u.</th><th className="n">Valor</th>
                                            <th className="n">A enviar</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.map(i => (
                                            <tr key={i.idProducto} className={sel[i.idProducto] ? "" : "off"}>
                                                <td><input type="checkbox" checked={!!sel[i.idProducto]} onChange={e => setSel({ ...sel, [i.idProducto]: e.target.checked })} /></td>
                                                <td>{i.producto}{i.enTransito > 0 && <small className="sbs_tag">{i.enTransito} en camino</small>}</td>
                                                <td>{i.laboratorio}</td>
                                                <td className="n">{num(i.stock)}</td>
                                                <td className="n">{num(i.surtido)}</td>
                                                <td className="n">{num(i.ventas90)}</td>
                                                <td className="n"><b>{num(i.disponible)}</b></td>
                                                <td className="n">{pesos(i.costo)}</td>
                                                <td className="n">{pesos(i.valorCosto)}</td>
                                                <td className="n">
                                                    <input type="number" min="0" max={i.disponible} value={cant[i.idProducto] ?? 0}
                                                        onChange={e => setCant({ ...cant, [i.idProducto]: Math.min(i.disponible, Math.max(0, Number(e.target.value) || 0)) })} />
                                                </td>
                                            </tr>
                                        ))}
                                        {!items.length && <tr><td colSpan="10" className="vacio">Sin sobrestock con los filtros elegidos.</td></tr>}
                                    </tbody>
                                </table>
                            </div>

                            {puedeEnviar && (
                                <div className="sbs_barra">
                                    <span>{elegidos.length} líneas · {num(totUnid)} u. · {pesos(totCosto)} a costo</span>
                                    <button className="sbs_btn" disabled={!elegidos.length || enviando} onClick={enviar}>
                                        {enviando ? "Enviando…" : "Enviar al depósito"}
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </>
            )}

            {tab === "envios" && recien && (
                <div className="sbs_aviso_imp">
                    <span>✔ Envío <b>#{recien}</b> registrado. Imprimí la hoja y mandala con la mercadería al depósito.</span>
                    <button type="button" className="sbs_btn" disabled={preparando} onClick={() => imprimir([recien])}>Imprimir hoja</button>
                    <button type="button" className="sbs_btn sbs_btn--sec" onClick={() => setRecien(null)}>Cerrar</button>
                </div>
            )}

            {tab === "envios" && (
                <div className="sbs_barra_imp">
                    <span className="sbs_meta">Marcá los envíos que van juntos al depósito y sacá una sola hoja.</span>
                    {selImp.length > 0 && <button type="button" className="sbs_btn sbs_btn--sec" onClick={() => setSelImp([])}>Limpiar</button>}
                    <button type="button" className="sbs_btn" disabled={!selImp.length || preparando} onClick={() => imprimir(selImp)}>
                        {preparando ? "Preparando…" : `Imprimir hoja${selImp.length ? ` (${selImp.length})` : ""}`}
                    </button>
                </div>
            )}

            {tab === "envios" && pedirBultos && (
                <div className="sbs_aviso_imp sol_bultos_pregunta">
                    <span>
                        Hoja con {pedirBultos.ids.length > 1 ? `${pedirBultos.ids.length} envíos` : `el envío #${pedirBultos.ids[0]}`}: ¿cuántos <b>bultos</b> lleva en total?
                        {pedirBultos.ids.length > 1 && <small> (un bulto puede traer varios envíos)</small>}
                    </span>
                    <label className="sol_bultos" htmlFor="sbs_bultos_hoja">
                        <input id="sbs_bultos_hoja" type="number" min="1" max="999" inputMode="numeric" autoFocus value={pedirBultos.valor}
                            onChange={(ev) => setPedirBultos({ ...pedirBultos, valor: ev.target.value.replace(/\D/g, "").slice(0, 3) })}
                            onKeyDown={(ev) => { if (ev.key === "Enter") { ev.preventDefault(); confirmarBultos(); } }} placeholder="Nº" />
                    </label>
                    <button type="button" className="sbs_btn" disabled={preparando} onClick={confirmarBultos}>{preparando ? "Preparando…" : "Imprimir hoja"}</button>
                    <button type="button" className="sbs_btn sbs_btn--sec" disabled={preparando} onClick={() => setPedirBultos(null)}>Cancelar</button>
                </div>
            )}

            {tab === "envios" && (
                <div className="sbs_tabla_wrap">
                    <table className="sbs_tabla">
                        <thead>
                            <tr><th className="sbs_col_imp" title="Elegir para la hoja impresa">🖨</th><th>#</th><th>Sucursal</th><th>Fecha</th><th>Estado</th><th className="n">Líneas</th><th className="n">Unidades</th><th className="n">Costo</th><th></th></tr>
                        </thead>
                        <tbody>
                            {envios.map(e => (
                                <Fragment key={e.id}>
                                    <tr className="clic" onClick={() => setAbierto(abierto === e.id ? null : e.id)}>
                                        <td className="sbs_col_imp" onClick={ev => ev.stopPropagation()}>
                                            {imprimible(e) && (
                                                <input type="checkbox" checked={selImp.includes(e.id)} onChange={() => alternarImp(e)}
                                                    aria-label={`Incluir el envío ${e.id} en la hoja impresa`} />
                                            )}
                                        </td>
                                        <td>{e.id}</td><td>{e.sucursal_codigo}</td><td>{fecha(e.created_at)}</td>
                                        <td><span className={`sbs_estado sbs_estado--${e.estado}`}>{ESTADOS[e.estado] || e.estado}</span></td>
                                        <td className="n">{e.total_renglones}</td><td className="n">{num(e.total_unidades)}</td><td className="n">{pesos(e.total_costo)}</td>
                                        <td className="acc" onClick={ev => ev.stopPropagation()}>
                                            {e.estado === "recibido" && puedeRecibir && <button className="sbs_btn sbs_btn--sec" onClick={() => descargar(e.id, "alta")}>Archivo alta</button>}
                                            {e.estado === "enviado" && puedeRecibir && <button className="sbs_btn" onClick={() => setTab("recepcion")}>Recibir</button>}
                                            {e.estado === "enviado" && <button className="sbs_btn sbs_btn--sec" onClick={() => cancelar(e.id)}>Cancelar</button>}
                                        </td>
                                    </tr>
                                    {abierto === e.id && (
                                        <tr key={`d${e.id}`} className="detalle"><td colSpan="9">
                                            <table className="sbs_tabla sbs_tabla--int">
                                                <thead><tr><th>Producto</th><th className="n">Pedido</th><th className="n">Enviado</th><th className="n">Recibido</th><th>Motivo si fue menos</th></tr></thead>
                                                <tbody>{e.items.map(d => (
                                                    <tr key={d.id}>
                                                        <td>{d.producto}</td>
                                                        <td className="n">{d.cantidad_solicitada ?? d.cantidad_enviada}</td>
                                                        <td className="n">{d.cantidad_enviada}</td>
                                                        <td className={`n${d.cantidad_recibida != null && d.cantidad_recibida < d.cantidad_enviada ? " dif" : ""}`}>{d.cantidad_recibida ?? "—"}</td>
                                                        <td>
                                                            {d.motivo_faltante && <div>Sucursal: {d.motivo_faltante}</div>}
                                                            {d.motivo_diferencia && <div>Depósito: {d.motivo_diferencia}</div>}
                                                        </td>
                                                    </tr>
                                                ))}</tbody>
                                            </table>
                                            {e.bultos_id != null && e.bultos_enviados != null && (
                                                <div className={`sbs_nota_rec${e.bultos_recibidos != null && e.bultos_recibidos !== e.bultos_enviados ? " dif" : ""}`}>
                                                    📦 Hoja Nº {e.bultos_id} · bultos: enviados {e.bultos_enviados}{e.bultos_recibidos != null ? ` · recibidos ${e.bultos_recibidos}` : ""}
                                                    {envios.filter((x) => x.bultos_id === e.bultos_id && x.id !== e.id).length > 0 && ` · comparte hoja con ${envios.filter((x) => x.bultos_id === e.bultos_id && x.id !== e.id).map((x) => `#${x.id}`).join(", ")}`}
                                                </div>
                                            )}
                                            {e.observaciones_recepcion && <div className="sbs_nota_rec">💬 Depósito: {e.observaciones_recepcion}</div>}
                                        </td></tr>
                                    )}
                                </Fragment>
                            ))}
                            {!envios.length && <tr><td colSpan="9" className="vacio">Todavía no hay envíos.</td></tr>}
                        </tbody>
                    </table>
                </div>
            )}
            {hoja && <HojaDevolucion datos={hoja} onListo={() => setHoja(null)} />}
        </div>
    );
}
