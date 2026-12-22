// features/sobrestock/components/solicitudes/LotesLinea.jsx
// Sucursal: lote y vencimiento de las unidades que manda de UN producto. Compras ofrece los lotes probables (según los remitos
// del depósito en Quantio) como botones para elegir: no se cargan solos, la sucursal tiene que elegir uno (o escribirlo) mirando
// la caja, y las cantidades tienen que sumar lo que manda.
import { useRef } from "react";
import { esRetenido, estaVencido, fechaCorta, filaVacia, formatearVtoTipeado, parseVto, sumaFilas, unidadesRetenidas, validarFilas, vtoAMesAnio } from "../../logic/lotes";

// buscarVencimiento(idProducto, lote) -> Promise<"YYYY-MM-DD" | null>: busca el lote en Quantio (lo pasa ArmarSolicitud)
// vtoMinimo: "YYYY-MM-DD" desde el que se puede mandar (lo calcula el servidor). Las filas que vencen antes no se mandan.
export default function LotesLinea({ item, cantidad, filas, onCambiar, buscarVencimiento, vtoMinimo, vtoMinimoMeses = 2 }) {
    const sugeridos = item.lotesSugeridos || [];
    const asignadas = sumaFilas(filas);
    const retenidas = unidadesRetenidas(filas, vtoMinimo);
    const falta = cantidad - asignadas;
    const v = validarFilas(filas, cantidad);

    // Siempre las filas más nuevas: la búsqueda del vencimiento es asíncrona y no tiene que pisar lo que se tipeó mientras tanto
    const filasRef = useRef(filas);
    filasRef.current = filas;

    const cambiarFila = (k, parche) => onCambiar(filas.map((f, j) => (j === k ? {
        ...f, ...parche,
        ...("vto" in parche ? { vtoAuto: false } : {}),   // si la sucursal toca el vencimiento, ya no se pisa solo
    } : f)));

    // Al terminar de escribir el lote se completa el vencimiento (primero con los lotes sugeridos, si no, buscándolo en Quantio).
    // No pisa un vencimiento escrito a mano; sí reemplaza uno completado solo si cambió el lote.
    const completarVto = async (k) => {
        const f = filasRef.current[k];
        const lote = String(f?.lote ?? "").trim().toUpperCase();
        if (!lote || (f.vto && !f.vtoAuto)) return;
        const iso = sugeridos.find((s) => s.lote === lote)?.vencimiento || (buscarVencimiento ? await buscarVencimiento(item.idProducto, lote) : null);
        const act = filasRef.current[k];
        if (!act || String(act.lote ?? "").trim().toUpperCase() !== lote || (act.vto && !act.vtoAuto)) return;   // cambió mientras buscaba
        if (iso) onCambiar(filasRef.current.map((x, j) => (j === k ? { ...x, vto: vtoAMesAnio(iso), vtoAuto: true } : x)));
        else if (act.vtoAuto) onCambiar(filasRef.current.map((x, j) => (j === k ? { ...x, vto: "", vtoAuto: false } : x)));
    };
    const quitar = (k) => onCambiar(filas.filter((_, j) => j !== k));
    const agregar = (fila) => onCambiar([...filas, fila]);

    // Elegir un lote de los que figuran para la sucursal: va a la primera fila vacía (conserva sus unidades) o suma una fila con lo que falta
    const elegirSugerido = (s) => {
        const vto = vtoAMesAnio(s.vencimiento);
        const k = filas.findIndex((f) => !String(f.lote ?? "").trim() && !String(f.vto ?? "").trim());
        if (k >= 0) onCambiar(filas.map((f, j) => (j === k ? { ...f, lote: s.lote, vto, vtoAuto: false, cant: f.cant > 0 ? f.cant : Math.max(0, falta) } : f)));
        else agregar({ lote: s.lote, vto, cant: Math.max(0, falta) });
    };

    // Sugeridos que todavía no están en las filas (para sumarlos con un toque)
    const enFilas = new Set(filas.map((f) => `${String(f.lote).trim().toUpperCase()}|${parseVto(f.vto) || ""}`));
    const sugeridosLibres = sugeridos.filter((s) => !enFilas.has(`${s.lote}|${s.vencimiento}`));

    let estado;
    if (v.ok) estado = <span className="sol_lotes_estado ok">✔ Lotes completos</span>;
    else if (falta > 0) estado = <span className="sol_lotes_estado pend">Faltan asignar {falta} u.</span>;
    else if (falta < 0) estado = <span className="sol_lotes_estado err">Te pasaste por {-falta} u.</span>;
    else estado = <span className="sol_lotes_estado pend">Completá lote y vencimiento</span>;

    return (
        <div className="sol_lotes">
            <div className="sol_lotes_cab">
                <b>Lote y vencimiento</b>
                {estado}
            </div>
            {retenidas > 0 && (
                <div className="sol_lotes_aviso">
                    <b>{retenidas} u. no se mandan</b>: vencen en menos de {vtoMinimoMeses} meses (antes del {fechaCorta(vtoMinimo)}).
                    Separalas y dejalas en la sucursal: quedan registradas.
                </div>
            )}
            {!sugeridos.length && (
                <div className="sol_meta">No hay datos de lote de este producto: escribilos como figuran en la caja.</div>
            )}
            {sugeridos.length > 0 && (
                <div className="sol_meta">Mirá el lote en la caja y elegí el que coincide entre los que el depósito le mandó a tu sucursal, o escribilo si es otro.</div>
            )}

            {filas.map((f, k) => {
                const iso = parseVto(f.vto);
                const retenida = esRetenido(iso, vtoMinimo);
                return (
                    <div className={`sol_lotes_fila${retenida ? " sol_lotes_fila--ret" : ""}`} key={k}>
                        <input type="text" className="lote" placeholder="Lote" maxLength={40} value={f.lote} aria-label="Lote"
                            onChange={(e) => cambiarFila(k, { lote: e.target.value })} onBlur={() => completarVto(k)} />
                        <input type="text" className="vto" placeholder="MM/AAAA" inputMode="numeric" maxLength={7} value={f.vto} aria-label="Vencimiento (mes y año)"
                            onChange={(e) => cambiarFila(k, { vto: formatearVtoTipeado(e.target.value) })} />
                        <input type="number" className="cant" min="1" value={f.cant || ""} aria-label="Unidades de este lote"
                            onChange={(e) => cambiarFila(k, { cant: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} />
                        <span className="sol_meta">u.</span>
                        {f.vtoAuto && <small className="sbs_tag" title="Vencimiento completado según el lote, verificá que coincida con la caja">vto completado</small>}
                        {iso && estaVencido(iso) && <small className="sbs_tag sol_lotes_venc">vencido</small>}
                        {retenida && <small className="sbs_tag sol_lotes_venc">No se manda: vence en menos de {vtoMinimoMeses} meses</small>}
                        <button type="button" className="sol_lotes_quitar" onClick={() => quitar(k)} title="Quitar este lote" aria-label="Quitar este lote">×</button>
                    </div>
                );
            })}

            <div className="sol_lotes_pie">
                <button type="button" className="sbs_btn sbs_btn--sec" onClick={() => agregar(filaVacia(Math.max(0, falta)))}>+ Agregar otro lote</button>
                {sugeridosLibres.map((s) => (
                    <button type="button" key={`${s.lote}|${s.vencimiento}`} className="sol_lotes_sug"
                        title="Elegir este lote: verificá que figure en la caja"
                        onClick={() => elegirSugerido(s)}>
                        {s.lote} · {vtoAMesAnio(s.vencimiento)}
                    </button>
                ))}
            </div>
        </div>
    );
}
