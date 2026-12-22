// features/sobrestock/hooks/useImprimirAlMontar.js
// Las hojas impresas (devolución y lista de armado) se montan fuera de la app (portal en <body>), abren el diálogo de impresión apenas
// el logo cargó y avisan con onListo cuando se cierra. window.print() bloquea hasta que se cierra el diálogo.
// La limpieza deja todo en "hecho": en desarrollo (StrictMode) el efecto corre dos veces y no tiene que imprimir dos.
import { useEffect, useRef } from "react";

export default function useImprimirAlMontar(onListo) {
    const listoRef = useRef(onListo);
    listoRef.current = onListo;

    useEffect(() => {
        let hecho = false;
        const imprimir = () => {
            if (hecho) return;
            hecho = true;
            window.print();
            listoRef.current?.();
        };
        const img = document.querySelector(".hdv img");
        const timers = [];
        if (img && !img.complete) {
            img.addEventListener("load", imprimir);
            img.addEventListener("error", imprimir);
        } else {
            timers.push(setTimeout(imprimir, 50));
        }
        timers.push(setTimeout(imprimir, 3000));   // por si el logo no avisa
        return () => {
            hecho = true;
            timers.forEach(clearTimeout);
            img?.removeEventListener("load", imprimir);
            img?.removeEventListener("error", imprimir);
        };
    }, []);
}
