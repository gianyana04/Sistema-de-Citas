import { CalendarDays, CalendarRange, Search } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { type Cita, type DetalleCita, fechaFormulario, formatoFecha, formatoHora, solicitar } from "./api";

type Accion = "reprogramar" | "cancelar" | "eliminar";

function Estado({ cita }: { cita: Cita }) {
  return <span className={`appointment-state ${cita.cancelada ? "cancelled" : ""}`}>
    {cita.cancelada ? "Cancelada" : "Registrada"}
  </span>;
}

export default function Agenda({ buscar, manejarError }: {
  buscar: boolean;
  manejarError: (fallo: unknown) => string;
}) {
  const [citas, setCitas] = useState<Cita[] | null>(null);
  const [detalle, setDetalle] = useState<DetalleCita | null>(null);
  const [tipo, setTipo] = useState<"codigo" | "dni">("codigo");
  const [accion, setAccion] = useState<Accion | null>(null);
  const [cargando, setCargando] = useState(!buscar);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const tituloDetalle = useRef<HTMLHeadingElement>(null);
  const codigoDetalle = detalle?.codigo;

  useEffect(() => {
    if (codigoDetalle) tituloDetalle.current?.focus();
  }, [codigoDetalle]);

  useEffect(() => {
    if (buscar) return;
    let vigente = true;
    solicitar<Cita[]>("/api/citas")
      .then((registros) => { if (vigente) setCitas(registros); })
      .catch((fallo) => { if (vigente) setError(manejarError(fallo)); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [buscar, manejarError]);

  async function consultar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    setDetalle(null);
    setAccion(null);
    setError("");
    setMensaje("");
    setCitas(null);
    setCargando(true);
    try {
      const resultados = await solicitar<DetalleCita[]>("/api/citas/buscar", {
        method: "POST", body: { tipo, valor: datos.get("valor") },
      });
      setCitas(resultados);
      if (resultados.length === 1) setDetalle(resultados[0]);
    } catch (fallo) {
      setError(manejarError(fallo));
    } finally {
      setCargando(false);
    }
  }

  async function verCita(cita: Cita) {
    setError("");
    setMensaje("");
    setAccion(null);
    setDetalle(null);
    setCargando(true);
    try {
      const resultados = await solicitar<DetalleCita[]>("/api/citas/buscar", {
        method: "POST", body: { tipo: "codigo", valor: cita.codigo },
      });
      setDetalle(resultados[0] ?? null);
      if (!resultados.length) {
        setCitas((actuales) => actuales?.filter((registro) => registro.codigo !== cita.codigo) ?? null);
        setError("La cita ya no existe.");
      }
    } catch (fallo) {
      setError(manejarError(fallo));
    } finally {
      setCargando(false);
    }
  }

  async function gestionar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!accion || !detalle || cargando) return;
    const datos = new FormData(evento.currentTarget);
    const ruta = `/api/citas/${detalle.codigo}`;
    setCargando(true);
    setMensaje("");
    setError("");
    try {
      if (accion === "eliminar") {
        await solicitar<void>(ruta, { method: "DELETE" });
        setCitas((actuales) => actuales?.filter((cita) => cita.codigo !== detalle.codigo) ?? null);
        setDetalle(null);
        setMensaje("Cita eliminada.");
      } else {
        const actualizada = accion === "cancelar"
          ? await solicitar<Cita>(`${ruta}/cancelar`, { method: "POST" })
          : await solicitar<Cita>(ruta, { method: "PATCH", body: Object.fromEntries(datos) });
        setDetalle({ ...detalle, ...actualizada });
        setCitas((actuales) => actuales?.map((cita) => cita.codigo === actualizada.codigo ? actualizada : cita)
          .sort((primera, segunda) => (buscar ? -1 : 1) *
            (Date.parse(primera.fecha_hora) - Date.parse(segunda.fecha_hora))) ?? null);
        setMensaje(accion === "cancelar" ? "Cita cancelada. El horario quedó libre." : "Horario actualizado.");
      }
      setAccion(null);
    } catch (fallo) {
      setError(manejarError(fallo));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="management">
      {buscar && (
        <form className="card search-card" aria-label="Buscar cita" onSubmit={consultar}>
          <label>Buscar por
            <select value={tipo} disabled={cargando} onChange={(evento) => {
              setTipo(evento.target.value === "dni" ? "dni" : "codigo");
              setCitas(null);
              setDetalle(null);
              setAccion(null);
              setError("");
              setMensaje("");
            }}>
              <option value="codigo">Código de cita</option>
              <option value="dni">DNI del dueño</option>
            </select>
          </label>
          <label>{tipo === "dni" ? "DNI del dueño" : "Código de cita"}
            <input key={tipo} name="valor" inputMode={tipo === "dni" ? "numeric" : "text"}
              placeholder={tipo === "dni" ? "8 dígitos" : "Pega el código de la cita"}
              pattern={tipo === "dni" ? "[0-9]{8}" : undefined}
              maxLength={tipo === "dni" ? 8 : 36} disabled={cargando} required />
          </label>
          <button className="button primary" disabled={cargando}><Search size={17} aria-hidden="true" /> Buscar</button>
        </form>
      )}

      {cargando && !detalle && <p role="status">Cargando citas…</p>}
      {mensaje && <div className="notice success" role="status">{mensaje}</div>}
      {error && !accion && <div className="notice error-notice" role="alert">{error}</div>}

      {citas && (
        <section className="card agenda" aria-label={buscar ? "Resultados de la búsqueda" : "Citas registradas"}>
          {citas.length === 0 ? (
            <div className="agenda-empty">
              <span className="card-icon client-icon"><CalendarDays size={22} aria-hidden="true" /></span>
              <p>{buscar ? "No se encontraron citas con ese dato." : "Aún no hay citas registradas."}</p>
            </div>
          ) : (
            <div className="table-scroll">
              <table>
                <thead><tr><th scope="col">Fecha y hora</th><th scope="col">Mascota</th>
                  <th scope="col">Cliente</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
                <tbody>
                  {citas.map((cita) => {
                    const fecha = new Date(cita.fecha_hora);
                    return (
                      <tr key={cita.codigo}>
                        <td><time dateTime={cita.fecha_hora}>{formatoFecha.format(fecha)}
                          {" · "}{formatoHora.format(fecha)}</time></td>
                        <td><strong>{cita.mascota_nombre}</strong><span>{cita.mascota_raza}</span></td>
                        <td>{cita.cliente_nombre} {cita.cliente_apellido}</td>
                        <td><Estado cita={cita} /></td>
                        <td><button className="button secondary" type="button" disabled={cargando}
                          onClick={() => verCita(cita)}>Ver y gestionar</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {detalle && (
        <section className="card detail-card" aria-labelledby="titulo-cita">
          <div className="card-heading">
            <span className="card-icon client-icon"><CalendarRange size={22} aria-hidden="true" /></span>
            <div><h2 ref={tituloDetalle} tabIndex={-1} id="titulo-cita">Detalle de la cita</h2>
              <p className="code-line">Código de cita <code>{detalle.codigo}</code></p></div>
            <Estado cita={detalle} />
          </div>
          <div className="details-grid">
            <div>
              <h3>Cliente</h3>
              <dl>
                <dt>Nombre</dt><dd>{detalle.cliente_nombre} {detalle.cliente_apellido}</dd>
                <dt>DNI</dt><dd>{detalle.cliente_dni ?? "Sin registrar"}</dd>
                <dt>Teléfono</dt><dd>{detalle.cliente_telefono}</dd>
                <dt>Correo</dt><dd>{detalle.cliente_correo}</dd>
                <dt>Dirección</dt><dd>{detalle.cliente_direccion}</dd>
              </dl>
            </div>
            <div>
              <h3>Mascota</h3>
              <dl>
                <dt>Nombre</dt><dd>{detalle.mascota_nombre}</dd>
                <dt>Raza</dt><dd>{detalle.mascota_raza}</dd>
                <dt>Edad</dt><dd>{detalle.mascota_edad} {detalle.mascota_edad === 1 ? "año" : "años"}</dd>
                <dt>Fecha y hora</dt><dd>{formatoFecha.format(new Date(detalle.fecha_hora))}
                  {" a las "}{formatoHora.format(new Date(detalle.fecha_hora))}</dd>
              </dl>
            </div>
          </div>

          {accion && (
            <form className="appointment-editor" onSubmit={gestionar} key={`${detalle.codigo}-${accion}`}>
              {accion === "reprogramar" ? (
                <>
                  <h3>Modificar fecha y hora</h3>
                  <div className="field-grid">
                    <label>Fecha<input name="fecha" type="date" disabled={cargando}
                      defaultValue={fechaFormulario.format(new Date(detalle.fecha_hora))} required /></label>
                    <label>Hora<input name="hora" type="time" disabled={cargando}
                      defaultValue={formatoHora.format(new Date(detalle.fecha_hora))} required /></label>
                  </div>
                </>
              ) : (
                <p>{accion === "cancelar"
                  ? "La cita quedará en la agenda como cancelada y su horario estará disponible."
                  : "Se eliminará permanentemente esta cita junto con los datos que registraste en ella."}</p>
              )}
              {error && <p className="inline-error" role="alert">{error}</p>}
              <div className="action-buttons">
                <button className="button secondary" type="button" disabled={cargando}
                  onClick={() => { setAccion(null); setError(""); }}>Volver</button>
                <button className={`button ${accion === "eliminar" ? "danger" : "primary"}`} disabled={cargando}>
                  {cargando ? "Guardando…" : { reprogramar: "Guardar horario",
                    cancelar: "Confirmar cancelación", eliminar: "Eliminar definitivamente" }[accion]}
                </button>
              </div>
            </form>
          )}
          {!accion && (
            <div className="card-footer action-buttons">
              {!detalle.cancelada && (
                <>
                  <button className="button primary" type="button" disabled={cargando}
                    onClick={() => setAccion("reprogramar")}>Modificar fecha y hora</button>
                  <button className="button secondary" type="button" disabled={cargando}
                    onClick={() => setAccion("cancelar")}>Cancelar cita</button>
                </>
              )}
              <button className="button danger-outline" type="button" disabled={cargando}
                onClick={() => setAccion("eliminar")}>Eliminar cita</button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
