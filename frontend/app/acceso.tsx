import { KeyRound, LockKeyhole, PawPrint } from "lucide-react";
import { type FormEvent, useState } from "react";
import { type Personal, mensajeError, solicitar } from "./api";

export function Acceso({ entrar }: { entrar: (cuenta: Personal) => void }) {
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function autenticar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    setError("");
    setOcupado(true);
    try {
      entrar(await solicitar<Personal>("/api/auth/login", { method: "POST", body: Object.fromEntries(datos) }));
    } catch (fallo) {
      setError(mensajeError(fallo));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <main className="access-screen">
      <div className="brand access-brand">
        <span className="brand-mark"><PawPrint size={21} aria-hidden="true" /></span> El Huron azul
      </div>
      <form className="card access-card" onSubmit={autenticar}>
        <span className="card-icon client-icon"><LockKeyhole size={23} aria-hidden="true" /></span>
        <h1>Iniciar sesión</h1>
        <p>Acceso para el personal de la veterinaria.</p>
        <fieldset disabled={ocupado}>
          <label>Usuario<input name="usuario" autoComplete="username" maxLength={64} required /></label>
          <label>Contraseña
            <input name="clave" type="password" autoComplete="current-password" maxLength={128} required />
          </label>
        </fieldset>
        {error && <p className="inline-error" role="alert">{error}</p>}
        <button className="button primary" disabled={ocupado}>
          {ocupado ? "Ingresando…" : "Iniciar sesión"}
        </button>
      </form>
    </main>
  );
}

export function CambiarClave({ usuario, manejarError }: {
  usuario: string;
  manejarError: (fallo: unknown) => string;
}) {
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function actualizar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const datos = new FormData(formulario);
    setMensaje("");
    setError("");
    if (datos.get("nueva") !== datos.get("confirmacion")) {
      setError("Las contraseñas nuevas deben coincidir.");
      return;
    }
    setOcupado(true);
    try {
      await solicitar<void>("/api/auth/clave", {
        method: "POST",
        body: { actual: datos.get("actual"), nueva: datos.get("nueva") },
      });
      formulario.reset();
      setMensaje("Contraseña actualizada. Las otras sesiones de tu cuenta se cerraron.");
    } catch (fallo) {
      setError(manejarError(fallo));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form className="card account-card" onSubmit={actualizar}>
      <div className="card-heading">
        <span className="card-icon client-icon"><KeyRound size={22} aria-hidden="true" /></span>
        <h2>{usuario}</h2>
      </div>
      <fieldset disabled={ocupado}>
        <label>Contraseña actual
          <input name="actual" type="password" autoComplete="current-password" maxLength={128} required />
        </label>
        <label>Nueva contraseña
          <input name="nueva" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
          <span className="field-hint">Mínimo 12 caracteres.</span>
        </label>
        <label>Confirma la nueva contraseña
          <input name="confirmacion" type="password" autoComplete="new-password"
            minLength={12} maxLength={128} required />
        </label>
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      {mensaje && <p className="form-feedback" role="status">{mensaje}</p>}
      <div className="card-footer">
        <button className="button primary" disabled={ocupado}>{ocupado ? "Guardando…" : "Cambiar contraseña"}</button>
      </div>
    </form>
  );
}
