// features/sobrestock/components/solicitudes/KpisSolicitud.jsx
// Resumen del armado: unidades pistoleadas, líneas completas, lotes cargados y lo que no se manda por vencimiento.
import { num } from "../../utils/formato";

export default function KpisSolicitud({ totPist, totSolic, completas, totalLineas, lineasConLote, lotesOk, totRet, vtoMeses }) {
    return (
        <div className="sol_kpis">
            <div><span>Pistoleadas</span><b>{num(totPist)}</b><small> de {num(totSolic)} u.</small></div>
            <div><span>Líneas completas</span><b>{completas}</b><small> de {totalLineas}</small></div>
            {lineasConLote > 0 && <div><span>Lote y vencimiento</span><b>{lotesOk}</b><small> de {lineasConLote} líneas</small></div>}
            {totRet > 0 && <div className="sol_kpi_ret"><span>No se mandan (vto. &lt; {vtoMeses} meses)</span><b>{num(totRet)}</b><small> u.</small></div>}
            <div className="sol_barra"><i style={{ width: `${totSolic ? Math.min(100, (100 * totPist) / totSolic) : 0}%` }} /></div>
        </div>
    );
}
