// features/sobrestock/components/envios/TablaEnvios.jsx
// Lista de envíos al depósito: casilla para la hoja impresa, estado, totales y acciones. Tocar una fila despliega el detalle.
import { Fragment } from "react";
import { ESTADOS_ENVIO } from "../../constants";
import { fecha, num, pesos } from "../../utils/formato";
import DetalleEnvio from "./DetalleEnvio";

const imprimible = (e) => e.estado === "enviado" || e.estado === "recibido";

export default function TablaEnvios({
    envios, abierto, onAbrir, selImp, onAlternarImp, puedeRecibir, onDescargarAlta, onIrARecepcion, onCancelar,
}) {
    return (
        <div className="sbs_tabla_wrap">
            <table className="sbs_tabla">
                <thead>
                    <tr><th className="sbs_col_imp" title="Elegir para la hoja impresa">🖨</th><th>#</th><th>Sucursal</th><th>Fecha</th><th>Estado</th><th className="n">Líneas</th><th className="n">Unidades</th><th className="n">Costo</th><th></th></tr>
                </thead>
                <tbody>
                    {envios.map((e) => (
                        <Fragment key={e.id}>
                            <tr className="clic" onClick={() => onAbrir(abierto === e.id ? null : e.id)}>
                                <td className="sbs_col_imp" onClick={(ev) => ev.stopPropagation()}>
                                    {imprimible(e) && (
                                        <input type="checkbox" checked={selImp.includes(e.id)} onChange={() => onAlternarImp(e)}
                                            aria-label={`Incluir el envío ${e.id} en la hoja impresa`} />
                                    )}
                                </td>
                                <td>{e.id}</td><td>{e.sucursal_codigo}</td><td>{fecha(e.created_at)}</td>
                                <td><span className={`sbs_estado sbs_estado--${e.estado}`}>{ESTADOS_ENVIO[e.estado] || e.estado}</span></td>
                                <td className="n">{e.total_renglones}</td><td className="n">{num(e.total_unidades)}</td><td className="n">{pesos(e.total_costo)}</td>
                                <td className="acc" onClick={(ev) => ev.stopPropagation()}>
                                    {e.estado === "recibido" && puedeRecibir && <button className="sbs_btn sbs_btn--sec" onClick={() => onDescargarAlta(e.id)}>Archivo alta</button>}
                                    {e.estado === "enviado" && puedeRecibir && <button className="sbs_btn" onClick={onIrARecepcion}>Recibir</button>}
                                    {e.estado === "enviado" && <button className="sbs_btn sbs_btn--sec" onClick={() => onCancelar(e.id)}>Cancelar</button>}
                                </td>
                            </tr>
                            {abierto === e.id && <DetalleEnvio envio={e} envios={envios} />}
                        </Fragment>
                    ))}
                    {!envios.length && <tr><td colSpan="9" className="vacio">Todavía no hay envíos.</td></tr>}
                </tbody>
            </table>
        </div>
    );
}
