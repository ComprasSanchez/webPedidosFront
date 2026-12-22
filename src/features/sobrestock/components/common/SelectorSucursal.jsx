// features/sobrestock/components/common/SelectorSucursal.jsx
// Compras / depósito / admin eligen de qué sucursal ven el informe y los envíos.

export default function SelectorSucursal({ sucursales, valor, onChange }) {
    return (
        <div className="sbs_filtros">
            <label>Sucursal
                <select value={valor} onChange={(e) => onChange(e.target.value)}>
                    <option value="">— Elegí —</option>
                    {sucursales.map((s) => <option key={s.codigo} value={s.codigo}>{s.codigo}</option>)}
                </select>
            </label>
        </div>
    );
}
