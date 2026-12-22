// features/sobrestock/components/informe/FiltrosInforme.jsx
// Filtros del informe (rubro, subrubro, laboratorio, producto, mínimos) y botones Calcular / Recalcular.
import BuscadorProductos from "./BuscadorProductos";
import MultiSelect from "./MultiSelect";

export default function FiltrosInforme({ inf, sucursal }) {
    const { opc, rubro, subrubro } = inf;
    return (
        <>
            <div className="sbs_filtros">
                <label>Rubro
                    <select value={rubro} onChange={(e) => inf.cambiarRubro(e.target.value)}>
                        <option value="">Todos</option>
                        {opc.rubros.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                    </select>
                </label>
                <label>Subrubro
                    <select value={subrubro} onChange={(e) => inf.setSubrubro(e.target.value)} disabled={!rubro}>
                        <option value="">{rubro ? "Todos" : "Elegí un rubro"}</option>
                        {opc.subrubros.filter((x) => String(x.idRubro) === String(rubro)).map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                    </select>
                </label>
                <div className="sbs_filtros_lab">
                    <span>Laboratorio</span>
                    <MultiSelect etiqueta="Laboratorios" opciones={opc.laboratorios} valor={inf.laboratorios} onChange={inf.setLaboratorios} cargando={inf.cargandoFiltros} />
                </div>
                <div className="sbs_filtros_lab">
                    <span>Producto</span>
                    <BuscadorProductos valor={inf.productos} onChange={inf.setProductos} sucursal={sucursal} />
                </div>
                <label>Máx. líneas
                    <input type="number" min="1" step="10" value={inf.limite} onChange={(e) => inf.setLimite(Math.max(1, Number(e.target.value) || 1))} />
                </label>
                <label>Mínimo por línea ($ a costo)
                    <input type="number" min="0" step="5000" value={inf.minPesos} onChange={(e) => inf.setMinPesos(Number(e.target.value) || 0)} />
                </label>
                <label>Mínimo de unidades a mandar por producto
                    <input type="number" min="0" step="1" value={inf.minUnid} onChange={(e) => inf.setMinUnid(Math.max(0, Number(e.target.value) || 0))} />
                </label>
                <button className="sbs_btn" disabled={!sucursal || inf.cargando} onClick={() => inf.cargarInforme()}>Calcular</button>
                <button className="sbs_btn sbs_btn--sec" disabled={!sucursal || inf.cargando || !inf.tieneCalculo} onClick={() => inf.cargarInforme({ forzar: true, reaplicar: true })}>Recalcular</button>
            </div>

            {inf.productos.length > 0 && (
                <div className="sbs_chips">
                    {inf.productos.map((p) => (
                        <span key={p.id} className="sbs_chip">{p.nombre}
                            <button type="button" title="Quitar" onClick={() => inf.setProductos(inf.productos.filter((x) => x.id !== p.id))}>×</button>
                        </span>
                    ))}
                </div>
            )}
        </>
    );
}
