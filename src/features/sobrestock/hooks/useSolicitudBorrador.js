// features/sobrestock/hooks/useSolicitudBorrador.js
// Carga una solicitud y mantiene el armado en curso (unidades pistoleadas, motivos y lotes cargados). Cada cambio se guarda en
// sessionStorage, así si se cierra la pantalla a medias se recupera al volver a entrar.
import { useEffect, useState } from "react";
import { useAuth } from "../../../context/AuthContext";
import { fetchSolicitud } from "../../../services/sobrestock";
import { borrarBorrador, guardarBorrador, leerBorrador } from "../utils/borrador";

export default function useSolicitudBorrador(id) {
    const { authFetch } = useAuth();
    const clave = `sbs_armado_${id}`;
    const [sol, setSol] = useState(null);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState(null);
    const [pist, setPist] = useState({});           // itemId -> unidades pistoleadas
    const [motivo, setMotivo] = useState({});       // itemId -> { tipo, texto }
    const [lotesEdit, setLotesEdit] = useState({}); // itemId -> filas de lote que la sucursal cargó (si no cargó, una fila vacía)

    useEffect(() => {
        let vivo = true;
        (async () => {
            try {
                const j = await fetchSolicitud(authFetch, id);
                if (!vivo) return;
                setSol(j);
                const g = leerBorrador(clave);
                if (g?.pist) setPist(g.pist);
                if (g?.motivo) setMotivo(g.motivo);
                if (g?.lotes) setLotesEdit(g.lotes);
            } catch (e) { if (vivo) setError(e.message); }
            finally { if (vivo) setCargando(false); }
        })();
        return () => { vivo = false; };
    }, [id, authFetch, clave]);

    useEffect(() => {
        if (!sol) return;
        guardarBorrador(clave, { pist, motivo, lotes: lotesEdit });
    }, [pist, motivo, lotesEdit, sol, clave]);

    const limpiarBorrador = () => borrarBorrador(clave);

    return { sol, cargando, error, pist, setPist, motivo, setMotivo, lotesEdit, setLotesEdit, limpiarBorrador };
}
