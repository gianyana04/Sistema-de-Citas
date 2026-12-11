from fastapi import APIRouter, Depends, HTTPException
from psycopg.errors import UniqueViolation
from pydantic import BaseModel, ConfigDict

from .auth import ClaveNueva, Cuenta, CuentaResumen, Usuario, registrar_cuenta
from .db import conectar


def solo_administrador(cuenta: Cuenta):
    if cuenta.rol != "administrador":
        raise HTTPException(status_code=403, detail="Esta opción requiere una cuenta administradora.")


router = APIRouter(prefix="/api/personal", dependencies=[Depends(solo_administrador)])


class AltaPersonal(BaseModel):
    model_config = ConfigDict(extra="forbid")

    usuario: Usuario
    clave: ClaveNueva


@router.get("", response_model=list[CuentaResumen])
def listar_personal():
    with conectar() as conn:
        return conn.execute("SELECT usuario, rol FROM personal ORDER BY usuario").fetchall()


@router.post("", response_model=CuentaResumen, status_code=201)
def crear_personal(datos: AltaPersonal):
    try:
        return registrar_cuenta(datos.usuario, datos.clave)
    except UniqueViolation:
        raise HTTPException(status_code=409, detail="Ese nombre de usuario ya existe.") from None
