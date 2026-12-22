// features/sobrestock/logic/motivos.js

// Texto del motivo elegido para un renglón ({ tipo, texto }); "" si no eligió ninguno.
export function textoMotivo(m) {
    if (!m?.tipo) return "";
    return m.tipo === "Otro" ? (m.texto || "").trim() : m.tipo;
}
