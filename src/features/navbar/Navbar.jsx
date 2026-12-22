import { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuth } from "../../context/AuthContext";
import { API_URL } from "../../config/api";
import logo from "../../assets/logo.png";
import { FaSearch, FaShoppingCart, FaSignOutAlt, FaUserShield, FaKey, FaStore, FaUsers, FaWarehouse, FaFileImport, FaClipboardList, FaHandshake, FaBoxOpen } from "react-icons/fa";
import ModalSeleccionSucursal from "../../components/ui/ModalSeleccionSucursal";
import useSobrestockHabilitado from "../sobrestock/hooks/useSobrestockHabilitado";

export default function Navbar() {
    const { usuario, logout, authFetch } = useAuth();
    const [open, setOpen] = useState(false);
    const [pendientes, setPendientes] = useState(0);   // solicitudes de devolución que Compras le pidió a la sucursal
    const ultimoAviso = useRef(-1);
    const authFetchRef = useRef(authFetch);   // authFetch cambia de identidad en cada render del provider: no se usa como dependencia
    authFetchRef.current = authFetch;
    const [modalSucursalOpen, setModalSucursalOpen] = useState(false);
    const [sucursalSeleccionada, setSucursalSeleccionada] = useState(
        sessionStorage.getItem("sucursalReponer") || ""
    );
    const navigate = useNavigate();
    const sobrestockHabilitado = useSobrestockHabilitado();   // sucursales: según SOBRESTOCK_SUCURSALES del back

    // Aviso de solicitudes de devolución (Sobrestock) pendientes: solo sucursales. Se consulta al entrar y cada 90 s,
    // y de inmediato cuando la pantalla de Sobrestock cierra una solicitud ("sobrestock:actualizar").
    useEffect(() => {
        if (usuario?.rol !== "sucursal" || sobrestockHabilitado !== true) {
            setPendientes(0);
            ultimoAviso.current = -1;   // al volver a entrar (otro login) se avisa de nuevo
            return undefined;
        }
        let vivo = true;
        const consultar = async () => {
            try {
                const r = await authFetchRef.current(`${API_URL}/api/sobrestock/solicitudes/pendientes`);
                if (!vivo) return;
                // 401: authFetch ya cerró la sesión (este efecto se corta solo). 403: sin permiso, no hay nada que avisar.
                // Otro error (ej. 5xx en un deploy): se deja el último número y se reintenta en el próximo ciclo.
                if (!r.ok) { if (r.status === 401 || r.status === 403) setPendientes(0); return; }
                const { cantidad } = await r.json();
                setPendientes(cantidad);
                // Avisa al entrar (si hay) y cuando llegan nuevas
                if (cantidad > 0 && cantidad > ultimoAviso.current) {
                    toast(`Tenés ${cantidad} solicitud${cantidad > 1 ? "es" : ""} de devolución al depósito para armar`, { icon: "📦", duration: 7000 });
                }
                ultimoAviso.current = cantidad;
            } catch { /* sin conexión: se reintenta en el próximo ciclo */ }
        };
        consultar();
        const t = setInterval(consultar, 90000);
        window.addEventListener("sobrestock:actualizar", consultar);
        return () => { vivo = false; clearInterval(t); window.removeEventListener("sobrestock:actualizar", consultar); };
    }, [usuario?.rol, sobrestockHabilitado]);

    // 🔧 Links según el rol del usuario
    const getLinks = () => {
        if (usuario?.rol === "admin") {
            return [
                { to: "/admin", label: "Admin", icon: FaUserShield },
                { to: "/admin/credenciales", label: "Credenciales", icon: FaKey }
            ];
        }

        if (usuario?.rol === "compras") {
            return [
                { to: "/buscador", label: "Buscador", icon: FaSearch },
                { to: "/revisar", label: "Carrito", icon: FaShoppingCart },
                { to: "/reposicion/resumen", label: "Resumen", icon: FaClipboardList },
                { to: "/reposicion/convenios", label: "Convenios", icon: FaHandshake },
                { to: "/sobrestock", label: "Devolución de sobrestock", icon: FaBoxOpen }
            ];
        }

        if (usuario?.rol === "sucursal") {
            return [
                { to: "/buscador", label: "Inicio", icon: FaSearch },
                { to: "/revisar", label: "Carrito", icon: FaShoppingCart },
                { to: "/sobrestock", label: "Devolución de sobrestock", icon: FaBoxOpen }
            ];
        }

        if (usuario?.rol === "deposito") {
            return [
                { to: "/deposito", label: "Panel Depósito", icon: FaBoxOpen },
                { to: "/sobrestock", label: "Devolución de sobrestock", icon: FaWarehouse }
            ];
        }

        return [];
    };

    // 🔧 Ruta de inicio según el rol
    const getHomeRoute = () => {
        if (usuario?.rol === "compras") return "/buscador";
        if (usuario?.rol === "admin") return "/admin";
        if (usuario?.rol === "deposito") return "/deposito";
        return "/buscador"; // sucursal por defecto
    };

    // Sobrestock solo si está habilitado (mientras consulta tampoco se muestra, para que no aparezca y desaparezca)
    const links = getLinks().filter((l) => l.to !== "/sobrestock" || sobrestockHabilitado === true);

    const handleSelectSucursal = (codigo) => {
        setSucursalSeleccionada(codigo);
        if (codigo) {
            sessionStorage.setItem("sucursalReponer", codigo);
        } else {
            sessionStorage.removeItem("sucursalReponer");
        }
        setModalSucursalOpen(false);
    };

    const handleOpenModalSucursal = () => {
        setModalSucursalOpen(true);
    };

    const handle_logout = () => {
        try {
            // opcional: invalidar en el back
            // await fetch(`${import.meta.env.VITE_API_URL}/api/auth/logout`, { method: "POST", credentials: "include" });
        } catch { }
        logout();
        navigate("/login");
    };

    return (
        <header className="navbar_header">
            <div className="navbar_wrapper">

                <nav className={`navbar_nav ${open ? "is_open" : ""}`}>
                    <ul className="navbar_links">
                        {links.map(l => (
                            <li key={l.to} className="navbar_item">
                                <NavLink
                                    to={l.to}
                                    title={l.label}
                                    aria-label={l.label}
                                    className={({ isActive }) =>
                                        `navbar_link ${l.icon ? "navbar_icon_link" : ""} ${isActive ? "is_active" : ""}`
                                    }
                                    onClick={() => setOpen(false)}
                                >
                                    {l.icon ? <l.icon className="navbar_icon" aria-hidden="true" /> : l.label}
                                    {l.to === "/sobrestock" && pendientes > 0 && <span className="navbar_badge" aria-label={`${pendientes} pendientes`}>{pendientes}</span>}
                                </NavLink>
                            </li>
                        ))}
                    </ul>

                </nav>
                <NavLink
                    to={getHomeRoute()}
                    className="navbar_brand"
                    title="Ir al inicio"
                    aria-label="Ir al inicio"
                >
                    <img src={logo} alt="Logo" className="navbar_logo" />
                </NavLink>

                <div className="navbar_user">
                    <span className="navbar_usuario">
                        {usuario?.rol === "compras" ? (
                            sucursalSeleccionada ? `Repo: ${sucursalSeleccionada}` : "Modo ZIP masivo"
                        ) : (
                            usuario?.sucursal_codigo ?? usuario?.usuario ?? "Usuario"
                        )}
                    </span>
                    {usuario ? (
                        <>
                            {usuario?.rol === "compras" && (
                                <button
                                    className="usuarios_icon_btn"
                                    onClick={handleOpenModalSucursal}
                                    aria-label="Cambiar sucursal a reponer"
                                    title={sucursalSeleccionada ? `Cambiar sucursal (actual: ${sucursalSeleccionada})` : "Seleccionar sucursal o activar modo ZIP masivo"}
                                    style={{
                                        color: "#cba204",
                                        fontSize: "1.3rem",
                                        border: "1px solid #cba204",
                                    }}
                                >
                                    <FaUsers />
                                </button>
                            )}
                            <button
                                className="carrito_icon_btn"
                                onClick={handle_logout}
                                aria-label="Cerrar sesión"
                                title="Cerrar sesión"
                            >
                                <FaSignOutAlt />
                            </button>
                        </>
                    ) : (
                        <NavLink to="/login" className="btn_primario navbar_btn_login">
                            Iniciar sesión
                        </NavLink>
                    )}
                </div>

            </div>

            <ModalSeleccionSucursal
                isOpen={modalSucursalOpen}
                onSelect={handleSelectSucursal}
                onClose={() => setModalSucursalOpen(false)}
            />
        </header>
    );
}
