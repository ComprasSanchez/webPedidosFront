// hooks/usePreciosYStock.js
import { useEffect, useState, useRef, useMemo } from "react";
import { getPreciosMonroe, getPreciosSuizo, getPreciosCofarsur, getPreciosDelSud, getPreciosKellerhoff, getStockDisponible } from "../../../services/droguerias";

// Tope de espera por consulta: si una droguería (o el stock) da error, timeout o tarda de más,
// se sigue con lo que hay (lista vacía para esa fuente) en vez de trabar toda la pantalla.
const TOPE_CONSULTA_MS = 25000;
function conTope(nombre, promesa) {
    let timer;
    const tope = new Promise((resolve) => {
        timer = setTimeout(() => {
            console.warn(`[usePreciosYStock] ${nombre}: sin respuesta en ${TOPE_CONSULTA_MS / 1000}s, se sigue sin esos datos`);
            resolve([]);
        }, TOPE_CONSULTA_MS);
    });
    const consulta = Promise.resolve(promesa).catch((err) => {
        console.warn(`[usePreciosYStock] ${nombre} falló, se sigue sin esos datos:`, err?.message || err);
        return [];
    });
    return Promise.race([consulta, tope]).finally(() => clearTimeout(timer));
}

export function usePreciosYStock({ carrito, sucursal, authFetch, authHeaders, usuario, soloDeposito = false, esSoloDepo = () => false, soloDepoReady = true }) {
    const [preciosMonroe, setPM] = useState([]);
    const [preciosSuizo, setPS] = useState([]);
    const [preciosCofarsur, setPC] = useState([]);
    const [preciosDelSud, setPDS] = useState([]);
    const [preciosKellerhoff, setPK] = useState([]);
    const [stockDisponible, setSD] = useState([]);
    const [loading, setLoading] = useState(false);
    const eanListRef = useRef([]);

    // authHeaders cambia de identidad cada vez que el back renueva el token (sesión deslizante).
    // Va en un ref para que una renovación NO vuelva a disparar la consulta a las droguerías.
    const authHeadersRef = useRef(authHeaders);
    authHeadersRef.current = authHeaders;

    // Solo se descartan resultados si el componente se desmontó. Antes, cualquier cambio de dependencias
    // cancelaba la consulta en curso y, como eanListRef no se actualizaba, se volvía a consultar todo (loop).
    const montadoRef = useRef(true);
    useEffect(() => {
        montadoRef.current = true;
        return () => { montadoRef.current = false; };
    }, []);

    // Memorizar solo los datos esenciales del carrito (ignorando flags como noPedir y cantidad específica de unidades)
    const carritoEsencial = useMemo(() => {
        if (!carrito || !Array.isArray(carrito)) return [];
        return carrito.map(item => ({
            ean: item.ean,
            existe: item.unidades > 0, // Solo importa si existe, no cuántas unidades
            desde_zip: item.desde_zip, // Solo este flag es relevante para precios
            idQuantio: item.idQuantio
        })).filter(item => item.ean && item.existe);
    }, [carrito ? carrito.map(item => `${item.ean}-${item.unidades > 0 ? '1' : '0'}-${item.desde_zip ? '1' : '0'}-${item.idQuantio || 'null'}`).join('|') : 'empty']);

    useEffect(() => {
        // (la protección contra desmontaje/Strict Mode se hace con montadoRef)
        // Detectar solo productos NUEVOS (que no estaban en la consulta anterior)
        const eansActuales = carritoEsencial?.map(item => item.ean).sort() || [];
        const eansPrevios = eanListRef.current || [];
        const eansNuevos = eansActuales.filter(ean => !eansPrevios.includes(ean));
        const eansEliminados = eansPrevios.filter(ean => !eansActuales.includes(ean));

        // Detectar productos del ZIP que necesitan consulta forzada
        const productosZipNuevos = carritoEsencial.filter(item =>
            item.desde_zip === true && eansNuevos.includes(item.ean)
        );
        const hayProductosZipNuevos = productosZipNuevos.length > 0;

        // Productos ZIP nuevos detectados si los hay

        // Limpiar precios de productos eliminados (sin hacer consultas)
        if (eansEliminados.length > 0) {
            // Limpiar precios de productos eliminados

            setPM(prev => prev.filter(item => !eansEliminados.includes(item.ean)));
            setPS(prev => prev.filter(item => !eansEliminados.includes(item.ean)));
            setPC(prev => prev.filter(item => !eansEliminados.includes(item.ean)));
            setPDS(prev => prev.filter(item => !eansEliminados.includes(item.ean)));
            setPK(prev => prev.filter(item => !eansEliminados.includes(item.ean)));
            // No hay productos nuevos para consultar
            // Actualizar referencia aunque no consultemos
            eanListRef.current = eansActuales;
            return;
        }

        // Todavía no sabemos qué productos son solo-depósito (useSoloDepo no cargó).
        // Esperamos sin marcar estos EANs como "consultados" (no tocar eanListRef) para
        // que, apenas soloDepoReady pase a true, este mismo lote se reconsidere como nuevo
        // y se filtre correctamente antes de pegarle a las 5 droguerías externas.
        if (eansNuevos.length > 0 && !soloDepoReady) {
            return;
        }

        // Consultando precios para productos nuevos

        (async () => {
            setLoading(true);

            // Se marcan como consultados AL EMPEZAR (no al terminar): si el efecto se re-ejecuta mientras
            // la consulta está en curso, no se vuelven a pedir los mismos EANs a las droguerías.
            eanListRef.current = eansActuales;
            const headersActuales = authHeadersRef.current;

            // Crear lista de productos del carrito original solo para los NUEVOS (necesita unidades reales)
            const productosParaConsulta = carrito.filter(item =>
                item.ean && item.unidades > 0 && eansNuevos.includes(item.ean)
            );

            // Productos solo-depósito: su precio de droguería nunca se va a usar (la selección
            // los bloquea igual), así que se excluyen del batch a las 5 APIs externas para no
            // gastar llamadas/créditos. El stock de depósito sí se sigue consultando para todos.
            const productosParaDrogueria = productosParaConsulta.filter(item => !esSoloDepo(item));

            if (soloDeposito) {
                // 🔥 MODO SOLO DEPÓSITO: No consultar droguerías para ahorrar créditos
                // Modo Solo Depósito activado

                const stockNuevo = await conTope('Stock', getStockDisponible(productosParaConsulta, sucursal, { fetch: authFetch, headers: headersActuales }));

                // Si fue cancelado, no actualizar estado
                if (!montadoRef.current) return;

                // Combinar con stock existente (mantener datos previos)
                setSD(prev => {
                    const combined = [...prev];
                    stockNuevo.forEach(nuevoItem => {
                        const existingIndex = combined.findIndex(item => item.ean === nuevoItem.ean);
                        if (existingIndex >= 0) {
                            combined[existingIndex] = nuevoItem;
                        } else {
                            combined.push(nuevoItem);
                        }
                    });
                    return combined;
                });
            } else {
                // 🌐 MODO NORMAL: Consultar todas las droguerías solo para productos nuevos
                const headersConRol = {
                    ...headersActuales,
                    'x-user-rol': usuario?.rol || 'sucursal'
                };

                const [m, s, c, ds, k, d] = await Promise.all([
                    conTope('Monroe', getPreciosMonroe(productosParaDrogueria, sucursal, { fetch: authFetch, headers: headersActuales })),
                    conTope('Suizo', getPreciosSuizo(productosParaDrogueria, sucursal, { fetch: authFetch, headers: headersActuales })),
                    conTope('Cofarsur', getPreciosCofarsur(productosParaDrogueria, sucursal, { fetch: authFetch, headers: headersConRol })),
                    conTope('DelSud', getPreciosDelSud(productosParaDrogueria, sucursal, { fetch: authFetch, headers: headersActuales })),
                    conTope('Kellerhoff', getPreciosKellerhoff(productosParaDrogueria, sucursal, { fetch: authFetch, headers: headersActuales })),
                    conTope('Stock', getStockDisponible(productosParaConsulta, sucursal, { fetch: authFetch, headers: headersActuales })),
                ]);

                // Si fue cancelado, no actualizar estado
                if (!montadoRef.current) return;

                // Combinar nuevos precios con existentes (evitar duplicados)
                setPM(prev => {
                    const combined = [...prev];
                    m.forEach(nuevoItem => {
                        const existingIndex = combined.findIndex(item => item.ean === nuevoItem.ean);
                        if (existingIndex >= 0) {
                            combined[existingIndex] = nuevoItem;
                        } else {
                            combined.push(nuevoItem);
                        }
                    });
                    return combined;
                });
                setPS(prev => {
                    const combined = [...prev];
                    s.forEach(nuevoItem => {
                        const existingIndex = combined.findIndex(item => item.ean === nuevoItem.ean);
                        if (existingIndex >= 0) {
                            combined[existingIndex] = nuevoItem;
                        } else {
                            combined.push(nuevoItem);
                        }
                    });
                    return combined;
                });
                setPC(prev => {
                    const combined = [...prev];
                    c.forEach(nuevoItem => {
                        const existingIndex = combined.findIndex(item => item.ean === nuevoItem.ean);
                        if (existingIndex >= 0) {
                            combined[existingIndex] = nuevoItem;
                        } else {
                            combined.push(nuevoItem);
                        }
                    });
                    return combined;
                });
                setPDS(prev => {
                    const combined = [...prev];
                    ds.forEach(nuevoItem => {
                        const existingIndex = combined.findIndex(item => item.ean === nuevoItem.ean);
                        if (existingIndex >= 0) {
                            combined[existingIndex] = nuevoItem;
                        } else {
                            combined.push(nuevoItem);
                        }
                    });
                    return combined;
                });
                setPK(prev => {
                    const combined = [...prev];
                    k.forEach(nuevoItem => {
                        const existingIndex = combined.findIndex(item => item.ean === nuevoItem.ean);
                        if (existingIndex >= 0) {
                            combined[existingIndex] = nuevoItem;
                        } else {
                            combined.push(nuevoItem);
                        }
                    });
                    return combined;
                });
                setSD(prev => {
                    const combined = [...prev];
                    d.forEach(nuevoItem => {
                        const existingIndex = combined.findIndex(item => item.ean === nuevoItem.ean);
                        if (existingIndex >= 0) {
                            combined[existingIndex] = nuevoItem;
                        } else {
                            combined.push(nuevoItem);
                        }
                    });
                    return combined;
                });
            }

            // Actualizar referencia con los EANs actuales
            eanListRef.current = eansActuales;
            setLoading(false);

            // Limpiar flags de ZIP después de la consulta
            // Consulta completada
        })().catch((err) => {
            // Si la consulta falló, el EAN queda pendiente para reintentar cuando cambie el carrito
            console.error("usePreciosYStock: error consultando precios/stock:", err?.message || err);
            eanListRef.current = eansPrevios;
            if (montadoRef.current) setLoading(false);
        });
    }, [carritoEsencial, sucursal, authFetch, usuario?.rol, soloDeposito, esSoloDepo, soloDepoReady]);

    return { preciosMonroe, preciosSuizo, preciosCofarsur, preciosDelSud, preciosKellerhoff, stockDisponible, loading };
}
