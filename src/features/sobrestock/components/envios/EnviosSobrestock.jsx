// features/sobrestock/components/envios/EnviosSobrestock.jsx
// Pestaña "Envíos al depósito": aviso del envío recién armado, impresión de la hoja (con la pregunta de bultos) y la lista de envíos.
// El estado viene de useEnviosSobrestock (lo crea la página para que no se pierda al cambiar de pestaña).
import TablaEnvios from "./TablaEnvios";
import PreguntaBultos from "./PreguntaBultos";

export default function EnviosSobrestock({ env, puedeRecibir, onIrARecepcion }) {
    const { recien, selImp, preparando, pedirBultos } = env;
    return (
        <>
            {recien && (
                <div className="sbs_aviso_imp">
                    <span>✔ Envío <b>#{recien}</b> registrado. Imprimí la hoja y mandala con la mercadería al depósito.</span>
                    <button type="button" className="sbs_btn" disabled={preparando} onClick={() => env.imprimir([recien])}>Imprimir hoja</button>
                    <button type="button" className="sbs_btn sbs_btn--sec" onClick={() => env.setRecien(null)}>Cerrar</button>
                </div>
            )}

            <div className="sbs_barra_imp">
                <span className="sbs_meta">Marcá los envíos que van juntos al depósito y sacá una sola hoja.</span>
                {selImp.length > 0 && <button type="button" className="sbs_btn sbs_btn--sec" onClick={() => env.setSelImp([])}>Limpiar</button>}
                <button type="button" className="sbs_btn" disabled={!selImp.length || preparando} onClick={() => env.imprimir(selImp)}>
                    {preparando ? "Preparando…" : `Imprimir hoja${selImp.length ? ` (${selImp.length})` : ""}`}
                </button>
            </div>

            {pedirBultos && (
                <PreguntaBultos
                    pregunta={pedirBultos} preparando={preparando}
                    onCambiar={(valor) => env.setPedirBultos({ ...pedirBultos, valor })}
                    onConfirmar={env.confirmarBultos} onCancelar={() => env.setPedirBultos(null)}
                />
            )}

            <TablaEnvios
                envios={env.envios} abierto={env.abierto} onAbrir={env.setAbierto} selImp={selImp} onAlternarImp={env.alternarImp}
                puedeRecibir={puedeRecibir} onDescargarAlta={(id) => env.descargar(id, "alta")} onIrARecepcion={onIrARecepcion} onCancelar={env.cancelar}
            />
        </>
    );
}
