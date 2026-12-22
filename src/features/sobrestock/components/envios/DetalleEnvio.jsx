// features/sobrestock/components/envios/DetalleEnvio.jsx
// Detalle desplegado de un envío: pedido / enviado / recibido por producto, motivos, bultos de la hoja y comentario del depósito.

export default function DetalleEnvio({ envio: e, envios }) {
    const comparten = envios.filter((x) => x.bultos_id === e.bultos_id && x.id !== e.id);
    return (
        <tr className="detalle"><td colSpan="9">
            <table className="sbs_tabla sbs_tabla--int">
                <thead><tr><th>Producto</th><th className="n">Pedido</th><th className="n">Enviado</th><th className="n">Recibido</th><th>Motivo si fue menos</th></tr></thead>
                <tbody>{e.items.map((d) => (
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
                    {comparten.length > 0 && ` · comparte hoja con ${comparten.map((x) => `#${x.id}`).join(", ")}`}
                </div>
            )}
            {e.observaciones_recepcion && <div className="sbs_nota_rec">💬 Depósito: {e.observaciones_recepcion}</div>}
        </td></tr>
    );
}
