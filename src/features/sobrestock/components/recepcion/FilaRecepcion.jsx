// features/sobrestock/components/recepcion/FilaRecepcion.jsx
// Un producto del envío en la tabla de recepción: enviado, recibido y, si llegó menos, el motivo.
import { MOTIVOS_RECEPCION } from "../../constants";
import CeldaRecibida from "./CeldaRecibida";

export default function FilaRecepcion({ item, recibidas, motivo, resaltada, porLote, onFijar, onFijarLote, onMotivo }) {
    const i = item;
    const completa = recibidas >= i.cantidadEnviada;
    const m = motivo || {};
    return (
        <tr id={`sbs_rec_fila_${i.id}`} className={`${completa ? "sol_ok" : ""} ${resaltada ? "sol_res" : ""}`}>
            <td>
                {i.producto}{!i.codebars.length && <small className="sbs_tag" title="Sin código de barras en Plex: buscalo por nombre y cargá la cantidad a mano">sin código</small>}
            </td>
            <td className="n"><b>{i.cantidadEnviada}</b></td>
            <td className="n">
                <CeldaRecibida item={i} recibidas={recibidas} porLote={porLote} onFijar={onFijar} onFijarLote={onFijarLote} />
            </td>
            <td>
                {completa ? <span className="sol_check">Completo</span> : (
                    <div className="sol_motivo">
                        <select value={m.tipo || ""} onChange={(e) => onMotivo({ ...m, tipo: e.target.value })}>
                            <option value="">— Elegí un motivo —</option>
                            {MOTIVOS_RECEPCION.map((x) => <option key={x} value={x}>{x}</option>)}
                        </select>
                        {m.tipo === "Otro" && (
                            <input type="text" maxLength={120} value={m.texto || ""} placeholder="Escribí el motivo"
                                onChange={(e) => onMotivo({ ...m, texto: e.target.value })} />
                        )}
                    </div>
                )}
            </td>
        </tr>
    );
}
