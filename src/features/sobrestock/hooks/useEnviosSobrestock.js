// features/sobrestock/hooks/useEnviosSobrestock.js
// Pestaña "Envíos al depósito": lista de envíos, hoja impresa (con los bultos), descarga del archivo de alta y cancelación.
// Vive en la página (no en la pestaña) para que la selección se conserve al cambiar de pestaña.
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "../../../context/AuthContext";
import {
    cancelarEnvio, descargarArchivoEnvio, fetchEnvios, fetchHojaEnvios, registrarHoja,
} from "../../../services/sobrestock";
import { descargarBlob } from "../utils/descargar";

// activo: la pestaña de envíos está abierta (recién ahí se cargan)
export default function useEnviosSobrestock({ esSucursal, sucursal, rol, activo }) {
    const { authFetch } = useAuth();
    const [envios, setEnvios] = useState([]);
    const [abierto, setAbierto] = useState(null);   // envío con el detalle desplegado
    // Hoja impresa: envíos elegidos para imprimir juntos (misma sucursal), datos de la hoja mientras se imprime y el envío
    // recién armado (para ofrecer imprimirlo apenas se confirma)
    const [selImp, setSelImp] = useState([]);
    const [hoja, setHoja] = useState(null);
    const [preparando, setPreparando] = useState(false);
    const [pedirBultos, setPedirBultos] = useState(null);   // { ids, valor }: pregunta de cuántos bultos lleva la hoja antes de imprimirla
    const [recien, setRecien] = useState(null);

    const cargarEnvios = useCallback(async () => {
        try {
            const params = { detalle: "1" };
            if (!esSucursal && sucursal) params.sucursal = sucursal;
            const lista = await fetchEnvios(authFetch, params);
            // El depósito solo ve lo que ya fue armado y enviado por la sucursal
            setEnvios(rol === "deposito" ? lista.filter((e) => e.estado !== "solicitado") : lista);
        } catch { /* se conserva la lista anterior */ }
    }, [esSucursal, sucursal, authFetch, rol]);

    useEffect(() => { if (activo) cargarEnvios(); }, [activo, cargarEnvios]);

    // La sucursal terminó de armar un envío: se ofrece imprimir su hoja
    const registrarRecien = (id) => { setRecien(id); setSelImp([id]); };

    const descargar = async (id, tipo) => {
        try {
            const { blob, nombre } = await descargarArchivoEnvio(authFetch, id, tipo);
            descargarBlob(blob, nombre);
        } catch (e) { toast.error(e.message); }
    };

    // Elegir envíos para una misma hoja: solo de UNA sucursal (el servidor también lo controla)
    const alternarImp = (e) => {
        if (selImp.includes(e.id)) { setSelImp(selImp.filter((x) => x !== e.id)); return; }
        const otro = envios.find((x) => selImp.includes(x.id) && x.sucursal_codigo !== e.sucursal_codigo);
        if (otro) { toast.error("Solo se pueden imprimir juntos envíos de la misma sucursal"); return; }
        setSelImp([...selImp, e.id]);
    };

    const abrirHoja = async (ids, bultos) => {
        setPreparando(true);
        try {
            const j = bultos == null
                ? await fetchHojaEnvios(authFetch, ids)
                : await registrarHoja(authFetch, ids, bultos);
            setPedirBultos(null);
            setHoja(j);   // HojaDevolucion abre el diálogo de impresión
            cargarEnvios();
        } catch (e) {
            toast.error(e.message);
        } finally {
            setPreparando(false);
        }
    };

    // Imprime la hoja. Si todos los envíos elegidos siguen en camino se pide la cantidad de BULTOS (un bulto puede llevar varios envíos)
    // y se registra la hoja; si alguno ya fue recibido, se reimprime tal como salió.
    const imprimir = (ids) => {
        if (!ids.length) return;
        const elegidosImp = envios.filter((e) => ids.includes(e.id));
        if (elegidosImp.length && elegidosImp.every((e) => e.estado === "enviado")) {
            const hojas = [...new Set(elegidosImp.map((e) => e.bultos_id))];
            const previo = hojas.length === 1 && hojas[0] != null ? elegidosImp[0].bultos_enviados : null;
            setPedirBultos({ ids, valor: previo != null ? String(previo) : "" });
            return;
        }
        abrirHoja(ids);
    };

    const confirmarBultos = () => {
        const n = Number(pedirBultos?.valor);
        if (!Number.isInteger(n) || n < 1 || n > 999) { toast.error("Indicá cuántos bultos lleva la hoja (al menos 1)"); return; }
        abrirHoja(pedirBultos.ids, n);
    };

    const cancelar = async (id) => {
        if (!window.confirm(`¿Cancelar el envío #${id}?`)) return;
        try {
            await cancelarEnvio(authFetch, id);
            cargarEnvios();
        } catch (e) { toast.error(e.message); }
    };

    return {
        envios, abierto, setAbierto, selImp, setSelImp, hoja, setHoja, preparando, pedirBultos, setPedirBultos, recien, setRecien,
        registrarRecien, descargar, alternarImp, imprimir, confirmarBultos, cancelar,
    };
}
