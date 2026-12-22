// features/sobrestock/components/informe/BuscadorProductos.jsx
// Buscador de productos por nombre (el mismo servicio que el buscador del inicio) con selección múltiple.
// valor: [{ id, nombre }]
import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../../../context/AuthContext";
import { buscarProductosQuantio } from "../../../../services/sobrestock";

export default function BuscadorProductos({ valor, onChange, sucursal }) {
    const { authFetch } = useAuth();
    const [abierto, setAbierto] = useState(false);
    const [q, setQ] = useState("");
    const [res, setRes] = useState([]);
    const [buscando, setBuscando] = useState(false);
    const seq = useRef(0);

    useEffect(() => {
        const t = q.trim();
        if (!abierto || t.length < 2) { setRes([]); setBuscando(false); return; }
        const mi = ++seq.current;
        setBuscando(true);
        const h = setTimeout(async () => {
            try {
                const r = await buscarProductosQuantio(authFetch, t, sucursal);
                if (mi === seq.current) setRes(r);
            } catch { if (mi === seq.current) setRes([]); }
            finally { if (mi === seq.current) setBuscando(false); }
        }, 400);
        return () => clearTimeout(h);
    }, [q, abierto, sucursal, authFetch]);

    const esta = (p) => valor.some((v) => v.id === Number(p.idQuantio));
    const alternar = (p) => onChange(esta(p)
        ? valor.filter((v) => v.id !== Number(p.idQuantio))
        : [...valor, { id: Number(p.idQuantio), nombre: p.descripcion }]);

    return (
        <div className="sbs_multi">
            <button type="button" className="sbs_multi_btn" onClick={() => setAbierto(!abierto)}>
                Productos{valor.length ? ` (${valor.length})` : ": todos"} ▾
            </button>
            {abierto && (
                <>
                    <div className="sbs_multi_fondo" onClick={() => setAbierto(false)} />
                    <div className="sbs_multi_panel sbs_multi_panel--ancho">
                        <input autoFocus type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar producto por nombre…" />
                        <div className="sbs_multi_acc">
                            <span className="sbs_multi_hint">{valor.length} seleccionados</span>
                            <button type="button" onClick={() => onChange([])}>Limpiar</button>
                        </div>
                        <ul>
                            {buscando && <li className="vacio">Buscando…</li>}
                            {!buscando && q.trim().length >= 2 && !res.length && <li className="vacio">Sin resultados</li>}
                            {!buscando && q.trim().length < 2 && <li className="vacio">Escribí al menos 2 letras</li>}
                            {!buscando && res.map((p) => (
                                <li key={p.idQuantio}>
                                    <label>
                                        <input type="checkbox" checked={esta(p)} onChange={() => alternar(p)} />
                                        <span className="sbs_multi_txt">{p.descripcion}{p.laboratorio ? <small> · {p.laboratorio}</small> : null}</span>
                                    </label>
                                </li>
                            ))}
                        </ul>
                    </div>
                </>
            )}
        </div>
    );
}
