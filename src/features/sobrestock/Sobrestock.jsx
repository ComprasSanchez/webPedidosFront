// features/sobrestock/Sobrestock.jsx
// Sobrestock: la sucursal arma lo que Compras le pide devolver, el depósito confirma la recepción y compras/admin ven el informe.
// La página solo reparte las pestañas; cada una tiene su carpeta en components/ y su lógica en hooks/.
import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { fetchSucursales } from "../../services/sobrestock";
import SelectorSucursal from "./components/common/SelectorSucursal";
import EnviosSobrestock from "./components/envios/EnviosSobrestock";
import HojaDevolucion from "./components/hoja/HojaDevolucion";
import InformeSobrestock from "./components/informe/InformeSobrestock";
import { GuiaSobrestock } from "./components/novedad/NovedadSobrestock";
import RecepcionDeposito from "./components/recepcion/RecepcionDeposito";
import SolicitudesSucursal from "./components/solicitudes/SolicitudesSucursal";
import useEnviosSobrestock from "./hooks/useEnviosSobrestock";
import useInformeSobrestock from "./hooks/useInformeSobrestock";
import "../../styles/sobrestock.scss";

export default function Sobrestock() {
    const { usuario, authFetch } = useAuth();
    const esSucursal = usuario?.rol === "sucursal";
    const puedeRecibir = ["deposito", "admin"].includes(usuario?.rol);
    // El comprador dispara las devoluciones desde el sistema de Compras. Acá la sucursal solo ARMA lo que le piden.
    // El informe de sobrestock propio queda solo para compras/admin (camino anterior).
    const puedeEnviar = ["compras", "admin"].includes(usuario?.rol);

    const [tab, setTab] = useState(esSucursal ? "solicitudes" : puedeRecibir && !puedeEnviar ? "recepcion" : "informe");
    const [guia, setGuia] = useState(false);
    const [sucursales, setSucursales] = useState([]);
    const [sucursal, setSucursal] = useState(esSucursal ? usuario.sucursal_codigo : "");

    const informe = useInformeSobrestock({ sucursal, activo: tab === "informe", onEnviado: () => setTab("envios") });
    const envios = useEnviosSobrestock({ esSucursal, sucursal, rol: usuario?.rol, activo: tab === "envios" });

    useEffect(() => {
        if (esSucursal) return;
        fetchSucursales(authFetch).then(setSucursales).catch(() => { });
    }, [esSucursal, authFetch]);

    const cambiarSucursal = (codigo) => { setSucursal(codigo); informe.reiniciar(); };

    return (
        <div className="sbs">
            <div className="sbs_cab">
                <h1 className="sbs_titulo">Devolución de sobrestock</h1>
                <button type="button" className="sbs_btn sbs_btn--sec" onClick={() => setGuia(true)}>¿Cómo funciona?</button>
            </div>
            {guia && <GuiaSobrestock onCerrar={() => setGuia(false)} />}

            <div className="sbs_tabs">
                {esSucursal && <button className={tab === "solicitudes" ? "on" : ""} onClick={() => setTab("solicitudes")}>Solicitudes para armar</button>}
                {puedeEnviar && <button className={tab === "informe" ? "on" : ""} onClick={() => setTab("informe")}>Sobrestock a enviar</button>}
                {puedeRecibir && <button className={tab === "recepcion" ? "on" : ""} onClick={() => setTab("recepcion")}>Para recibir</button>}
                <button className={tab === "envios" ? "on" : ""} onClick={() => setTab("envios")}>Envíos al depósito</button>
            </div>

            {!esSucursal && tab !== "solicitudes" && tab !== "recepcion" && (
                <SelectorSucursal sucursales={sucursales} valor={sucursal} onChange={cambiarSucursal} />
            )}

            {tab === "solicitudes" && esSucursal && (
                <SolicitudesSucursal onIrAEnvios={(r) => {
                    setTab("envios");
                    if (r?.estado === "enviado") envios.registrarRecien(r.id);
                }} />
            )}
            {tab === "recepcion" && puedeRecibir && <RecepcionDeposito onIrAEnvios={() => setTab("envios")} />}
            {tab === "informe" && <InformeSobrestock inf={informe} sucursal={sucursal} puedeEnviar={puedeEnviar} />}
            {tab === "envios" && <EnviosSobrestock env={envios} puedeRecibir={puedeRecibir} onIrARecepcion={() => setTab("recepcion")} />}

            {envios.hoja && <HojaDevolucion datos={envios.hoja} onListo={() => envios.setHoja(null)} />}
        </div>
    );
}
