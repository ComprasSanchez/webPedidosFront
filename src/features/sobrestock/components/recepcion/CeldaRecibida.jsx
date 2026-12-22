// features/sobrestock/components/recepcion/CeldaRecibida.jsx
// Unidades recibidas de un producto. Si la sucursal informó lotes, se cuenta cada lote por separado; si no, un solo contador.
// A la izquierda muestra la estación de preparación del depósito (dónde se guarda el producto).
import { vtoAMesAnio } from "../../logic/lotes";
import { num } from "../../utils/formato";

export default function CeldaRecibida({ item, recibidas, porLote, onFijar, onFijarLote }) {
    const i = item;
    const p = recibidas;
    const completa = p >= i.cantidadEnviada;
    return (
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
                                    <button type="button" onClick={() => onFijarLote(l, c - 1)} disabled={c <= 0}>−</button>
                                    <input type="number" min="0" max={l.cantidad} value={c} onChange={(e) => onFijarLote(l, e.target.value)} aria-label={`Unidades recibidas del lote ${l.lote}`} />
                                    <button type="button" onClick={() => onFijarLote(l, c + 1)} disabled={c >= l.cantidad}>+</button>
                                </div>
                            </div>
                        );
                    })}
                    {i.lotes.length > 1 && <div className="sol_lote_total">Total: <b>{num(p)}</b> de {num(i.cantidadEnviada)}</div>}
                </div>
            ) : (
                <div className="sol_cant">
                    <button type="button" onClick={() => onFijar(i, p - 1)} disabled={p <= 0}>−</button>
                    <input type="number" min="0" max={i.cantidadEnviada} value={p} onChange={(e) => onFijar(i, e.target.value)} />
                    <button type="button" onClick={() => onFijar(i, p + 1)} disabled={completa}>+</button>
                </div>
            )}
        </div>
    );
}
