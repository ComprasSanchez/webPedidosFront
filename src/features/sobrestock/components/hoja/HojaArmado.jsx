// features/sobrestock/components/hoja/HojaArmado.jsx
// Lista de la solicitud para llevar en papel mientras se buscan los productos en la sucursal: orden alfabético, con lo pedido, el
// stock de Plex y lo que tiene que quedar, y lugar para tildar, anotar lo armado y el lote/vencimiento. Se arma con lo que ya trae
// la solicitud (no consulta nada). Misma mecánica y estilos que HojaDevolucion: portal en <body>, abre el diálogo de impresión
// y avisa con onListo al cerrarlo.
import { createPortal } from "react-dom";
import logo from "../../../../assets/logo.png";
import useImprimirAlMontar from "../../hooks/useImprimirAlMontar";
import { fecha, num } from "../../utils/formato";
import "../../../../styles/hojaDevolucion.scss";

const eanDe = (i) => i.codebars.find((c) => /^\d{13}$/.test(c)) || i.codebars[0] || "";

export default function HojaArmado({ sol, onListo }) {
    useImprimirAlMontar(onListo);

    // Lo que el stock de hoy no deja mandar no se busca: no figura en la lista (se avisa al pie)
    const items = sol.items.filter((i) => i.cantidadSolicitada > 0)
        .sort((a, b) => a.producto.localeCompare(b.producto, "es", { sensitivity: "base" }));
    const omitidos = sol.items.length - items.length;
    const totalUnidades = items.reduce((s, i) => s + i.cantidadSolicitada, 0);
    const pie = `Armado de sobrestock · Solicitud Nº ${sol.id} · ${sol.sucursal}`.replace(/["\\]/g, "\\$&");

    return createPortal(
        <div className="hdv">
            <style>{`@page { size: A4; margin: 10mm 10mm 12mm;
                @bottom-left { content: "${pie}"; font: 7pt Arial, sans-serif; color: #888; }
                @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 7pt Arial, sans-serif; color: #888; } }`}</style>

            <header className="hdv_cab">
                <img src={logo} alt="Farmacias Sánchez Antoniolli" />
                <div className="hdv_titulo">
                    <h1>LISTA DE ARMADO · SOBRESTOCK</h1>
                    <div>Para buscar los productos en la sucursal</div>
                </div>
            </header>

            <div className="hdv_datos">
                <div><span>Sucursal</span><b>{sol.sucursal}</b></div>
                <div><span>Solicitud</span><b>Nº {sol.id}</b></div>
                <div><span>Productos</span><b>{num(items.length)}</b></div>
                <div><span>Unidades a mandar</span><b>{num(totalUnidades)}</b></div>
                <div><span>Pedida</span><b>{fecha(sol.solicitadoAt)}</b></div>
            </div>

            {sol.observaciones && <div className="hdv_nota">Nota de Compras: {sol.observaciones}</div>}

            <table className="hdv_tabla hdv_tabla--armado">
                <thead>
                    <tr>
                        <th className="chk">Ok</th><th className="ean">EAN</th><th>Producto</th>
                        <th className="n">Pedido</th><th className="n">Stock Plex</th><th className="n">Debe quedar</th>
                        <th className="arm">Armado</th><th className="lv">Lote / Vto.</th>
                    </tr>
                </thead>
                <tbody>
                    {items.map((i) => {
                        const quedar = i.stockPlex == null ? null : i.stockPlex - i.cantidadSolicitada;
                        return (
                            <tr key={i.id}>
                                <td className="chk"><i /></td>
                                <td className="ean">{eanDe(i) || "—"}</td>
                                <td>{i.producto}</td>
                                <td className="n ped">{num(i.cantidadSolicitada)}</td>
                                <td className="n">{i.stockPlex ?? "—"}</td>
                                <td className={`n${quedar != null && quedar < 0 ? " rojo" : ""}`}>{quedar ?? "—"}</td>
                                <td className="arm"><i /></td>
                                <td className="lv">{i.requiereLote ? <i /> : <span className="sl">no requiere</span>}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            <div className="hdv_ref">
                <b>Debe quedar</b> = stock de Plex menos lo pedido: es lo que tiene que quedarte en la sucursal. En <b>rojo</b>: el stock de Plex no alcanza, revisá el stock físico antes de mandar.
                {omitidos > 0 && <> No figuran {omitidos} producto{omitidos > 1 ? "s" : ""} sin nada para mandar (el stock de hoy no alcanza para lo que debe quedar).</>}
            </div>
            <div className="hdv_totales"><div>Productos: <b>{num(items.length)}</b></div><div>Unidades: <b>{num(totalUnidades)}</b></div></div>
        </div>,
        document.body
    );
}
