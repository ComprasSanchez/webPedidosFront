// features/sobrestock/components/solicitudes/SolicitudesSucursal.jsx
// Sucursal: bandeja de solicitudes de devolución al depósito (las pide Compras). Al tocar "Armar" se abre el armado con pistoleo.
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../../../context/AuthContext";
import { fetchSolicitudesPendientes } from "../../../../services/sobrestock";
import { fecha, num } from "../../utils/formato";
import ArmarSolicitud from "./ArmarSolicitud";
import "../../../../styles/solicitudesSobrestock.scss";

export default function SolicitudesSucursal({ onIrAEnvios }) {
    const { authFetch } = useAuth();
    const [lista, setLista] = useState(null);
    const [error, setError] = useState(null);
    const [armando, setArmando] = useState(null);

    const cargar = useCallback(async () => {
        try {
            setLista(await fetchSolicitudesPendientes(authFetch)); setError(null);
        } catch (e) { setError(e.message); }
    }, [authFetch]);

    useEffect(() => { cargar(); }, [cargar]);

    if (armando) {
        // Al terminar pasa el resultado ({ id, estado }) para ofrecer imprimir la hoja del envío
        return <ArmarSolicitud id={armando} onVolver={() => { setArmando(null); cargar(); }} onTerminada={(r) => { setArmando(null); cargar(); onIrAEnvios?.(r); }} />;
    }

    return (
        <div className="sol">
            {error && <div className="sbs_msg sbs_msg--err">{error}</div>}
            {lista === null && !error && <div className="sbs_msg">Cargando…</div>}
            {lista && !lista.length && (
                <div className="sol_vacio">
                    <b>No tenés solicitudes pendientes.</b>
                    <span>Cuando Compras te pida devolver mercadería al depósito, te va a aparecer acá y en el menú.</span>
                </div>
            )}
            <div className="sol_lista">
                {(lista || []).map((s) => (
                    <div key={s.id} className="sol_card">
                        <div>
                            <h3>Solicitud #{s.id}</h3>
                            <span className="sol_meta">Pedida por {s.solicitado_por || "Compras"} · {fecha(s.solicitado_at)}</span>
                            <div className="sol_cifras"><b>{s.total_renglones}</b> productos · <b>{num(s.total_unidades)}</b> unidades</div>
                            {s.observaciones && <div className="sol_nota">💬 {s.observaciones}</div>}
                        </div>
                        <button type="button" className="sbs_btn" onClick={() => setArmando(s.id)}>Armar</button>
                    </div>
                ))}
            </div>
        </div>
    );
}
