// features/sobrestock/hooks/useInformeSobrestock.js
// Informe de sobrestock (compras / admin): filtros, cálculo, selección de lo que se manda y envío al depósito.
// Vive en la página (no en la pestaña) para que los filtros y el resultado se conserven al cambiar de pestaña.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "../../../context/AuthContext";
import { crearEnvio, fetchFiltros, fetchInforme } from "../../../services/sobrestock";
import { num, pesos } from "../utils/formato";

// activo: la pestaña del informe está abierta. onEnviado: se llama cuando el envío quedó registrado.
export default function useInformeSobrestock({ sucursal, activo, onEnviado }) {
    const { authFetch } = useAuth();
    const [minPesos, setMinPesos] = useState(20000);
    const [laboratorios, setLaboratorios] = useState([]);
    const [rubro, setRubro] = useState("");
    const [subrubro, setSubrubro] = useState("");
    const [limite, setLimite] = useState(50);   // máx. de renglones (productos), no unidades
    const [opc, setOpc] = useState({ laboratorios: [], rubros: [], subrubros: [] });
    const aplicados = useRef(null);   // filtros usados en el último cálculo (para re-filtrar por límite/mínimo sin recalcular)
    const [data, setData] = useState(null);
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState(null);
    const [cant, setCant] = useState({});      // idProducto -> cantidad a enviar
    const [sel, setSel] = useState({});        // idProducto -> bool
    const [enviando, setEnviando] = useState(false);
    const [productos, setProductos] = useState([]);   // [{ id, nombre }] filtro por producto individual
    const [minUnid, setMinUnid] = useState(0);   // mostrar solo renglones con al menos N unidades para devolver
    const [cargandoFiltros, setCargandoFiltros] = useState(true);

    // Opciones de filtros (se cargan antes de calcular, así se filtra ANTES de pedirle el cálculo a Compras)
    useEffect(() => {
        fetchFiltros(authFetch).then((j) => { if (j.laboratorios) setOpc(j); }).catch(() => { }).finally(() => setCargandoFiltros(false));
    }, [authFetch]);

    const cargarInforme = useCallback(async ({ forzar = false, reaplicar = false } = {}) => {
        if (!sucursal) return;
        const f = reaplicar && aplicados.current ? aplicados.current : { rubro, subrubro, laboratorios, productos };
        if (!reaplicar && !f.rubro && !f.subrubro && !f.laboratorios.length && !f.productos.length &&
            !window.confirm("Sin filtros se calcula toda la sucursal y puede tardar varios minutos. ¿Continuar?")) return;
        aplicados.current = f;
        setCargando(true); setError(null);
        try {
            const q = new URLSearchParams({ sucursal, minPesos, limite });
            if (f.rubro) q.set("rubro", f.rubro);
            if (f.subrubro) q.set("subrubro", f.subrubro);
            f.laboratorios.forEach((l) => q.append("laboratorio", l));
            f.productos.forEach((p) => q.append("producto", p.id));
            if (forzar) q.set("forzar", "1");
            const j = await fetchInforme(authFetch, q);
            setData(j);
            const c = {}; const sl = {};
            j.items.forEach((i) => { c[i.idProducto] = i.disponible; sl[i.idProducto] = true; });
            setCant(c); setSel(sl);
        } catch (e) {
            setError(e.message); setData(null);
        } finally {
            setCargando(false);
        }
    }, [sucursal, minPesos, limite, rubro, subrubro, laboratorios, productos, authFetch]);

    // Rubro/subrubro/laboratorio solo se aplican con el botón "Calcular" (cada combinación es un cálculo nuevo).
    // Límite y mínimo en pesos se re-aplican solos sobre lo ya calculado (sale del caché del back).
    const primera = useRef(true);
    useEffect(() => {
        if (primera.current) { primera.current = false; return; }
        if (!activo || !aplicados.current) return;
        const t = setTimeout(() => cargarInforme({ reaplicar: true }), 400);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [limite, minPesos]);

    const cambiarRubro = (v) => { setRubro(v); setSubrubro(""); };

    // Al cambiar de sucursal se descarta el cálculo y los filtros
    const reiniciar = () => {
        setData(null); aplicados.current = null;
        setRubro(""); setSubrubro(""); setLaboratorios([]); setProductos([]);
    };

    const items = useMemo(
        () => (data?.items || []).filter((i) => i.disponible >= minUnid),
        [data, minUnid]);

    // KPIs: salen de lo que se ve en la tabla, así siguen a los filtros
    const kpi = useMemo(() => ({
        lineas: items.length,
        unidades: items.reduce((s, i) => s + i.disponible, 0),
        valor: items.reduce((s, i) => s + i.valorCosto, 0),
    }), [items]);

    // Solo se envía lo que se ve en la tabla (respeta el mínimo de unidades)
    const elegidos = useMemo(() => items.filter((i) => sel[i.idProducto] && cant[i.idProducto] > 0), [items, sel, cant]);
    const todosMarcados = items.length > 0 && items.every((i) => sel[i.idProducto]);
    const marcarTodos = (v) => setSel((prev) => { const n = { ...prev }; items.forEach((i) => { n[i.idProducto] = v; }); return n; });
    const totUnid = elegidos.reduce((s, i) => s + Number(cant[i.idProducto]), 0);
    const totCosto = elegidos.reduce((s, i) => s + Number(cant[i.idProducto]) * i.costo, 0);

    const enviar = async () => {
        if (!elegidos.length) return;
        if (!window.confirm(`¿Confirmás el envío de ${num(totUnid)} unidades (${pesos(totCosto)} a costo) al depósito?`)) return;
        setEnviando(true);
        try {
            const j = await crearEnvio(authFetch, {
                sucursal,
                items: elegidos.map((i) => ({ idProducto: i.idProducto, cantidad: Number(cant[i.idProducto]) })),
            });
            toast.success(`Envío #${j.envioId} registrado`);
            cargarInforme({ reaplicar: true });
            onEnviado?.();
        } catch (e) {
            toast.error(e.message);
        } finally {
            setEnviando(false);
        }
    };

    return {
        // filtros
        opc, cargandoFiltros, rubro, cambiarRubro, subrubro, setSubrubro, laboratorios, setLaboratorios, productos, setProductos,
        limite, setLimite, minPesos, setMinPesos, minUnid, setMinUnid,
        // cálculo
        cargarInforme, tieneCalculo: !!aplicados.current, cargando, error, data, reiniciar,
        // resultado y selección
        items, kpi, sel, setSel, cant, setCant, todosMarcados, marcarTodos,
        elegidos, totUnid, totCosto, enviando, enviar,
    };
}
