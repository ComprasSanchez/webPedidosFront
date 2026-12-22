// features/sobrestock/components/solicitudes/CampoPistoleo.jsx
// Campo único del armado: pide el código de barras y, si el último producto pistoleado necesita lote y vencimiento, pasa a pedir
// el lote (a la izquierda) y el vencimiento (a la derecha). Debajo muestra el resultado del último pistoleo.
import { vtoAMesAnio } from "../../logic/lotes";

export default function CampoPistoleo({
    modoActivo, itModo, entrada, entradaVto, codigo, onCodigo, codigoVto, onCodigoVto,
    filas, loteAnterior, ultimo, onProcesar, onCancelar, onEnfocar, onRepetirLote, onElegirSugerido,
}) {
    const sug = modoActivo?.fase === "lote" ? (itModo.lotesSugeridos || []) : [];
    return (
        <div className={`sol_scan ${modoActivo ? `sol_scan--${modoActivo.fase}` : ""}`}>
            <label htmlFor="sbs_scan">
                {!modoActivo ? "Pistoleá el código de barras de cada producto" : <>Lote y vencimiento de <b>{itModo.producto}</b></>}
            </label>
            <div className={modoActivo ? "sol_scan_campos" : ""}>
                <div className="sol_scan_campo">
                    {modoActivo && <small>Lote</small>}
                    <input
                        id="sbs_scan" ref={entrada} autoFocus type="text" autoComplete="off"
                        inputMode={modoActivo?.fase === "lote" ? "text" : "numeric"}
                        value={modoActivo?.fase === "vto" ? (filas.slice(-1)[0]?.lote || "") : codigo}
                        readOnly={modoActivo?.fase === "vto"}
                        onChange={(e) => onCodigo(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") { e.preventDefault(); onProcesar(codigo); onCodigo(""); if (!modoActivo) onEnfocar(); }
                            else if (e.key === "Escape" && modoActivo) onCancelar();
                        }}
                        placeholder={!modoActivo ? "Apuntá el lector acá…" : "Escribí el lote… o pistoleá el siguiente producto"}
                    />
                </div>
                {modoActivo && (
                    <div className="sol_scan_campo sol_scan_campo--vto">
                        <small>Vencimiento</small>
                        <input
                            ref={entradaVto} type="text" autoComplete="off" inputMode="numeric" value={codigoVto}
                            disabled={modoActivo.fase !== "vto"}
                            onChange={(e) => onCodigoVto(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") { e.preventDefault(); onProcesar(codigoVto); onCodigoVto(""); }
                                else if (e.key === "Escape") onCancelar();
                            }}
                            placeholder="MM/AAAA"
                        />
                    </div>
                )}
            </div>
            {modoActivo?.fase === "lote" && (sug.length > 0 || loteAnterior) && (
                <div className="sol_scan_sug">
                    {loteAnterior && <button type="button" className="sbs_btn sbs_btn--sec" onClick={onRepetirLote}>↵ Mismo lote que antes: {loteAnterior.lote}</button>}
                    {sug.map((s, k) => (
                        <button key={`${s.lote}|${s.vencimiento}`} type="button" className="sbs_btn sbs_btn--sec" onClick={() => onElegirSugerido(s)}>
                            <b>{k + 1 <= 9 ? k + 1 : "·"}</b> {s.lote}{s.vencimiento ? ` · ${vtoAMesAnio(s.vencimiento)}` : ""}
                        </button>
                    ))}
                </div>
            )}
            {modoActivo && <div className="sol_scan_ayuda">Tocá Esc o pistoleá otro producto para dejar el lote para después.</div>}
            {ultimo && <div className={`sol_ultimo ${ultimo.ok ? "ok" : "err"}`}>{ultimo.ok ? "✔" : "✖"} {ultimo.texto}</div>}
        </div>
    );
}
