// features/sobrestock/components/solicitudes/ArmarSolicitud.jsx
// Armado de UNA solicitud: a la izquierda lo que se está haciendo (campo de pistoleo y producto en curso), a la derecha la lista completa.
// Toda la lógica está en useArmarSolicitud; acá solo se arma la pantalla.
import { useState } from "react";
import useArmarSolicitud from "../../hooks/useArmarSolicitud";
import { loteAnterior } from "../../logic/lotes";
import { fecha, num } from "../../utils/formato";
import BuscarPorNombre from "../common/BuscarPorNombre";
import HojaArmado from "../hoja/HojaArmado";
import CampoPistoleo from "./CampoPistoleo";
import KpisSolicitud from "./KpisSolicitud";
import ListaSolicitud from "./ListaSolicitud";
import ModalFaltantes from "./ModalFaltantes";
import ProductoEnCurso from "./ProductoEnCurso";

export default function ArmarSolicitud({ id, onVolver, onTerminada }) {
    const a = useArmarSolicitud(id, onTerminada);
    const [imprimiendo, setImprimiendo] = useState(false);   // lista en papel para ir buscando los productos
    const { sol, itModo, modoActivo, actual, items } = a;

    if (a.cargando) return <div className="sbs_msg">Cargando solicitud…</div>;
    if (a.error) return <div className="sbs_msg sbs_msg--err">{a.error} <button className="sbs_btn sbs_btn--sec" onClick={onVolver}>Volver</button></div>;
    if (sol.estado !== "solicitado") {
        return <div className="sbs_msg">Esta solicitud ya fue {sol.estado === "enviado" ? "enviada" : sol.estado}. <button className="sbs_btn sbs_btn--sec" onClick={onVolver}>Volver</button></div>;
    }

    return (
        <div className="sol">
            <div className="sol_cab">
                <button type="button" className="sbs_btn sbs_btn--sec sol_volver" onClick={onVolver}>‹ Volver</button>
                <div>
                    <h2>Solicitud #{sol.id}</h2>
                    <span className="sol_meta">Pedida por {sol.solicitadoPor || "Compras"} · {fecha(sol.solicitadoAt)}</span>
                </div>
                <button type="button" className="sbs_btn sbs_btn--sec sol_imprimir" onClick={() => setImprimiendo(true)}
                    title="Imprime la lista de productos para ir buscándolos en papel">🖨 Imprimir lista</button>
            </div>
            {imprimiendo && <HojaArmado sol={sol} onListo={() => setImprimiendo(false)} />}
            {sol.observaciones && <div className="sol_nota">💬 {sol.observaciones}</div>}

            {a.modalFalta && (
                <ModalFaltantes cantidad={a.faltaMotivo.length} onDejarPendiente={a.dejarPendienteYContinuar} onVolver={a.cerrarModalFalta} />
            )}

            <KpisSolicitud
                totPist={a.totPist} totSolic={a.totSolic} completas={a.completas} totalLineas={items.length}
                lineasConLote={a.conLote.length} lotesOk={a.lotesOk} totRet={a.totRet} vtoMeses={a.vtoMeses}
            />

            <div className="sol_cols">
                {/* Izquierda: lo que se está haciendo (el último producto pistoleado queda siempre acá, debajo del campo) */}
                <div className="sol_izq">
                    <CampoPistoleo
                        modoActivo={modoActivo} itModo={itModo} entrada={a.entrada} entradaVto={a.entradaVto}
                        codigo={a.codigo} onCodigo={a.setCodigo} codigoVto={a.codigoVto} onCodigoVto={a.setCodigoVto}
                        filas={itModo ? a.filasDe(itModo) : []}
                        loteAnterior={modoActivo?.fase === "lote" ? loteAnterior(a.filasRef(itModo)) : null}
                        ultimo={a.ultimo}
                        onProcesar={a.procesarEntrada} onCancelar={a.cancelarModo} onEnfocar={a.enfocar}
                        onRepetirLote={() => { a.repetirLote(itModo); a.enfocar(); }}
                        onElegirSugerido={(s) => { a.cargarLote(itModo, s.lote, s.vencimiento); a.enfocar(); }}
                    />

                    <BuscarPorNombre id="sbs_buscar" valor={a.filtro} onChange={a.setFiltro} onEnter={a.buscarEnter} visibles={a.visibles.length} total={items.length} />

                    {actual ? (
                        <ProductoEnCurso
                            item={actual} armadas={a.pist[actual.id] || 0} motivo={a.motivo[actual.id]}
                            retenidas={a.retenidasDe(actual)} vtoMeses={a.vtoMeses} vtoMinimo={sol.vtoMinimo}
                            filas={a.filasDe(actual)} buscarVencimiento={a.buscarVencimiento}
                            onFijar={(v) => a.fijar(actual, v)}
                            onMotivo={(m) => a.setMotivo((prev) => ({ ...prev, [actual.id]: m }))}
                            onCambiarLotes={(nuevas) => a.setLotesEdit((prev) => ({ ...prev, [actual.id]: nuevas }))}
                            onEnfocar={a.enfocar}
                        />
                    ) : (
                        <div className="sol_actual sol_actual--vacio">Pistoleá un producto o tocá uno de la lista: acá lo ves con su cantidad, motivo y lote.</div>
                    )}

                    {a.sinLote.length > 0 && (
                        <div className="sol_pendiente_atajo">
                            <span>Falta lote y vencimiento en <b>{a.sinLote.length}</b> producto{a.sinLote.length > 1 ? "s" : ""}. No podés enviar hasta completarlos.</span>
                            <button type="button" className="sbs_btn sbs_btn--sec" onClick={a.completarLotes}>Completar uno por uno</button>
                        </div>
                    )}
                    {a.pendientes.length > 0 && (
                        <div className="sol_nota">🕓 Quedan pendientes <b>{num(a.unidPendientes)}</b> u. de {a.pendientes.length} producto{a.pendientes.length > 1 ? "s" : ""}: al confirmar se crea una solicitud nueva con ese resto para armarlo después.</div>
                    )}

                    <div className="sbs_barra sol_pie">
                        <input type="text" maxLength={150} value={a.obs} onChange={(e) => a.setObs(e.target.value)} placeholder="Comentario para el depósito (opcional)" />
                        <button type="button" className="sbs_btn" disabled={a.enviando} onClick={a.confirmar}>
                            {a.enviando ? "Enviando…" : `Confirmar envío (${num(a.totEnviar)} u.)`}
                        </button>
                    </div>
                </div>

                {/* Derecha: la lista completa. Tocar una fila la trae a la izquierda. */}
                <div className="sol_der">
                    <ListaSolicitud visibles={a.visibles} filtro={a.filtro} pist={a.pist} resaltado={a.resaltado} estadoDe={a.estadoDe} onElegir={a.elegirDeLista} />
                </div>
            </div>
        </div>
    );
}
