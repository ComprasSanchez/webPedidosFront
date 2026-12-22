// features/sobrestock/components/informe/InformeSobrestock.jsx
// Pestaña "Sobrestock a enviar" (compras / admin): filtros, resultado del cálculo y envío al depósito.
// El estado viene de useInformeSobrestock (lo crea la página para que no se pierda al cambiar de pestaña).
import { fecha, num, pesos } from "../../utils/formato";
import FiltrosInforme from "./FiltrosInforme";
import TablaInforme from "./TablaInforme";

export default function InformeSobrestock({ inf, sucursal, puedeEnviar }) {
    const { data, kpi } = inf;
    return (
        <>
            <FiltrosInforme inf={inf} sucursal={sucursal} />

            {inf.cargando && (
                <div className="revisar_loader">
                    <div className="spinner"></div>
                    <p>Calculando sobrestock…</p>
                </div>
            )}
            {inf.error && <div className="sbs_msg sbs_msg--err">{inf.error}</div>}

            {data && !inf.cargando && (
                <>
                    <div className="sbs_kpis">
                        <div><span>Líneas</span><b>{num(kpi.lineas)}</b>{data.coinciden > data.items.length && <small> (hay {num(data.coinciden)} en total)</small>}</div>
                        <div><span>Unidades</span><b>{num(kpi.unidades)}</b></div>
                        <div><span>Valor a costo</span><b>{pesos(kpi.valor)}</b></div>
                        <div className="sbs_kpis_nota">{data.desdeCache ? "Dato guardado (hasta 30 min)" : "Calculado recién"} · {fecha(data.generado)}</div>
                    </div>

                    <TablaInforme
                        items={inf.items} sel={inf.sel} onSel={inf.setSel} cant={inf.cant} onCant={inf.setCant}
                        todosMarcados={inf.todosMarcados} onMarcarTodos={inf.marcarTodos}
                    />

                    {puedeEnviar && (
                        <div className="sbs_barra">
                            <span>{inf.elegidos.length} líneas · {num(inf.totUnid)} u. · {pesos(inf.totCosto)} a costo</span>
                            <button className="sbs_btn" disabled={!inf.elegidos.length || inf.enviando} onClick={inf.enviar}>
                                {inf.enviando ? "Enviando…" : "Enviar al depósito"}
                            </button>
                        </div>
                    )}
                </>
            )}
        </>
    );
}
