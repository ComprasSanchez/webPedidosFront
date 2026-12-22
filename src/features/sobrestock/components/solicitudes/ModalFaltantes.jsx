// features/sobrestock/components/solicitudes/ModalFaltantes.jsx
// Aviso al confirmar: hay productos sin completar ni justificar. Ofrece dejarlos pendientes y mandar lo que ya está armado.
import Modal from "../../../../components/ui/Modal";

export default function ModalFaltantes({ cantidad, onDejarPendiente, onVolver }) {
    return (
        <Modal onClose={onVolver}>
            <div className="sol_modal">
                <h3>Te faltan {cantidad} producto{cantidad > 1 ? "s" : ""} por completar o justificar</h3>
                <p>¿No te dio el tiempo? Mandá lo que ya armaste y dejá el resto para después: lo que falta te queda en una solicitud nueva.</p>
                <div className="sol_modal_acc">
                    <button type="button" className="sbs_btn" onClick={onDejarPendiente}>Dejar pendiente lo que falta y continuar</button>
                    <button type="button" className="sbs_btn sbs_btn--sec" onClick={onVolver}>Volver a armar</button>
                </div>
            </div>
        </Modal>
    );
}
