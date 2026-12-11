"use client";

import { CalendarDays, CalendarPlus, Clock3, KeyRound, LogOut, PawPrint, Search, UsersRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Acceso, CambiarClave } from "./acceso";
import Agenda from "./agenda";
import { ErrorApi, type Personal, mensajeError, solicitar } from "./api";
import Registro from "./registro";
import Usuarios from "./usuarios";

const vistas = {
  agenda: { titulo: "Agenda de citas", descripcion: "Consulta y gestiona las visitas registradas.",
    etiqueta: "Agenda", icono: CalendarDays },
  registro: { titulo: "Registrar una cita", descripcion: "Completa los datos del cliente y de su mascota.",
    etiqueta: "Crear cita", icono: CalendarPlus },
  buscar: { titulo: "Buscar cita", descripcion: "Consulta la cita y los datos del cliente y su mascota.",
    etiqueta: "Buscar cita", icono: Search },
  usuarios: { titulo: "Administrar usuarios", descripcion: "Crea cuentas para el personal de la veterinaria.",
    etiqueta: "Usuarios", icono: UsersRound },
  clave: { titulo: "Cambiar contraseña", descripcion: "Actualiza la contraseña de tu cuenta.",
    etiqueta: "Contraseña", icono: KeyRound },
};

type Vista = keyof typeof vistas;

export default function Inicio() {
  const [cuenta, setCuenta] = useState<Personal | null | undefined>(undefined);
  const [vista, setVista] = useState<Vista>("agenda");
  const [saliendo, setSaliendo] = useState(false);
  const [errorSesion, setErrorSesion] = useState("");

  const manejarError = useCallback((fallo: unknown) => {
    if (fallo instanceof ErrorApi && fallo.estado === 401) setCuenta(null);
    return mensajeError(fallo);
  }, []);

  useEffect(() => {
    let vigente = true;
    solicitar<Personal>("/api/auth/sesion")
      .then((personal) => { if (vigente) setCuenta(personal); })
      .catch(() => { if (vigente) setCuenta(null); });
    return () => { vigente = false; };
  }, []);

  async function salir() {
    setSaliendo(true);
    setErrorSesion("");
    try {
      await solicitar<void>("/api/auth/salir", { method: "POST" });
      setCuenta(null);
    } catch (fallo) {
      setErrorSesion(manejarError(fallo));
    } finally {
      setSaliendo(false);
    }
  }

  if (cuenta === undefined) return <main className="access-screen"><p role="status">Comprobando sesión…</p></main>;
  if (!cuenta) return <Acceso entrar={(personal) => { setVista("agenda"); setCuenta(personal); }} />;

  const puedeAdministrar = cuenta.rol === "administrador";
  const opciones = (Object.keys(vistas) as Vista[]).filter((opcion) => opcion !== "usuarios" || puedeAdministrar);

  return (
    <>
      <header className="site-header">
        <div className="header-inner staff-header">
          <div className="brand">
            <span className="brand-mark"><PawPrint size={21} aria-hidden="true" /></span>
            <span>El Huron azul</span>
          </div>
          <nav aria-label="Navegación principal">
            {opciones.map((opcion) => {
              const { icono: Icono, etiqueta } = vistas[opcion];
              return <button key={opcion} type="button" aria-current={vista === opcion ? "page" : undefined}
                onClick={() => setVista(opcion)}><Icono size={17} aria-hidden="true" /> {etiqueta}</button>;
            })}
            <button type="button" disabled={saliendo} onClick={salir}>
              <LogOut size={17} aria-hidden="true" /> Salir
            </button>
          </nav>
        </div>
      </header>
      <main className="workspace">
        <div className="intro">
          <div><h1>{vistas[vista].titulo}</h1><p>{vistas[vista].descripcion}</p></div>
          {vista !== "clave" && vista !== "usuarios" && <div className="timezone"><Clock3 size={16} aria-hidden="true" /> Hora de Lima</div>}
        </div>
        {errorSesion && <div role="alert" className="notice error-notice">{errorSesion}</div>}
        {vista === "registro" && <Registro manejarError={manejarError} />}
        {vista === "usuarios" && puedeAdministrar && <Usuarios manejarError={manejarError} />}
        {vista === "clave" && <CambiarClave usuario={cuenta.usuario} manejarError={manejarError} />}
        {(vista === "agenda" || vista === "buscar") &&
          <Agenda key={vista} buscar={vista === "buscar"} manejarError={manejarError} />}
      </main>
    </>
  );
}
