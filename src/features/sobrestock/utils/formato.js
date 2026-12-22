// features/sobrestock/utils/formato.js
// Formato de números, pesos y fechas para las pantallas de Sobrestock.

export const pesos = (n) => Number(n || 0).toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
export const num = (n) => Number(n || 0).toLocaleString("es-AR");
export const fecha = (s) => (s ? String(s).replace("T", " ").slice(0, 16) : "—");
