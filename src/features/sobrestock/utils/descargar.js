// features/sobrestock/utils/descargar.js
// Dispara en el navegador la descarga de un archivo ya recibido (blob).

export function descargarBlob(blob, nombre) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nombre;
    a.click();
    URL.revokeObjectURL(a.href);
}
