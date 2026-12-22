// features/sobrestock/components/envios/PreguntaBultos.jsx
// Antes de imprimir la hoja de envíos que siguen en camino se pregunta cuántos bultos lleva en total.

export default function PreguntaBultos({ pregunta, preparando, onCambiar, onConfirmar, onCancelar }) {
    const { ids, valor } = pregunta;
    return (
        <div className="sbs_aviso_imp sol_bultos_pregunta">
            <span>
                Hoja con {ids.length > 1 ? `${ids.length} envíos` : `el envío #${ids[0]}`}: ¿cuántos <b>bultos</b> lleva en total?
                {ids.length > 1 && <small> (un bulto puede traer varios envíos)</small>}
            </span>
            <label className="sol_bultos" htmlFor="sbs_bultos_hoja">
                <input id="sbs_bultos_hoja" type="number" min="1" max="999" inputMode="numeric" autoFocus value={valor}
                    onChange={(ev) => onCambiar(ev.target.value.replace(/\D/g, "").slice(0, 3))}
                    onKeyDown={(ev) => { if (ev.key === "Enter") { ev.preventDefault(); onConfirmar(); } }} placeholder="Nº" />
            </label>
            <button type="button" className="sbs_btn" disabled={preparando} onClick={onConfirmar}>{preparando ? "Preparando…" : "Imprimir hoja"}</button>
            <button type="button" className="sbs_btn sbs_btn--sec" disabled={preparando} onClick={onCancelar}>Cancelar</button>
        </div>
    );
}
