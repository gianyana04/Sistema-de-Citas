import { ArrowRight, CalendarDays, CalendarPlus, CheckCircle2, PawPrint, UserRound } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import { type Cita, formatoFecha, formatoHora, solicitar } from "./api";

export default function Registro({ manejarError }: { manejarError: (fallo: unknown) => string }) {
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [citaGuardada, setCitaGuardada] = useState<Cita | null>(null);
  const clienteRef = useRef<HTMLFormElement>(null);
  const nombreMascotaRef = useRef<HTMLInputElement>(null);
  const envioEnCurso = useRef(false);

  function continuar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    nombreMascotaRef.current?.focus();
  }

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const formularioCliente = clienteRef.current;
    if (!formularioCliente?.reportValidity() || envioEnCurso.current) return;

    const formularioMascota = evento.currentTarget;
    const cliente = new FormData(formularioCliente);
    const mascota = new FormData(formularioMascota);
    envioEnCurso.current = true;
    setGuardando(true);
    setError("");
    setCitaGuardada(null);

    try {
      const cita = await solicitar<Cita>("/api/citas", {
        method: "POST",
        body: {
          cliente: { ...Object.fromEntries(cliente), dni: cliente.get("dni") || null },
          mascota: {
            nombre: mascota.get("nombre"),
            raza: mascota.get("raza"),
            edad: Number(mascota.get("edad")),
          },
          fecha: mascota.get("fecha"),
          hora: mascota.get("hora"),
        },
      });
      setCitaGuardada(cita);
      formularioCliente.reset();
      formularioMascota.reset();
    } catch (fallo) {
      setError(manejarError(fallo));
    } finally {
      envioEnCurso.current = false;
      setGuardando(false);
    }
  }

  return (
    <section aria-label="Registro de cita">
    {citaGuardada && (
      <div className="notice success" role="status">
        <CheckCircle2 size={21} aria-hidden="true" />
        <div>
          <strong>Cita registrada</strong>
          <p>{citaGuardada.mascota_nombre} · {formatoFecha.format(new Date(citaGuardada.fecha_hora))}
            {" a las "}{formatoHora.format(new Date(citaGuardada.fecha_hora))}</p>
          <p className="code-line">Código de cita <code>{citaGuardada.codigo}</code></p>
        </div>
      </div>
    )}

    <div className="form-grid">
      <form ref={clienteRef} className="card" aria-labelledby="titulo-cliente" onSubmit={continuar}>
        <div className="card-heading">
          <span className="card-icon client-icon"><UserRound size={22} aria-hidden="true" /></span>
          <h2 id="titulo-cliente">Datos del cliente</h2>
        </div>
        <fieldset disabled={guardando}>
          <div className="field-grid">
            <label>Nombre
              <input name="nombre" autoComplete="given-name" placeholder="Ej. Andrea"
                maxLength={80} required />
            </label>
            <label>Apellido
              <input name="apellido" autoComplete="family-name" placeholder="Ej. Salazar"
                maxLength={80} required />
            </label>
          </div>
          <label>DNI del dueño (opcional)
            <input name="dni" inputMode="numeric" pattern="[0-9]{8}" maxLength={8}
              placeholder="8 dígitos" />
          </label>
          <label>Número de teléfono
            <input name="telefono" type="tel" autoComplete="tel" placeholder="Ej. +51 987 654 321"
              pattern={String.raw`\+?(?:[ .\(\)\-]*[0-9]){7,15}[ .\(\)\-]*`}
              title="Ingresa entre 7 y 15 dígitos. Puedes usar espacios, guiones y paréntesis."
              maxLength={25} required />
          </label>
          <label>Correo electrónico
            <input name="correo" type="email" autoComplete="email" placeholder="nombre@correo.com"
              maxLength={254} required />
          </label>
          <label>Dirección
            <input name="direccion" autoComplete="street-address" placeholder="Ej. Av. Los Olivos 145"
              maxLength={200} required />
          </label>
        </fieldset>
        <div className="card-footer">
          <button className="button secondary" type="submit" disabled={guardando}>
            Continuar a mascota <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
      </form>

      <form className="card" aria-labelledby="titulo-mascota" onSubmit={guardar}>
        <div className="card-heading">
          <span className="card-icon pet-icon"><PawPrint size={22} aria-hidden="true" /></span>
          <h2 id="titulo-mascota">Datos de la mascota</h2>
        </div>
        <fieldset disabled={guardando}>
          <label>Nombre de la mascota
            <input ref={nombreMascotaRef} name="nombre" placeholder="Ej. Luna" maxLength={80} required />
          </label>
          <div className="field-grid">
            <label>Raza
              <input name="raza" placeholder="Ej. Mestiza" maxLength={80} required />
            </label>
            <label>Edad (años)
              <input name="edad" type="number" min={0} max={32767} step={1} placeholder="Ej. 3" required />
            </label>
          </div>

          <h3 className="schedule-heading"><CalendarDays size={18} aria-hidden="true" /> Fecha y hora de la cita</h3>
          <div className="field-grid">
            <label>Fecha<input name="fecha" type="date" required /></label>
            <label>Hora<input name="hora" type="time" required /></label>
          </div>
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="card-footer">
          <button className="button primary" type="submit" disabled={guardando}>
            <CalendarPlus size={18} aria-hidden="true" />
            {guardando ? "Guardando…" : "Registrar cita"}
          </button>
        </div>
      </form>
    </div>
    </section>
  );
}
