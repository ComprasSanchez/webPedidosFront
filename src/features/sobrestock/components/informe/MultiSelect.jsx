// features/sobrestock/components/informe/MultiSelect.jsx
// Selector múltiple con búsqueda. opciones: [{ id, nombre }], valor: [id]
import { useState } from "react";

export default function MultiSelect({ etiqueta, opciones, valor, onChange, cargando = false }) {
    const [abierto, setAbierto] = useState(false);
    const [q, setQ] = useState("");
    const visibles = opciones.filter((o) => o.nombre.toLowerCase().includes(q.trim().toLowerCase()));
    const alternar = (id) => onChange(valor.includes(id) ? valor.filter((v) => v !== id) : [...valor, id]);

    return (
        <div className="sbs_multi">
            <button type="button" className="sbs_multi_btn" disabled={cargando} onClick={() => setAbierto(!abierto)}>
                {cargando ? "Cargando…" : <>{etiqueta}{valor.length ? ` (${valor.length})` : ": todos"} ▾</>}
            </button>
            {abierto && (
                <>
                    <div className="sbs_multi_fondo" onClick={() => setAbierto(false)} />
                    <div className="sbs_multi_panel">
                        <input autoFocus type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" />
                        <div className="sbs_multi_acc">
                            <button type="button" onClick={() => onChange([...new Set([...valor, ...visibles.map((o) => o.id)])])}>Marcar visibles</button>
                            <button type="button" onClick={() => onChange([])}>Limpiar</button>
                        </div>
                        <ul>
                            {visibles.slice(0, 300).map((o) => (
                                <li key={o.id}>
                                    <label><input type="checkbox" checked={valor.includes(o.id)} onChange={() => alternar(o.id)} /> {o.nombre}</label>
                                </li>
                            ))}
                            {!visibles.length && <li className="vacio">Sin resultados</li>}
                            {visibles.length > 300 && <li className="vacio">Mostrando 300: seguí escribiendo para acotar</li>}
                        </ul>
                    </div>
                </>
            )}
        </div>
    );
}
