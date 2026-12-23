// features/sobrestock/components/novedad/NovedadSobrestock.jsx
// Pop up que explica Sobrestock a las sucursales.
//  - <NovedadSobrestock />: se abre solo UNA vez por usuario (se recuerda en localStorage).
//  - <GuiaSobrestock />: la misma guía, para abrirla a mano desde el botón "¿Cómo funciona?".
import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../../../context/AuthContext";
import Modal from "../../../../components/ui/Modal";
import useSobrestockHabilitado from "../../hooks/useSobrestockHabilitado";
import "../../../../styles/novedadSobrestock.scss";

const VERSION = "v5";   // al subirla, el pop up se abre de nuevo una vez por usuario (v5: stock Plex y "debe quedar", lista impresa para armar; v4: vencimiento mínimo de 2 meses y hoja impresa)

const PASOS = [
    {
        titulo: "Te llega una solicitud",
        texto: <>Compras te pide devolver mercadería al depósito. Te avisamos con un <b>número rojo</b> sobre el ícono de <b>Devolución de sobrestock</b> en el menú.</>,
    },
    {
        titulo: "Entrá y tocá Armar",
        texto: <>En <b>Solicitudes para armar</b> elegí la solicitud y tocá <b>Armar</b>. En la lista ves cuánto te piden de cada producto, tu <b>Stock Plex</b> y cuánto <b>Debe quedar</b> (el stock menos lo pedido). Si <b>Debe quedar</b> sale en rojo, el stock de Plex no alcanza: revisá el stock físico antes de mandar. Compras puede pedir "que te queden tantas unidades": en ese caso la cantidad a mandar se calcula con el stock de hoy, y si cambió la ves tachada junto a la nueva. Si no hay nada para mandar, el producto figura como <b>Nada para mandar</b>.</>,
    },
    {
        titulo: "Imprimí la lista para buscar los productos",
        fijo: <div className="nov_ruta"><span>Botón <b>Imprimir lista</b>, arriba a la derecha de la solicitud</span></div>,
        texto: <>Sale en una hoja A4 con los productos en orden alfabético, con lo pedido, el stock y lo que debe quedar, y casilleros para tildar cada producto y anotar lo armado y el lote. Es más cómoda para ir buscando los productos en la sucursal. Es opcional.</>,
    },
    {
        titulo: "Pistoleá cada producto",
        destacado: true,
        // fijo: siempre visible. texto: se despliega al pasar el mouse.
        fijo: <div className="nov_ruta"><span>Escaneá el código de barras de cada producto que mandás</span></div>,
        texto: <>El sistema suma de a una unidad y te avisa con un sonido si el producto no corresponde o si ya completaste la cantidad. Si un producto no tiene código, cargá la cantidad con los botones <b>+</b> y <b>−</b>.</>,
    },
    {
        titulo: "Cargá lote y vencimiento",
        destacado: true,
        fijo: <div className="nov_ruta"><span>Mirá la caja: lote, vencimiento (MM/AAAA) y unidades de cada lote</span></div>,
        texto: <>Debajo de cada producto que pistoleás aparece el bloque <b>Lote y vencimiento</b>. Escribí el lote como figura en la caja y el vencimiento con mes y año (por ejemplo <b>08/2028</b>). Si hay cajas de distintos lotes, tocá <b>+ Agregar otro lote</b> y repartí las unidades: tienen que sumar lo que pistoleaste. Los botones con lote y vencimiento son sugerencias: tocá el que coincide con la caja. Si el sistema completa el vencimiento solo, verificá que sea el de la caja.</>,
    },
    {
        titulo: "Lo que vence en menos de 2 meses NO se manda",
        destacado: true,
        fijo: <div className="nov_ruta"><span>Si un lote vence en menos de 2 meses, se marca en rojo y no se envía</span></div>,
        texto: <>Pistolealo y cargá su lote igual: el sistema lo descuenta de lo que mandás y lo deja registrado con el motivo. Separá esas unidades y dejalas en la sucursal.</>,
    },
    {
        titulo: "Si no podés mandar todo, indicá el motivo",
        texto: <>Puede ser que no tengas el stock físico, que no lo encuentres o que esté vencido. Elegí el motivo en cada línea. Si querés mandar de a poco, elegí <b>Queda pendiente</b>: lo que falta pasa a una solicitud nueva para armar después. No se puede mandar más de lo pedido.</>,
    },
    {
        titulo: "Confirmá y mandá al depósito",
        texto: <>Tocá <b>Confirmar envío</b>. No te deja confirmar si a algún producto le falta el lote o el vencimiento, o si las unidades de los lotes no suman lo que pistoleaste. Después <b>imprimí la hoja</b> (botón <b>Imprimir hoja</b> en <b>Envíos al depósito</b>) y mandala con la mercadería al depósito: ellos ven el lote y vencimiento que cargaste, la controlan escaneando cada producto y confirman la recepción en el sistema.</>,
    },
];

export function GuiaSobrestock({ onCerrar, onIr }) {
    return (
        <Modal onClose={onCerrar}>
            <div className="nov">
                <span className="nov_tag">Novedad</span>
                <h2 className="nov_titulo">Devolución de sobrestock al depósito</h2>
                <p className="nov_intro">Ahora Compras te pide qué devolver y vos lo armás desde el sistema, escaneando los productos.</p>

                <ol className="nov_pasos">
                    {PASOS.map((p, i) => (
                        <li
                            key={i}
                            tabIndex={0}
                            className={p.destacado ? "nov_paso nov_paso--dest" : "nov_paso"}
                        >
                            <span className="nov_num">{i + 1}</span>
                            <div className="nov_cuerpo">
                                <h3>{p.titulo}</h3>
                                {p.fijo}
                                <div className="nov_txt"><div className="nov_txt_in">{p.texto}</div></div>
                            </div>
                            <span className="nov_flecha" aria-hidden="true" />
                        </li>
                    ))}
                </ol>


                <div className="nov_aviso">
                    <b>Importante:</b> pistoleá solo lo que realmente vas a mandar. No hace falta hacer ninguna baja de stock en PLEX por tu cuenta.
                </div>

                <div className="nov_acc">
                    {onIr && <button type="button" className="nov_btn" onClick={onIr}>Ver mis solicitudes</button>}
                    <button type="button" className="nov_btn nov_btn--sec" onClick={onCerrar}>Entendido</button>
                </div>
            </div>
        </Modal>
    );
}

export default function NovedadSobrestock() {
    const { usuario } = useAuth();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const [abierto, setAbierto] = useState(false);
    const habilitado = useSobrestockHabilitado();   // solo sucursales en SOBRESTOCK_SUCURSALES (back)

    const clave = `novedad_sobrestock_${VERSION}_${usuario?.id ?? usuario?.sucursal_codigo ?? usuario?.usuario ?? "u"}`;

    useEffect(() => {
        if (!usuario || usuario.rol !== "sucursal" || habilitado !== true) return;
        try { if (!localStorage.getItem(clave)) setAbierto(true); } catch { /* sin storage: no se muestra */ }
    }, [usuario, clave, habilitado]);

    const cerrar = () => {
        try { localStorage.setItem(clave, "1"); } catch { /* noop */ }
        setAbierto(false);
    };

    if (!abierto) return null;
    return (
        <GuiaSobrestock
            onCerrar={cerrar}
            onIr={pathname === "/sobrestock" ? null : () => { cerrar(); navigate("/sobrestock"); }}
        />
    );
}
