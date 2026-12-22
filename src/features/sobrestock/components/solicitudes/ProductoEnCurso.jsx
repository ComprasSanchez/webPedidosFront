// features/sobrestock/components/solicitudes/ProductoEnCurso.jsx
// Producto en curso (el último pistoleado o el que se tocó en la lista): cantidad, motivo si manda menos, y lote/vencimiento.
import { MOTIVOS_ARMADO } from "../../constants";
import LotesLinea from "./LotesLinea";

export default function ProductoEnCurso({
    item, armadas, motivo, retenidas, vtoMeses, vtoMinimo, filas, buscarVencimiento,
    onFijar, onMotivo, onCambiarLotes, onEnfocar,
}) {
    const i = item;
    const p = armadas;
    const completa = p >= i.cantidadSolicitada;
    const m = motivo || {};
    const quedar = i.stockPlex == null ? null : i.stockPlex - i.cantidadSolicitada;   // null: no se pudo consultar Plex
    return (
        <div className={`sol_actual ${completa ? "sol_actual--ok" : ""}`}>
            <div className="sol_actual_nom">
                <b>{i.producto}</b>
                {i.codebars.length > 0 && <small className="sol_ident" title="Código de barras">EAN {i.codebars.find((c) => /^\d{13}$/.test(c)) || i.codebars[0]}</small>}
                {i.troquel && <small className="sol_ident" title="Troquel">Troquel {i.troquel}</small>}
                {!i.codebars.length && <small className="sbs_tag" title="Sin código de barras en Plex: buscalo por nombre y cargá la cantidad a mano">sin código</small>}
                {retenidas > 0 && <small className="sbs_tag sol_lotes_venc" title={`Vencen en menos de ${vtoMeses} meses: no se mandan, quedan registradas`}>{retenidas} u. no se mandan</small>}
            </div>
            <div className="sol_actual_cant">
                <span>Pedido <b>{i.cantidadSolicitada}</b>
                    {i.cantidadOriginal > i.cantidadSolicitada && <small className="sol_ident" title="Se ajustó al stock de hoy para que te quede lo indicado"> (Compras pidió {i.cantidadOriginal})</small>}
                </span>
                {quedar != null && (
                    <span title="Stock en Plex menos lo pedido: lo que tiene que quedarte en la sucursal">
                        Stock Plex <b>{i.stockPlex}</b> · Debe quedar <b className={`sol_quedar${quedar < 0 ? " sol_quedar--neg" : ""}`}>{quedar}</b>
                    </span>
                )}
                <div className="sol_cant">
                    <button type="button" onClick={() => { onFijar(p - 1); onEnfocar(); }} disabled={p <= 0}>−</button>
                    <input type="number" min="0" max={i.cantidadSolicitada} value={p} onChange={(e) => onFijar(e.target.value)} />
                    <button type="button" onClick={() => { onFijar(p + 1); onEnfocar(); }} disabled={completa}>+</button>
                </div>
                {completa && <span className="sol_check">Completo</span>}
            </div>
            {!completa && (
                <div className="sol_motivo">
                    <select value={m.tipo || ""} onChange={(e) => onMotivo({ ...m, tipo: e.target.value })}>
                        <option value="">— Si mandás menos, ¿por qué? —</option>
                        {MOTIVOS_ARMADO.map((x) => <option key={x} value={x}>{x}</option>)}
                    </select>
                    {m.tipo === "Otro" && (
                        <input type="text" maxLength={120} value={m.texto || ""} placeholder="Escribí el motivo"
                            onChange={(e) => onMotivo({ ...m, texto: e.target.value })} />
                    )}
                </div>
            )}
            {p > 0 && i.requiereLote && (
                <LotesLinea
                    item={i} cantidad={p} filas={filas} buscarVencimiento={buscarVencimiento}
                    vtoMinimo={vtoMinimo} vtoMinimoMeses={vtoMeses}
                    onCambiar={onCambiarLotes}
                />
            )}
        </div>
    );
}
