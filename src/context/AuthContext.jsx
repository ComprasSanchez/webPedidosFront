// front/src/context/AuthContext.jsx
import { createContext, useContext, useState, useEffect, useMemo, useRef, useCallback } from "react";
import toast from "react-hot-toast";
import { API_URL } from "../config/api";

const AuthContext = createContext();

// Siempre usar el fetch nativo del browser, sin riesgo de recursión
const nativeFetch =
    typeof window !== "undefined" && window.fetch
        ? window.fetch.bind(window)
        : globalThis.fetch.bind(globalThis);

const SESSION_KEY = "session";
const KEEPALIVE_MS = 15 * 60 * 1000;     // con sesión abierta, se consulta /me cada 15 min (renueva el token y detecta si venció)
const REVALIDAR_MIN_MS = 30 * 1000;      // al volver a la pestaña, se revalida si pasaron más de 30 s desde la última vez
const MENSAJE_EXPIRADA = "Tu sesión expiró. Volvé a iniciar sesión.";

// Respuestas 401 que significan "la sesión ya no sirve" (y no, por ejemplo, un 401 de una droguería).
// "error" por si el back todavía no devuelve "code".
const CODIGOS_SESION = ["NO_TOKEN", "TOKEN_EXPIRED", "TOKEN_INVALID"];
const ERRORES_SESION = ["No token", "Token inválido", "Token expirado"];
const esErrorDeSesion = (j) => CODIGOS_SESION.includes(j?.code) || ERRORES_SESION.includes(j?.error);

// ── Diagnóstico de cierres de sesión ─────────────────────────────────────────
// Deja rastro de POR QUÉ se cierra una sesión: consola (filtrar por "[auth]") y, para leerlo después aunque se haya
// limpiado la consola o recargado la pantalla, los últimos 30 eventos en sessionStorage ("auth_debug").
// Nunca guarda el token: solo cuándo vence.
const DEBUG_KEY = "auth_debug";
function authLog(evento, datos = {}) {
    console.warn("[auth]", evento, datos);
    try {
        const previos = JSON.parse(sessionStorage.getItem(DEBUG_KEY) || "[]");
        previos.push({ t: new Date().toISOString(), evento, ...datos });
        sessionStorage.setItem(DEBUG_KEY, JSON.stringify(previos.slice(-30)));
    } catch { /* sin storage */ }
}
// Vencimiento de un token en forma legible, sin exponerlo
const infoToken = (t) => {
    const exp = t ? expDeToken(t) : null;
    return exp ? { vence: new Date(exp).toISOString(), restanteMin: Math.round((exp - Date.now()) / 60000) } : { vence: null };
};

// Vencimiento del JWT en ms (epoch), o null si no se puede leer
function expDeToken(token) {
    try {
        const b64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
        const json = decodeURIComponent(
            atob(b64).split("").map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2)).join("")
        );
        const exp = JSON.parse(json).exp;
        return typeof exp === "number" ? exp * 1000 : null;
    } catch {
        return null;
    }
}

// Sesión guardada y todavía útil (con token y sin vencer); si no, null
function leerSesion() {
    try {
        const s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
        if (!s?.user || !s?.token) return null;   // sin token (sesión legacy) toda llamada autenticada daría 401
        const exp = expDeToken(s.token);
        if (exp && exp <= Date.now()) return null;
        return s;
    } catch {
        return null;
    }
}

const cabecerasDe = (s) => {
    const h = {};
    if (s?.token) h.Authorization = `Bearer ${s.token}`;
    if (s?.user?.id) h["x-user-id"] = s.user.id;
    if (s?.user?.sucursal_codigo) h["x-sucursal"] = s.user.sucursal_codigo;
    return h;
};

