import { UserRoundPlus, UsersRound } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { type Personal, solicitar } from "./api";

export default function Usuarios({ manejarError }: { manejarError: (fallo: unknown) => string }) {
  const [cuentas, setCuentas] = useState<Personal[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [errorLista, setErrorLista] = useState("");
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    let vigente = true;
    solicitar<Personal[]>("/api/personal")
      .then((registros) => { if (vigente) setCuentas(registros); })
      .catch((fallo) => { if (vigente) setErrorLista(manejarError(fallo)); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [manejarError]);

  async function crear(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const datos = new FormData(formulario);
    setError("");
    setMensaje("");
    if (datos.get("clave") !== datos.get("confirmacion")) {
      setError("Las contraseñas deben coincidir.");
      return;
    }
    setGuardando(true);
    try {
      const cuenta = await solicitar<Personal>("/api/personal", {
        method: "POST", body: { usuario: datos.get("usuario"), clave: datos.get("clave") },
      });
      setCuentas((actuales) => [...actuales, cuenta].sort((a, b) => a.usuario.localeCompare(b.usuario)));
      formulario.reset();
      setMensaje(`Cuenta creada para ${cuenta.usuario}.`);
    } catch (fallo) {
      setError(manejarError(fallo));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="form-grid users-grid">
      <form className="card" aria-labelledby="crear-usuario" onSubmit={crear}>
        <div className="card-heading">
          <span className="card-icon client-icon"><UserRoundPlus size={22} aria-hidden="true" /></span>
          <h2 id="crear-usuario">Crear cuenta del personal</h2>
        </div>
        <fieldset disabled={cargando || guardando}>
          <label>Usuario
            <input name="usuario" autoComplete="off" minLength={3} maxLength={64}
              pattern={String.raw`[a-z0-9._\-]{3,64}`} required />
            <span className="field-hint">De 3 a 64 caracteres. Usa minúsculas, números, puntos o guiones.</span>
          </label>
          <label>Contraseña inicial
            <input type="password" name="clave" autoComplete="new-password" minLength={12} maxLength={128} required />
            <span className="field-hint">Mínimo 12 caracteres.</span>
          </label>
          <label>Confirma la contraseña
            <input type="password" name="confirmacion" autoComplete="new-password"
              minLength={12} maxLength={128} required />
          </label>
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
        {mensaje && <p className="form-feedback" role="status">{mensaje}</p>}
        <div className="card-footer">
          <button className="button primary" disabled={cargando || guardando}>
            {guardando ? "Guardando…" : "Crear usuario"}
          </button>
        </div>
      </form>

      <section className="card" aria-labelledby="lista-usuarios">
        <div className="card-heading">
          <span className="card-icon pet-icon"><UsersRound size={22} aria-hidden="true" /></span>
          <h2 id="lista-usuarios">Usuarios registrados</h2>
        </div>
        <div className="agenda">
          {cargando && <p role="status">Cargando usuarios…</p>}
          {errorLista && <p className="inline-error" role="alert">{errorLista}</p>}
          {cuentas.length > 0 && (
            <div className="table-scroll">
              <table>
                <thead><tr><th scope="col">Usuario</th><th scope="col">Rol</th></tr></thead>
                <tbody>{cuentas.map((cuenta) => (
                  <tr key={cuenta.usuario}>
                    <td>{cuenta.usuario}</td>
                    <td>{cuenta.rol === "administrador" ? "Administrador" : "Personal"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
