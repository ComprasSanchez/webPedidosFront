// features/sobrestock/components/common/CampoBultos.jsx
// Cantidad de bultos con botones − / +, para no tener que tipear (lo usan la sucursal al imprimir la hoja y el depósito al recibir).
// `valor` es un string ("" = todavía no cargó nada) y onChange recibe otro string, igual que un input de texto.

export default function CampoBultos({ id, valor, onChange, min = 1, max = 999, autoFocus = false, onEnter, label }) {
    const n = valor === "" ? null : Number(valor);
    const bajar = () => onChange(String(n == null ? min : Math.max(min, n - 1)));
    const subir = () => onChange(String(n == null ? Math.max(min, 1) : Math.min(max, n + 1)));

    return (
        <div className="sol_bultos">
            {label && <label htmlFor={id}>{label}</label>}
            <div className="sol_bultos_ctl">
                <button type="button" onClick={bajar} disabled={n == null || n <= min} aria-label="Un bulto menos">−</button>
                <input
                    id={id} type="text" inputMode="numeric" autoComplete="off" autoFocus={autoFocus} value={valor} placeholder="0"
                    onChange={(ev) => onChange(ev.target.value.replace(/\D/g, "").slice(0, 3))}
                    onKeyDown={(ev) => { if (ev.key === "Enter" && onEnter) { ev.preventDefault(); onEnter(); } }}
                />
                <button type="button" onClick={subir} disabled={n != null && n >= max} aria-label="Un bulto más">+</button>
            </div>
        </div>
    );
}
