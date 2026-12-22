// features/sobrestock/components/informe/TablaInforme.jsx
// Renglones con sobrestock: se marca cuáles se mandan y cuántas unidades de cada uno.
import { num, pesos } from "../../utils/formato";

export default function TablaInforme({ items, sel, onSel, cant, onCant, todosMarcados, onMarcarTodos }) {
    return (
        <div className="sbs_tabla_wrap">
            <table className="sbs_tabla">
                <thead>
                    <tr>
                        <th><input type="checkbox" title="Seleccionar todos" checked={todosMarcados} onChange={(e) => onMarcarTodos(e.target.checked)} /></th><th>Producto</th><th>Laboratorio</th>
                        <th className="n">Stock</th><th className="n">Surtido</th><th className="n">Vta 90d</th>
                        <th className="n">Sobrante</th><th className="n">Costo u.</th><th className="n">Valor</th>
                        <th className="n">A enviar</th>
                    </tr>
                </thead>
                <tbody>
                    {items.map((i) => (
                        <tr key={i.idProducto} className={sel[i.idProducto] ? "" : "off"}>
                            <td><input type="checkbox" checked={!!sel[i.idProducto]} onChange={(e) => onSel({ ...sel, [i.idProducto]: e.target.checked })} /></td>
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
                                    onChange={(e) => onCant({ ...cant, [i.idProducto]: Math.min(i.disponible, Math.max(0, Number(e.target.value) || 0)) })} />
                            </td>
                        </tr>
                    ))}
                    {!items.length && <tr><td colSpan="10" className="vacio">Sin sobrestock con los filtros elegidos.</td></tr>}
                </tbody>
            </table>
        </div>
    );
}