// Si lo guardado no sirve (vencido, sin token, formato viejo) se limpia, y se recuerda para avisarlo una vez
let avisarExpiradaAlInicio = false;
function sesionInicial() {
    const s = leerSesion();
    if (!s) {
        try {
            const crudo = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
            if (crudo) authLog("sesionInicial: se descarta la sesión guardada", { tieneToken: !!crudo.token, tieneUser: !!crudo.user, token: infoToken(crudo.token), ahora: new Date().toISOString() });
        } catch { /* noop */ }
        try {
            if (localStorage.getItem(SESSION_KEY)) avisarExpiradaAlInicio = true;
            localStorage.removeItem(SESSION_KEY);
            localStorage.removeItem("usuario");   // formato viejo: no traía token
        } catch { /* sin storage */ }
    }
    return s;
}

export const AuthProvider = ({ children }) => {
    const [session, setSession] = useState(sesionInicial);
    const sessionRef = useRef(session);   // la sesión "de verdad", disponible para callbacks y timers sin cerrar sobre un render viejo

    const guardar = useCallback((s) => {
        sessionRef.current = s;
        setSession(s);
        try {
            if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
            else localStorage.removeItem(SESSION_KEY);
        } catch { /* sin storage */ }
    }, []);

    const login = async (usuario, contrasena) => {
        try {
            const res = await nativeFetch(`${API_URL}/api/usuarios/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ usuario, contrasena }),
            });
            if (!res.ok) return false;

            const { token, user } = await res.json();
            guardar({ token, user });
            authLog("login ok", { usuarioId: user?.id ?? null, token: infoToken(token), ahora: new Date().toISOString() });
            try { localStorage.removeItem("usuario"); } catch { /* noop */ }
            toast.dismiss("sesion-expirada");
            return true;
        } catch (err) {
            console.error("Error en login:", err);
            return false;
        }
    };

    const logout = useCallback(() => {
        authLog("logout", { origen: (new Error().stack || "").split("\n").slice(2, 5).map((l) => l.trim()).join(" <- ") });
        guardar(null);
        try { localStorage.removeItem("usuario"); } catch { /* noop */ }
    }, [guardar]);

    // tokenUsado: el token con el que se hizo el pedido que falló. Si mientras tanto la sesión cambió
    // (se volvieron a loguear), una respuesta vieja no debe cerrar la sesión nueva.
    const sesionExpirada = useCallback((tokenUsado, motivo = "desconocido") => {
        const actual = sessionRef.current;
        authLog("sesionExpirada", {
            motivo,
            tokenUsado: infoToken(tokenUsado),
            tokenActual: infoToken(actual?.token),
            mismoToken: !!actual && actual.token === tokenUsado,
            hayTokenActual: !!actual?.token,
            ahora: new Date().toISOString(),
        });
        if (!actual) return;
        if (tokenUsado && actual.token !== tokenUsado) return;
        logout();   // sin usuario, PrivateRoute manda a /login
        toast.error(MENSAJE_EXPIRADA, { id: "sesion-expirada", duration: 8000 });
    }, [logout]);

    // authFetch es estable (muchos efectos lo tienen como dependencia: si cambiara, se recargarían pantallas al renovar el token)
    const authFetch = useCallback(async (url, options = {}) => {
        const usada = sessionRef.current;
        const headers = { ...(options.headers || {}), ...cabecerasDe(usada) };
        const res = await nativeFetch(url, { ...options, headers });

        if (usada?.token) {
            // Sesión deslizante: el back manda un token nuevo cuando al actual le queda poco
            const renovado = res.headers.get("x-renewed-token");
            if (renovado && sessionRef.current?.token === usada.token) {
                // Solo se acepta si extiende la sesión: un navegador puede devolver (en un 304) el header de una respuesta
                // vieja cacheada con un token ya vencido, y eso pisaba el login recién hecho.
                const expNuevo = expDeToken(renovado);
                const expActual = expDeToken(usada.token);
                if (expNuevo && (!expActual || expNuevo > expActual)) {
                    guardar({ ...sessionRef.current, token: renovado });
                } else {
                    authLog("token renovado descartado (no extiende la sesión)", { ruta: String(url).replace(API_URL, ""), status: res.status, nuevo: infoToken(renovado), actual: infoToken(usada.token) });
                }
            }
            // Token vencido o inválido: se cierra la sesión (en vez de dejar la pantalla "logueada" pero sin permisos)
            if (res.status === 401) {
                const ruta = String(url).replace(API_URL, "");
                const metodo = options.method || "GET";
                res.clone().json()
                    .then((j) => {
                        const deSesion = esErrorDeSesion(j);
                        authLog("401", { metodo, ruta, code: j?.code ?? null, error: j?.error ?? null, deSesion, token: infoToken(usada.token) });
                        if (deSesion) sesionExpirada(usada.token, `401 ${metodo} ${ruta} (${j?.code ?? j?.error})`);
                    })
                    .catch(() => { /* 401 sin JSON: no es de sesión */ });
            }
        }
        return res;
    }, [guardar, sesionExpirada]);

    const hayToken = !!session?.token;
    const tokenActual = session?.token || null;

    // Se corta justo cuando vence el token (si nada lo renovó antes)
    useEffect(() => {
        const exp = tokenActual ? expDeToken(tokenActual) : null;
        if (!exp) return undefined;
        authLog("timer de vencimiento armado", { token: infoToken(tokenActual), disparaEnMs: Math.max(exp - Date.now(), 0) + 500, ahora: new Date().toISOString() });
        const t = setTimeout(() => sesionExpirada(tokenActual, "timer de vencimiento del token (según el reloj del navegador)"), Math.max(exp - Date.now(), 0) + 500);
        return () => clearTimeout(t);
    }, [tokenActual, sesionExpirada]);

    // Keepalive y revalidación: /me pasa por authFetch, así renueva el token y, si venció, cierra la sesión.
    // Cubre a quien usa solo pantallas que no piden token (buscador), y a la pestaña que vuelve después de dormir la PC.
    useEffect(() => {
        if (!hayToken) return undefined;
        let ultimo = Date.now();
        const revalidar = () => {
            ultimo = Date.now();
            const s = sessionRef.current;
            if (!s?.token) return;
            const exp = expDeToken(s.token);
            if (exp && exp <= Date.now()) { sesionExpirada(s.token, "revalidar: token vencido según el reloj del navegador"); return; }
            authFetch(`${API_URL}/api/usuarios/me`).catch(() => { /* sin conexión: se reintenta en el próximo ciclo */ });
        };
        const alVolver = () => {
            if (document.visibilityState === "visible" && Date.now() - ultimo > REVALIDAR_MIN_MS) revalidar();
        };
        const intervalo = setInterval(revalidar, KEEPALIVE_MS);
        document.addEventListener("visibilitychange", alVolver);
        window.addEventListener("focus", alVolver);
        return () => {
            clearInterval(intervalo);
            document.removeEventListener("visibilitychange", alVolver);
            window.removeEventListener("focus", alVolver);
        };
    }, [hayToken, authFetch, sesionExpirada]);

    // Varias pestañas: un login, un logout o un token renovado en una se reflejan en las demás
    useEffect(() => {
        const onStorage = (e) => {
            if (e.key !== null && e.key !== SESSION_KEY) return;
            const s = leerSesion();
            authLog("storage (otra pestaña cambió la sesión)", { key: e.key, hayClaveGuardada: !!localStorage.getItem(SESSION_KEY), hayTokenValido: !!s, token: infoToken(s?.token) });
            sessionRef.current = s;
            setSession(s);
        };
        window.addEventListener("storage", onStorage);
        return () => window.removeEventListener("storage", onStorage);
    }, []);

    // La sesión guardada ya había vencido al abrir la web: se avisa una vez
    useEffect(() => {
        if (avisarExpiradaAlInicio) {
            avisarExpiradaAlInicio = false;
            toast.error(MENSAJE_EXPIRADA, { id: "sesion-expirada", duration: 8000 });
        }
    }, []);

    const usuario = session?.user || null;
    const token = session?.token || null;

    const authHeaders = useMemo(() => cabecerasDe(session), [session]);

    return (
        <AuthContext.Provider
            value={{
                usuario,
                login,
                logout,
                token,
                session,
                authHeaders,
                authFetch,
                initializing: false   // la sesión se lee de forma síncrona al montar
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
