// features/sobrestock/components/solicitudes/ListaSolicitud.jsx
// Lista completa de la solicitud (columna derecha). Tocar una fila la trae como producto en curso.

export default function ListaSolicitud({ visibles, filtro, pist, resaltado, estadoDe, onElegir }) {
    return (
        <div className="sbs_tabla_wrap sol_lista_scroll">
            <table className="sbs_tabla sol_tabla sol_tabla--lista">
                <thead>
                    <tr><th>Producto</th><th className="n">Pedido</th><th className="n" title="Stock actual de tu sucursal en Plex">Stock Plex</th><th className="n" title="Stock en Plex menos lo pedido: lo que tiene que quedarte en la sucursal">Debe quedar</th><th className="n">Armado</th><th>Estado</th></tr>
                </thead>
                <tbody>
                    {!visibles.length && <tr><td colSpan="6" className="vacio">Ningún producto coincide con “{filtro.trim()}”.</td></tr>}
                    {visibles.map((i) => {
                        const p = pist[i.id] || 0;
                        const est = estadoDe(i);
                        const stock = i.stockPlex;   // null: no se pudo consultar Plex
                        const quedar = stock == null ? null : stock - i.cantidadSolicitada;
                        return (
                            <tr key={i.id} id={`sbs_fila_${i.id}`} onClick={() => onElegir(i)}
                                className={`${p >= i.cantidadSolicitada ? "sol_ok" : ""} ${resaltado === i.id ? "sol_res" : ""}`}>
                                <td>
                                    {i.producto}
                                    {i.codebars.length > 0 && <small className="sol_ident">EAN {i.codebars.find((c) => /^\d{13}$/.test(c)) || i.codebars[0]}</small>}
                                    {i.troquel && <small className="sol_ident">Troquel {i.troquel}</small>}
                                </td>
                                <td className="n">
                                    {i.cantidadOriginal > i.cantidadSolicitada
                                        ? <span title={`Compras pidió ${i.cantidadOriginal}: se ajustó al stock de hoy para que te quede lo indicado`}><s className="sol_ident">{i.cantidadOriginal}</s> {i.cantidadSolicitada}</span>
                                        : i.cantidadSolicitada}
                                </td>
                                <td className="n">{stock ?? "—"}</td>
                                <td className="n">
                                    {quedar == null ? "—" : (
                                        <span className={`sol_quedar${quedar < 0 ? " sol_quedar--neg" : ""}`}
                                            title={quedar < 0 ? "El stock de Plex no alcanza para lo pedido: revisá el stock físico antes de mandar" : undefined}>
                                            {quedar}
                                        </span>
                                    )}
                                </td>
                                <td className="n"><b>{p}</b></td>
                                <td>{est.t && <span className={`sol_est sol_est--${est.c}`}>{est.t}</span>}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
