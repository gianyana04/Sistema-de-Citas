import os
from datetime import date, datetime, time
from typing import Annotated, Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from psycopg.errors import UniqueViolation
from pydantic import BaseModel, EmailStr, Field, StringConstraints, field_validator

from .auth import personal_actual, router as auth_router
from .db import conectar
from .personal import router as personal_router

LIMA = ZoneInfo("America/Lima")
TextoCorto = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
DNI = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[0-9]{8}$")]
app = FastAPI(title="El Huron azul")
app.include_router(auth_router)
app.include_router(personal_router)
citas = APIRouter(prefix="/api/citas", dependencies=[Depends(personal_actual)])


@app.middleware("http")
async def proteger_api(request: Request, call_next):
    es_api = request.url.path.startswith("/api/")
    origin = request.headers.get("origin")
    permitido = os.environ.get("APP_ORIGIN", "http://127.0.0.1:3000")
    if es_api and request.method in {"POST", "PATCH", "DELETE"} and origin and origin != permitido:
        return JSONResponse({"detail": "Origen de solicitud no permitido."}, status_code=403)
    response = await call_next(request)
    if es_api:
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def responder_error_validacion(request: Request, error: RequestValidationError):
    detalle = [{"loc": item["loc"], "msg": item["msg"]} for item in error.errors()]
    return JSONResponse({"detail": detalle}, status_code=422)


class Cliente(BaseModel):
    nombre: TextoCorto
    apellido: TextoCorto
    dni: DNI | None = None
    telefono: Annotated[
        str,
        StringConstraints(strip_whitespace=True, max_length=25, pattern=r"^\+?[0-9 ().-]+$"),
    ]
    correo: Annotated[EmailStr, Field(max_length=254)]
    direccion: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]

    @field_validator("telefono")
    @classmethod
    def validar_telefono(cls, value: str) -> str:
        if not 7 <= sum(digit.isdigit() for digit in value) <= 15:
            raise ValueError("El teléfono debe tener entre 7 y 15 dígitos.")
        return value


class Mascota(BaseModel):
    nombre: TextoCorto
    raza: TextoCorto
    edad: Annotated[int, Field(strict=True, ge=0, le=32767)]


class Horario(BaseModel):
    fecha: date
    hora: time

    @field_validator("hora")
    @classmethod
    def validar_hora(cls, value: time) -> time:
        if value.tzinfo is not None or value.second or value.microsecond:
            raise ValueError("Usa una hora local en formato HH:MM.")
        return value

    def fecha_hora_futura(self) -> datetime:
        fecha_hora = datetime.combine(self.fecha, self.hora, tzinfo=LIMA)
        if fecha_hora <= datetime.now(LIMA):
            raise HTTPException(status_code=422, detail="Elige una fecha y hora futuras.")
        return fecha_hora


class CitaNueva(Horario):
    cliente: Cliente
    mascota: Mascota


class Cita(BaseModel):
    codigo: UUID
    fecha_hora: datetime
    cancelada: bool
    cliente_nombre: str
    cliente_apellido: str
    mascota_nombre: str
    mascota_raza: str


class DetalleCita(Cita):
    cliente_dni: str | None
    cliente_telefono: str
    cliente_correo: str
    cliente_direccion: str
    mascota_edad: int


class Busqueda(BaseModel):
    tipo: Literal["codigo", "dni"]
    valor: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=36)]


@citas.get("", response_model=list[Cita])
def listar_citas():
    with conectar() as conn:
        return conn.execute(
            """
            SELECT codigo, fecha_hora, cancelada, cliente_nombre, cliente_apellido, mascota_nombre, mascota_raza
            FROM citas ORDER BY fecha_hora, id
            """
        ).fetchall()


@citas.post("/buscar", response_model=list[DetalleCita])
def buscar_citas(busqueda: Busqueda):
    if busqueda.tipo == "dni":
        if len(busqueda.valor) != 8 or not busqueda.valor.isascii() or not busqueda.valor.isdecimal():
            raise HTTPException(status_code=422, detail="Ingresa un DNI de 8 dígitos.")
        consulta, valor = "SELECT * FROM citas WHERE cliente_dni = %s ORDER BY fecha_hora DESC, id", busqueda.valor
    else:
        try:
            valor = UUID(busqueda.valor)
        except ValueError:
            raise HTTPException(status_code=422, detail="Ingresa un código de cita válido.") from None
        consulta = "SELECT * FROM citas WHERE codigo = %s"

    with conectar() as conn:
        return conn.execute(consulta, (valor,)).fetchall()


@citas.post("", response_model=Cita, status_code=201)
def crear_cita(cita: CitaNueva):
    fecha_hora = cita.fecha_hora_futura()
    cliente, mascota = cita.cliente, cita.mascota
    with conectar() as conn:
        registro = conn.execute(
            """
            INSERT INTO citas (
                fecha_hora, cliente_nombre, cliente_apellido, cliente_dni, cliente_telefono,
                cliente_correo, cliente_direccion, mascota_nombre, mascota_raza, mascota_edad
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (fecha_hora) WHERE NOT cancelada DO NOTHING
            RETURNING *
            """,
            (
                fecha_hora, cliente.nombre, cliente.apellido, cliente.dni, cliente.telefono,
                cliente.correo, cliente.direccion, mascota.nombre, mascota.raza, mascota.edad,
            ),
        ).fetchone()
        if registro is None:
            raise HTTPException(status_code=409, detail="Ya hay una cita en ese horario.")
    return registro


@citas.patch("/{codigo}", response_model=Cita)
def reprogramar_cita(codigo: UUID, horario: Horario):
    fecha_hora = horario.fecha_hora_futura()
    try:
        with conectar() as conn:
            registro = conn.execute("SELECT cancelada FROM citas WHERE codigo = %s FOR UPDATE", (codigo,)).fetchone()
            if registro is None:
                raise HTTPException(status_code=404, detail="La cita ya no existe.")
            if registro["cancelada"]:
                raise HTTPException(status_code=409, detail="La cita está cancelada.")
            return conn.execute(
                "UPDATE citas SET fecha_hora = %s WHERE codigo = %s RETURNING *", (fecha_hora, codigo)
            ).fetchone()
    except UniqueViolation:
        raise HTTPException(status_code=409, detail="Ya hay una cita en ese horario.") from None


@citas.post("/{codigo}/cancelar", response_model=Cita)
def cancelar_cita(codigo: UUID):
    with conectar() as conn:
        registro = conn.execute(
            "UPDATE citas SET cancelada = TRUE WHERE codigo = %s RETURNING *", (codigo,)
        ).fetchone()
        if registro is None:
            raise HTTPException(status_code=404, detail="La cita ya no existe.")
        return registro


@citas.delete("/{codigo}", status_code=204)
def eliminar_cita(codigo: UUID):
    with conectar() as conn:
        conn.execute("DELETE FROM citas WHERE codigo = %s", (codigo,))


app.include_router(citas)
