from argparse import ArgumentParser
from getpass import getpass
from pathlib import Path

from dotenv import load_dotenv
from psycopg.errors import UniqueViolation
from pydantic import TypeAdapter, ValidationError

from .auth import ClaveNueva, Usuario, registrar_cuenta


def main():
    parser = ArgumentParser(description="Crea una cuenta para el personal de El Huron azul.")
    parser.add_argument("usuario")
    parser.add_argument("--admin", action="store_true", help="Crea una cuenta administradora.")
    args = parser.parse_args()
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")

    try:
        usuario = TypeAdapter(Usuario).validate_python(args.usuario)
    except ValidationError:
        parser.error("Usa entre 3 y 64 letras sin tildes, números, puntos, guiones o guiones bajos.")
    clave = getpass("Contraseña (mínimo 12 caracteres): ")
    try:
        TypeAdapter(ClaveNueva).validate_python(clave)
    except ValidationError:
        parser.error("La contraseña debe tener entre 12 y 128 caracteres.")
    if clave != getpass("Repite la contraseña: "):
        parser.error("Las contraseñas no coinciden.")

    try:
        cuenta = registrar_cuenta(usuario, clave, "administrador" if args.admin else "personal")
    except UniqueViolation:
        parser.error("Ese nombre de usuario ya existe.")
    print(f"Cuenta creada para {cuenta.usuario} ({cuenta.rol}).")


if __name__ == "__main__":
    main()
