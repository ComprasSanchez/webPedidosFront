// features/sobrestock/components/envios/PreguntaBultos.jsx
// Antes de imprimir la hoja de envíos que siguen en camino se pregunta cuántos bultos lleva en total. El número sale impreso en la hoja
// y el depósito lo controla al recibir.
import CampoBultos from "../common/CampoBultos";

export default function PreguntaBultos({ pregunta, preparando, onCambiar, onConfirmar, onCancelar }) {
    const { ids, valor } = pregunta;
    return (
        <div className="sol_bultos_pregunta">
            <div className="sol_bultos_pregunta_txt">
                <b>¿Cuántos bultos mandás al depósito?</b>
                <p>
                    Un bulto es cada caja, bolsa o paquete que sale de la sucursal. Contalos y cargá el total: va impreso en la hoja
                    ({ids.length > 1 ? `junta ${ids.length} envíos` : `envío #${ids[0]}`}) y el depósito controla que llegue la misma cantidad.
                    {ids.length > 1 && " Contá todos los bultos de esos envíos juntos."}
                </p>
            </div>
            <div className="sol_bultos_pregunta_acc">
                <CampoBultos id="sbs_bultos_hoja" valor={valor} onChange={onCambiar} min={1} autoFocus onEnter={onConfirmar} />
                <button type="button" className="sbs_btn" disabled={preparando} onClick={onConfirmar}>{preparando ? "Preparando…" : "Imprimir hoja"}</button>
                <button type="button" className="sbs_btn sbs_btn--sec" disabled={preparando} onClick={onCancelar}>Cancelar</button>
            </div>
        </div>
    );
}
