// features/sobrestock/components/hoja/HojaDevolucion.jsx
// Hoja que viaja con la mercadería de la sucursal al depósito (uno o varios envíos juntos). Se arma con
// GET /api/sobrestock/envios/imprimir y se imprime en A4: una línea por producto en orden alfabético, con el total y el detalle
// de lotes. Se monta fuera de la app (portal en <body>), abre el diálogo de impresión y avisa con onListo al cerrarlo.
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import logo from "../../../../assets/logo.png";
import { vtoAMesAnio } from "../../logic/lotes";
import { num } from "../../utils/formato";
import "../../../../styles/hojaDevolucion.scss";

const MESES_ROJO = 6;   // vencimientos a menos de 6 meses de la fecha de impresión van en rojo

// "YYYY-MM-DD..." + n meses -> "YYYY-MM-DD"
function sumarMeses(iso, n) {
    const [a, m, d] = String(iso).slice(0, 10).split("-").map(Number);
    const total = a * 12 + (m - 1) + n;
    const anio = Math.floor(total / 12);
    const mes = (total % 12) + 1;
    const dia = Math.min(d, new Date(Date.UTC(anio, mes, 0)).getUTCDate());
    return `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

// "2026-12-11 12:40:05" -> "11/12/2026 12:40"
const fechaHora = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(s ?? ""));
    return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : "";
};


export default function HojaDevolucion({ datos, onListo }) {
    const listoRef = useRef(onListo);
    listoRef.current = onListo;

    const nros = datos.envios.map((e) => e.id).join(", ");
    const limiteRojo = sumarMeses(datos.impresa, MESES_ROJO);
    // Pie de cada página (en @page solo va texto fijo: se escapan comillas y barras)
    const pie = `Devolución de sobrestock · ${datos.sucursal} · Envíos Nº ${nros}`.replace(/["\\]/g, "\\$&");

    // Imprime cuando el logo ya cargó (si no, sale la hoja sin logo). window.print() bloquea hasta que se cierra el diálogo.
    // La limpieza deja todo en "hecho": en desarrollo (StrictMode) el efecto corre dos veces y no tiene que imprimir dos.
    useEffect(() => {
        let hecho = false;
        const imprimir = () => {
            if (hecho) return;
            hecho = true;
            window.print();
            listoRef.current?.();
        };
        const img = document.querySelector(".hdv img");
        const timers = [];
        if (img && !img.complete) {
            img.addEventListener("load", imprimir);
            img.addEventListener("error", imprimir);
        } else {
            timers.push(setTimeout(imprimir, 50));
        }
        timers.push(setTimeout(imprimir, 3000));   // por si el logo no avisa
        return () => {
            hecho = true;
            timers.forEach(clearTimeout);
            img?.removeEventListener("load", imprimir);
            img?.removeEventListener("error", imprimir);
        };
    }, []);

    return createPortal(
        <div className="hdv">
            <style>{`@page { size: A4; margin: 10mm 10mm 12mm;
                @bottom-left { content: "${pie}"; font: 7pt Arial, sans-serif; color: #888; }
                @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 7pt Arial, sans-serif; color: #888; } }`}</style>

            <header className="hdv_cab">
                <img src={logo} alt="Farmacias Sánchez Antoniolli" />
                <div className="hdv_titulo">
                    <h1>DEVOLUCIÓN DE SOBRESTOCK</h1>
                    <div>Remito interno · Sucursal → Depósito central</div>
                </div>
            </header>

            <div className="hdv_datos">
                <div><span>Sucursal</span><b>{datos.sucursal}</b></div>
                <div><span>{datos.envios.length > 1 ? "Envíos" : "Envío"}</span><b>Nº {nros}</b></div>
                <div><span>Productos</span><b>{num(datos.totalProductos)}</b></div>
                <div><span>Unidades</span><b>{num(datos.totalUnidades)}</b></div>
                <div><span>Bultos</span><b>{datos.bultos != null ? num(datos.bultos) : "______"}</b></div>
                <div><span>Impresa</span><b>{fechaHora(datos.impresa)}</b></div>
            </div>

            <table className="hdv_tabla">
                <thead>
                    <tr><th className="cod">Código</th><th>Producto</th><th className="est">Estación</th><th className="lote">Lote</th><th className="vto">Vto.</th><th className="n">Total</th><th className="chk">Control</th></tr>
                </thead>
                <tbody>
                    {datos.productos.map((p) => {
                        // Con más de un lote (o lote + unidades sin lote) se detalla cuánto va en cada uno
                        const partes = [...p.lotes];
                        const varios = partes.length + (p.sinLote > 0 ? 1 : 0) > 1;
                        return (
                            <tr key={p.idProducto}>
                                <td className="cod">{p.idProducto}</td>
                                <td>{p.producto}</td>
                                <td className="est">{p.estacion || "—"}</td>
                                <td className="lote">
                                    {partes.map((l) => (
                                        <div key={`${l.lote}|${l.vencimiento}`}>{l.lote}{varios && <span className="lc"> · {l.cantidad} u.</span>}</div>
                                    ))}
                                    {p.sinLote > 0 && <div className="sl">sin lote{varios && <span className="lc"> · {p.sinLote} u.</span>}</div>}
                                </td>
                                <td className="vto">
                                    {partes.map((l) => (
                                        <div key={`${l.lote}|${l.vencimiento}`} className={l.vencimiento < limiteRojo ? "rojo" : ""}>{vtoAMesAnio(l.vencimiento)}</div>
                                    ))}
                                    {p.sinLote > 0 && <div>—</div>}
                                </td>
                                <td className="n">{num(p.total)}</td>
                                <td className="chk"><i /></td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            <div className="hdv_ref">En <b>rojo</b>: vence en menos de {MESES_ROJO} meses.</div>
            <div className="hdv_totales"><div>Productos: <b>{num(datos.totalProductos)}</b></div><div>Unidades: <b>{num(datos.totalUnidades)}</b></div></div>

            <div className="hdv_firmas">
                <div>Entrega (sucursal)<div className="f">Aclaración: ______________________</div></div>
                <div>Transporta<div className="f">Aclaración: ______________________</div></div>
                <div>Recibe (depósito)<div className="f">Aclaración: ______________________<br /><br />Fecha: ____ / ____ / ______</div></div>
            </div>
        </div>,
        document.body
    );
}
