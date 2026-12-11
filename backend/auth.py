import os
from hashlib import sha256
from secrets import token_urlsafe
from typing import Annotated, Literal

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from pydantic import BaseModel, StringConstraints

from .db import conectar

router = APIRouter(prefix="/api/auth")
COOKIE = "huron_sesion"
DURACION = 8 * 60 * 60
hasher = PasswordHasher()
HASH_FICTICIO = hasher.hash(token_urlsafe(32))
Usuario = Annotated[
    str,
    StringConstraints(strip_whitespace=True, to_lower=True, pattern=r"^[a-z0-9._-]{3,64}$"),
]
Rol = Literal["personal", "administrador"]
Clave = Annotated[str, StringConstraints(min_length=1, max_length=128)]
ClaveNueva = Annotated[str, StringConstraints(min_length=12, max_length=128)]


class Credenciales(BaseModel):
    usuario: Usuario
    clave: Clave


class CambioClave(BaseModel):
    actual: Clave
    nueva: ClaveNueva


class CuentaResumen(BaseModel):
    usuario: str
    rol: Rol


class Personal(CuentaResumen):
    id: int


def registrar_cuenta(usuario: str, clave: str, rol: Rol = "personal") -> CuentaResumen:
    clave_hash = hasher.hash(clave)
    with conectar() as conn:
        registro = conn.execute(
            "INSERT INTO personal (usuario, clave_hash, rol) VALUES (%s, %s, %s) RETURNING usuario, rol",
            (usuario, clave_hash, rol),
        ).fetchone()
    return CuentaResumen.model_validate(registro)


def verificar_clave(clave_hash: str, clave: str) -> bool:
    try:
        return hasher.verify(clave_hash, clave)
    except VerifyMismatchError:
        return False


def hash_token(token: str) -> bytes:
    return sha256(token.encode()).digest()


def crear_sesion(conn, personal_id: int) -> str:
    token = token_urlsafe(32)
    conn.execute("DELETE FROM sesiones WHERE expira_en <= now()")
    conn.execute(
        """
        INSERT INTO sesiones (token_hash, personal_id, expira_en)
        VALUES (%s, %s, now() + make_interval(secs => %s))
        """,
        (hash_token(token), personal_id, DURACION),
    )
    return token


def escribir_cookie(response: Response, token: str):
    response.set_cookie(
        COOKIE,
        token,
        max_age=DURACION,
        httponly=True,
        secure=os.environ.get("APP_ORIGIN", "").startswith("https://"),
        samesite="strict",
    )


Token = Annotated[str | None, Cookie(alias=COOKIE)]


def personal_actual(token: Token = None) -> Personal:
    if token:
        with conectar() as conn:
            cuenta = conn.execute(
                """
                SELECT personal.id, personal.usuario, personal.rol FROM sesiones
                JOIN personal ON personal.id = sesiones.personal_id
                WHERE token_hash = %s AND expira_en > now()
                """,
                (hash_token(token),),
            ).fetchone()
        if cuenta:
            return Personal.model_validate(cuenta)
    raise HTTPException(status_code=401, detail="Inicia sesión para continuar.")


Cuenta = Annotated[Personal, Depends(personal_actual)]


@router.get("/sesion", response_model=Personal)
def sesion(cuenta: Cuenta):
    return cuenta


@router.post("/login", response_model=Personal)
def iniciar_sesion(datos: Credenciales, response: Response):
    with conectar() as conn:
        cuenta = conn.execute(
            "SELECT id, usuario, rol, clave_hash FROM personal WHERE usuario = %s FOR UPDATE",
            (datos.usuario,),
        ).fetchone()
        coincide = verificar_clave(cuenta["clave_hash"] if cuenta else HASH_FICTICIO, datos.clave)
        if not coincide or cuenta is None:
            raise HTTPException(status_code=401, detail="Usuario o contraseña incorrectos.")
        token = crear_sesion(conn, cuenta["id"])
    escribir_cookie(response, token)
    return cuenta


@router.post("/salir", status_code=204)
def cerrar_sesion(response: Response, token: Token = None):
    if token:
        with conectar() as conn:
            conn.execute("DELETE FROM sesiones WHERE token_hash = %s", (hash_token(token),))
    response.delete_cookie(COOKIE, httponly=True, samesite="strict")


@router.post("/clave", status_code=204)
def cambiar_clave(datos: CambioClave, cuenta: Cuenta, response: Response, token: Token = None):
    with conectar() as conn:
        credencial = conn.execute(
            "SELECT clave_hash FROM personal WHERE id = %s FOR UPDATE", (cuenta.id,)
        ).fetchone()
        sesion_vigente = conn.execute(
            "SELECT 1 FROM sesiones WHERE token_hash = %s AND personal_id = %s AND expira_en > now()",
            (hash_token(token or ""), cuenta.id),
        ).fetchone()
        if not sesion_vigente or not credencial:
            raise HTTPException(status_code=401, detail="Inicia sesión para continuar.")
        if not verificar_clave(credencial["clave_hash"], datos.actual):
            raise HTTPException(status_code=400, detail="La contraseña actual es incorrecta.")
        if datos.nueva == datos.actual:
            raise HTTPException(status_code=422, detail="Elige una contraseña diferente a la actual.")
        conn.execute("UPDATE personal SET clave_hash = %s WHERE id = %s", (hasher.hash(datos.nueva), cuenta.id))
        conn.execute("DELETE FROM sesiones WHERE personal_id = %s", (cuenta.id,))
        nuevo_token = crear_sesion(conn, cuenta.id)
    escribir_cookie(response, nuevo_token)
