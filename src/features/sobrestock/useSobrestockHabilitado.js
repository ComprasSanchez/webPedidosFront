// features/sobrestock/useSobrestockHabilitado.js
// ¿El usuario puede usar Sobrestock? Las sucursales dependen de SOBRESTOCK_SUCURSALES en el back (GET /api/sobrestock/habilitado);
// depósito, compras y admin siempre. Devuelve true / false, o null mientras no hay respuesta (o si no hay usuario).
//
// - Solo una respuesta explícita del back ({ habilitado: false }) oculta Sobrestock. Un error de red, un 5xx (por ejemplo
//   durante un deploy) o un 401 NO se toman como "no habilitado": se reintenta con espera creciente y, si ya había una
//   respuesta, se conserva. (El 401 lo resuelve authFetch cerrando la sesión.)
// - La respuesta se comparte entre el menú, la ruta y el pop up (una sola consulta) y se vuelve a consultar cada
//   TTL_MS, para que un cambio de SOBRESTOCK_SUCURSALES se refleje sin recargar la pestaña.
import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { API_URL } from "../../config/api";

const TTL_MS = 10 * 60 * 1000;
const REINTENTO_INICIAL_MS = 5000;
const REINTENTO_MAX_MS = 60000;

const cache = new Map();   // clave de usuario -> { promesa: Promise<boolean>, ts }

function consultar(clave, authFetch) {
    const hit = cache.get(clave);
    if (hit && Date.now() - hit.ts < TTL_MS - 5000) return hit.promesa;

    const promesa = (async () => {
        const r = await authFetch(`${API_URL}/api/sobrestock/habilitado`);
        if (r.ok) {
            const { habilitado } = await r.json();
            return habilitado === true;
        }
        if (r.status === 403) {
            const j = await r.json().catch(() => ({}));
            if (j.habilitado === false) return false;   // "no habilitado" explícito
        }
        throw new Error(`HTTP ${r.status}`);   // 401, 5xx, etc.: sin respuesta definitiva
    })();
    const entrada = { promesa, ts: Date.now() };
    cache.set(clave, entrada);
    promesa.catch(() => { if (cache.get(clave) === entrada) cache.delete(clave); });
    return promesa;
}

export default function useSobrestockHabilitado() {
    const { usuario, authFetch } = useAuth();
    const authFetchRef = useRef(authFetch);
    authFetchRef.current = authFetch;

    const esSucursal = usuario?.rol === "sucursal";
    const clave = esSucursal ? `${usuario.id ?? usuario.usuario}_${usuario.sucursal_codigo ?? ""}` : null;
    const [estado, setEstado] = useState({ clave: null, habilitado: null });

    useEffect(() => {
        if (!clave) return undefined;
        let vivo = true;
        let timer = null;
        let intentos = 0;

        const ciclo = async () => {
            try {
                const h = await consultar(clave, (...a) => authFetchRef.current(...a));
                if (!vivo) return;
                intentos = 0;
                setEstado({ clave, habilitado: h });
                timer = setTimeout(ciclo, TTL_MS);
            } catch {
                if (!vivo) return;
                intentos += 1;   // se mantiene lo último que se sabía; mientras tanto, null (o el valor anterior)
                timer = setTimeout(ciclo, Math.min(REINTENTO_INICIAL_MS * 2 ** (intentos - 1), REINTENTO_MAX_MS));
            }
        };
        ciclo();

        return () => {
            vivo = false;
            clearTimeout(timer);
            setEstado({ clave: null, habilitado: null });   // al cerrar sesión o cambiar de usuario no queda nada viejo
        };
    }, [clave]);

    if (!usuario) return null;
    if (!esSucursal) return true;
    return estado.clave === clave ? estado.habilitado : null;   // si cambió el usuario, null hasta tener su respuesta
}
