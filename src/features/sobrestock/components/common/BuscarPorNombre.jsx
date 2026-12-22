// features/sobrestock/components/common/BuscarPorNombre.jsx
// Buscador por nombre dentro de la lista de la solicitud/envío, para cuando el producto no tiene código de barras o no se lee.
// Filtra la tabla; con Enter suma una unidad si hay una sola coincidencia (o si lo tipeado es un código de barras).
import "../../../../styles/solicitudesSobrestock.scss";

export default function BuscarPorNombre({ id, valor, onChange, onEnter, visibles, total }) {
    return (
        <div className="sol_buscar">
            <label htmlFor={id}>¿No tiene código o no se lee? Buscalo por nombre</label>
            <div className="sol_buscar_fila">
                <input
                    id={id} type="text" autoComplete="off" value={valor}
                    onChange={(e) => onChange(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onEnter(valor); } }}
                    placeholder="Escribí parte del nombre…"
                />
                {valor && <button type="button" className="sbs_btn sbs_btn--sec" onClick={() => onChange("")}>Limpiar</button>}
            </div>
            {valor.trim() && <span className="sol_meta">{visibles} de {total} productos · tocá + en el que corresponda, o Enter si queda uno solo</span>}
        </div>
    );
}
