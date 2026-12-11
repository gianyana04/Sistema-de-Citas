export type Cita = {
  codigo: string;
  fecha_hora: string;
  cancelada: boolean;
  cliente_nombre: string;
  cliente_apellido: string;
  mascota_nombre: string;
  mascota_raza: string;
};

export type DetalleCita = Cita & {
  cliente_dni: string | null;
  cliente_telefono: string;
  cliente_correo: string;
  cliente_direccion: string;
  mascota_edad: number;
};

export type Personal = { usuario: string; rol: "personal" | "administrador" };

const zonaHoraria = "America/Lima";
export const formatoFecha = new Intl.DateTimeFormat("es-PE", {
  timeZone: zonaHoraria, day: "numeric", month: "long", year: "numeric",
});
export const formatoHora = new Intl.DateTimeFormat("es-PE", {
  timeZone: zonaHoraria, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
export const fechaFormulario = new Intl.DateTimeFormat("sv-SE", {
  timeZone: zonaHoraria, year: "numeric", month: "2-digit", day: "2-digit",
});

const etiquetas: Record<string, string> = {
  "cliente.nombre": "nombre del cliente", "cliente.apellido": "apellido",
  "cliente.dni": "DNI", "cliente.telefono": "teléfono", "cliente.correo": "correo",
  "cliente.direccion": "dirección", "mascota.nombre": "nombre de la mascota",
  "mascota.raza": "raza", "mascota.edad": "edad", fecha: "fecha", hora: "hora",
  usuario: "usuario", clave: "contraseña", actual: "contraseña actual", nueva: "nueva contraseña",
};

export class ErrorApi extends Error {
  constructor(readonly estado: number, mensaje: string) {
    super(mensaje);
  }
}

export function mensajeError(fallo: unknown) {
  if (fallo instanceof ErrorApi) return fallo.message;
  return "No se pudo conectar con el sistema. Inténtalo de nuevo.";
}

export async function solicitar<T>(ruta: string, opciones: { method?: string; body?: object } = {}): Promise<T> {
  const respuesta = await fetch(ruta, {
    method: opciones.method,
    body: JSON.stringify(opciones.body),
    headers: opciones.body ? { "Content-Type": "application/json" } : undefined,
    cache: "no-store",
  });
  if (respuesta.ok) {
    if (respuesta.status === 204) return undefined as T;
    return respuesta.json();
  }

  const datos = await respuesta.json().catch(() => null);
  if (typeof datos?.detail === "string") throw new ErrorApi(respuesta.status, datos.detail);
  if (Array.isArray(datos?.detail)) {
    const campos = datos.detail
      .map((error: { loc: string[] }) => etiquetas[error.loc.slice(1).join(".")])
      .filter(Boolean);
    if (campos.length) throw new ErrorApi(respuesta.status, `Revisa los siguientes campos: ${campos.join(", ")}.`);
  }
  throw new ErrorApi(respuesta.status, "No se pudo completar la operación. Inténtalo de nuevo.");
}
