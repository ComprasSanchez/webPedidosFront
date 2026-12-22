// features/sobrestock/components/recepcion/RecepcionDeposito.jsx
// Depósito: bandeja de envíos en camino (los armó la sucursal). Al tocar "Recibir" se abre el control con pistoleo.
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../../../context/AuthContext";
import { fetchEnvios } from "../../../../services/sobrestock";
import { fecha, num } from "../../utils/formato";
import RecibirEnvio from "./RecibirEnvio";
import "../../../../styles/solicitudesSobrestock.scss";

export default function RecepcionDeposito({ onIrAEnvios }) {
    const { authFetch } = useAuth();
    const [lista, setLista] = useState(null);
    const [error, setError] = useState(null);
    const [recibiendo, setRecibiendo] = useState(null);

    const cargar = useCallback(async () => {
        try {
            setLista(await fetchEnvios(authFetch, { estado: "enviado" })); setError(null);
        } catch (e) { setError(e.message); }
    }, [authFetch]);

    useEffect(() => { cargar(); }, [cargar]);

    if (recibiendo) {
        return <RecibirEnvio id={recibiendo} onVolver={() => { setRecibiendo(null); cargar(); }} onTerminada={() => { setRecibiendo(null); cargar(); onIrAEnvios?.(); }} />;
    }

    return (
        <div className="sol">
            {error && <div className="sbs_msg sbs_msg--err">{error}</div>}
            {lista === null && !error && <div className="sbs_msg">Cargando…</div>}
            {lista && !lista.length && (
                <div className="sol_vacio">
                    <b>No hay envíos en camino.</b>
                    <span>Cuando una sucursal confirme un envío, te aparece acá para recibirlo escaneando los productos.</span>
                </div>
            )}
            <div className="sol_lista">
                {(lista || []).map((e) => (
                    <div key={e.id} className="sol_card">
                        <div>
                            <h3>Envío #{e.id} · {e.sucursal_codigo}</h3>
                            <span className="sol_meta">Enviado el {fecha(e.enviado_at || e.created_at)}</span>
                            <div className="sol_cifras"><b>{e.total_renglones}</b> productos · <b>{num(e.total_unidades)}</b> unidades{e.bultos_id != null && e.bultos_enviados != null && <> · hoja Nº {e.bultos_id}: <b>{e.bultos_enviados}</b> bulto{e.bultos_enviados > 1 ? "s" : ""}</>}</div>
                            {e.observaciones && <div className="sol_nota">💬 {e.observaciones}</div>}
                        </div>
                        <button type="button" className="sbs_btn" onClick={() => setRecibiendo(e.id)}>Recibir</button>
                    </div>
                ))}
            </div>
        </div>
    );
}
