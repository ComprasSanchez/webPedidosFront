// features/sobrestock/useSobrestockHabilitado.js
// ¿El usuario puede usar Sobrestock? Las sucursales dependen de SOBRESTOCK_SUCURSALES en el back (GET /api/sobrestock/habilitado);
// depósito, compras y admin siempre. Devuelve true / false, o null mientras consulta (o si no hay usuario).
// La respuesta se guarda por usuario mientras la pestaña esté abierta: el menú, la ruta y el pop up consultan una sola vez.
// Si la consulta falla se toma como NO habilitado (no se muestra nada) y se vuelve a consultar en el próximo montaje.
import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { API_URL } from "../../config/api";

const cache = new Map();   // clave de usuario -> Promise<boolean>

export default function useSobrestockHabilitado() {
    const { usuario, authFetch } = useAuth();
    const authFetchRef = useRef(authFetch);   // authFetch cambia de identidad en cada render del provider
    authFetchRef.current = authFetch;

    const esSucursal = usuario?.rol === "sucursal";
    const clave = esSucursal ? `${usuario.id ?? usuario.usuario}_${usuario.sucursal_codigo ?? ""}` : null;
    const [estado, setEstado] = useState({ clave: null, habilitado: null });

    useEffect(() => {
        if (!clave) return undefined;
        let vivo = true;
        if (!cache.has(clave)) {
            const consulta = (async () => {
                const r = await authFetchRef.current(`${API_URL}/api/sobrestock/habilitado`);
                if (!r.ok) throw new Error(`HTTP ${r.status}`);
                const { habilitado } = await r.json();
                return habilitado === true;
            })();
            consulta.catch(() => cache.delete(clave));
            cache.set(clave, consulta);
        }
        cache.get(clave)
            .then((h) => { if (vivo) setEstado({ clave, habilitado: h }); })
            .catch(() => { if (vivo) setEstado({ clave, habilitado: false }); });
        return () => { vivo = false; };
    }, [clave]);

    if (!usuario) return null;
    if (!esSucursal) return true;
    return estado.clave === clave ? estado.habilitado : null;   // si cambió el usuario, null hasta tener su respuesta
}
