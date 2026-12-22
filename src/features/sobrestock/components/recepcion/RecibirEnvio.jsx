// features/sobrestock/components/recepcion/RecibirEnvio.jsx
// Recepción de UN envío: se controla lo que llega contra lo que la sucursal dijo que mandó. Si falta algo, se deja el motivo.
// Toda la lógica está en useRecibirEnvio; acá solo se arma la pantalla.
import useRecibirEnvio from "../../hooks/useRecibirEnvio";
import { fecha, num } from "../../utils/formato";
import BuscarPorNombre from "../common/BuscarPorNombre";
import FilaRecepcion from "./FilaRecepcion";

export default function RecibirEnvio({ id, onVolver, onTerminada }) {
    const r = useRecibirEnvio(id, onTerminada);
    const { env, hoja, hermanos, pideBultos, items } = r;

    if (r.cargando) return <div className="sbs_msg">Cargando envío…</div>;
    if (r.error) return <div className="sbs_msg sbs_msg--err">{r.error} <button className="sbs_btn sbs_btn--sec" onClick={onVolver}>Volver</button></div>;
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
                    id="sbs_scan_rec" ref={r.entrada} autoFocus type="text" inputMode="numeric" autoComplete="off" value={r.codigo}
                    onChange={(e) => r.setCodigo(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); r.procesarCodigo(r.codigo); } }}
                    placeholder="Apuntá el lector acá…"
                />
                {r.ultimo && <div className={`sol_ultimo ${r.ultimo.ok ? "ok" : "err"}`}>{r.ultimo.ok ? "✔" : "✖"} {r.ultimo.texto}</div>}
            </div>

            <BuscarPorNombre id="sbs_buscar_rec" valor={r.filtro} onChange={r.setFiltro} onEnter={r.buscarEnter} visibles={r.visibles.length} total={items.length} />

            <div className="sol_kpis">
                <div><span>Recibidas</span><b>{num(r.totPist)}</b><small> de {num(r.totEnv)} u. enviadas</small></div>
                <div><span>Líneas completas</span><b>{r.completas}</b><small> de {items.length}</small></div>
                <div className="sol_barra"><i style={{ width: `${r.totEnv ? Math.min(100, (100 * r.totPist) / r.totEnv) : 0}%` }} /></div>
            </div>

            <div className="sbs_tabla_wrap">
                <table className="sbs_tabla sol_tabla">
                    <thead>
                        <tr><th>Producto</th><th className="n">Enviado</th><th className="n">Recibido</th><th>Si recibís menos, ¿por qué?</th></tr>
                    </thead>
                    <tbody>
                        {!r.visibles.length && <tr><td colSpan="4" className="vacio">Ningún producto coincide con “{r.filtro.trim()}”.</td></tr>}
                        {r.visibles.map((i) => (
                            <FilaRecepcion
                                key={i.id} item={i} recibidas={r.recibidoDe(i)} motivo={r.motivo[i.id]} resaltada={r.resaltado === i.id}
                                porLote={r.porLote} onFijar={r.fijar} onFijarLote={r.fijarLote}
                                onMotivo={(m) => r.setMotivo((prev) => ({ ...prev, [i.id]: m }))}
                            />
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="sbs_barra sol_pie">
                <input type="text" maxLength={150} value={r.obs} onChange={(e) => r.setObs(e.target.value)} placeholder="Comentario sobre la recepción (opcional)" />
                {pideBultos && (
                    <label className="sol_bultos" htmlFor="sbs_bultos_rec">
                        Bultos de la hoja que recibís
                        <input id="sbs_bultos_rec" type="number" min="0" max="999" inputMode="numeric" value={r.bultos}
                            onChange={(e) => r.setBultos(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="Nº" />
                        <small>(declarados: {hoja.bultosEnviados})</small>
                    </label>
                )}
                <button type="button" className="sbs_btn" disabled={r.guardando} onClick={r.confirmar}>
                    {r.guardando ? "Guardando…" : `Confirmar recepción (${num(r.totPist)} u.)`}
                </button>
            </div>
        </div>
    );
}
