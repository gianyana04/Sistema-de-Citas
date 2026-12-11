# El Huron azul

Sistema local para el personal de la veterinaria. Permite registrar citas, buscarlas por su código único o por el DNI del dueño, consultar los datos del cliente y de la mascota y gestionar el horario desde la agenda.

## Requisitos

- Git.
- Python 3.12 o superior con `venv` y `pip`.
- Node.js 22 o superior y npm.
- Docker con Docker Compose.

Los comandos se ejecutan desde la raíz del proyecto, salvo donde se indica.

## Instalación y arranque

1. Copia la configuración local y levanta PostgreSQL. Si ya tienes un archivo `.env`, conserva sus valores.

   ```bash
   cp -n .env.example .env
   docker compose up -d --wait db
   ```

   PostgreSQL aplica automáticamente el esquema y las migraciones al crear el volumen. Si ya tenías la versión anterior, aplica la sección **Actualizar una base existente** antes de crear la cuenta.

2. Crea el entorno de Python e instala las dependencias.

   ```bash
   python3 -m venv .venv
   .venv/bin/python -m pip install -r backend/requirements.txt
   ```

3. Crea la primera cuenta administradora. El comando solicita una contraseña de al menos 12 caracteres sin mostrarla en pantalla. Después podrás crear cuentas del personal desde el sistema.

   ```bash
   .venv/bin/python -m backend.crear_personal admin --admin
   ```

4. Arranca el backend y deja abierta la terminal.

   ```bash
   .venv/bin/python -m uvicorn backend.main:app --env-file .env --host 127.0.0.1 --port 8000
   ```

5. En otra terminal, instala y arranca Next.js.

   ```bash
   cd frontend
   npm ci
   npm run dev
   ```

6. Abre [el sistema local](http://127.0.0.1:3000) e inicia sesión con el usuario creado. Si cambias la dirección con la que abres el frontend, actualiza `APP_ORIGIN` en `.env` y reinicia el backend.

Para probar una compilación de producción en local, ejecuta `npm run build` y luego `npm start` desde `frontend/`. Mantén PostgreSQL y el backend en ejecución. Para detener el entorno, usa `Ctrl+C` en las dos terminales y ejecuta `docker compose down` desde la raíz. El volumen conserva las citas y las cuentas.

## Actualizar una base existente

Detén el backend anterior y aplica las migraciones en orden al volumen que ya usabas. Puedes volver a ejecutar los comandos si tu base ya está actualizada.

```bash
docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < backend/migrations/02-personal-y-citas.sql
docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < backend/migrations/03-roles-personal.sql
```

Las citas existentes conservan sus datos y reciben su propio código. Si el registro se creó antes de incorporar el DNI, el detalle muestra **Sin registrar** y la cita puede buscarse por código.

## Administración de usuarios

Inicia sesión con la cuenta administradora y abre **Usuarios**. El formulario permite crear cuentas del personal con un nombre de usuario único y una contraseña inicial. El personal puede cambiar su contraseña desde **Contraseña** después de iniciar sesión.

Las cuentas que existían antes de agregar los roles conservan su acceso a las citas como **Personal**. Puedes usar el comando del paso 3 con un nombre nuevo para crear una cuenta administradora adicional. Omite `--admin` para crear una cuenta del personal desde la terminal.

## Uso con una cuenta del personal

- **Crear cita.** Completa los formularios del cliente y la mascota. El DNI es opcional. Si lo ingresas, debe tener ocho dígitos y se conservan los ceros iniciales. Al guardar una cita futura, la confirmación muestra su código único.
- **Buscar cita.** Usa el código para consultar una cita o el DNI para listar las citas asociadas al dueño. Abre el detalle para consultar la cita, el contacto del cliente y los datos de la mascota.
- **Agenda.** Pulsa **Ver y gestionar**. Puedes cambiar la fecha y hora, cancelar la cita o eliminarla definitivamente. Cancelar conserva la cita como historial y libera el horario. Eliminar borra el registro y sus datos asociados. La fecha y hora se ingresan y consultan en la zona horaria de Lima.
- **Contraseña.** Ingresa tu contraseña actual y confirma la nueva. La sesión actual se renueva y las demás sesiones de esa cuenta se cierran.

## Cómo se creó el proyecto

1. Se inicializó el repositorio con `git init -b main`. `.gitignore` excluye las credenciales locales, los entornos y las compilaciones.
2. Se configuró PostgreSQL 17 en `compose.yaml`. El esquema base está en `backend/schema.sql`. La [migración de gestión y acceso](backend/migrations/02-personal-y-citas.sql) genera los códigos únicos, agrega DNI, cuentas y sesiones y evita reservas simultáneas mediante un índice único para las citas activas. [Documentación de índices parciales de PostgreSQL](https://www.postgresql.org/docs/17/indexes-partial.html).
3. Se implementó la API en `backend/main.py` y la autenticación en `backend/auth.py`. Las contraseñas se guardan como hashes Argon2id. PostgreSQL guarda el hash del token de sesión y su vencimiento. El navegador recibe el token en una cookie de sesión con `HttpOnly` y `SameSite=Strict`. [Guía de almacenamiento de contraseñas de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
4. Se creó el frontend en `frontend/` con Next.js App Router y TypeScript. Next.js reenvía las solicitudes de `/api/` a Python en el puerto 8000 desde el mismo origen que usa el navegador.

| Dependencia | Uso |
| --- | --- |
| FastAPI y Uvicorn | API HTTP y servidor ASGI de Python. |
| Pydantic y email-validator | Validación de formularios y correo electrónico. |
| Psycopg 3 con binarios | Conexión y consultas a PostgreSQL. |
| Argon2-cffi | Generación y verificación de hashes de contraseñas. |
| python-dotenv | Carga de la configuración local. |
| tzdata | Datos de zonas horarias para `America/Lima`. |
| Next.js, React y React DOM | Interfaz y reenvío de solicitudes. |
| TypeScript y paquetes de tipos | Tipado y verificación de la compilación. |
| Lucide React y Manrope | Iconos y tipografía local de la interfaz. |

Las dependencias directas de Python están fijadas en `backend/requirements.txt`. Las de Node se declaran en `frontend/package.json` y sus versiones resueltas se guardan en `frontend/package-lock.json`.

## API

| Método | Ruta | Uso |
| --- | --- | --- |
| POST | `/api/auth/login` | Inicia sesión para el personal. |
| GET | `/api/auth/sesion` | Consulta la sesión actual. |
| POST | `/api/auth/clave` | Cambia la contraseña de la cuenta conectada. |
| POST | `/api/auth/salir` | Revoca la sesión actual. |
| GET | `/api/personal` | Lista usuarios y roles para el administrador. |
| POST | `/api/personal` | Crea una cuenta del personal. Requiere el rol administrador. |
| GET | `/api/citas` | Lista las citas. |
| POST | `/api/citas` | Crea una cita con un código único. |
| POST | `/api/citas/buscar` | Busca por código o DNI. |
| PATCH | `/api/citas/{codigo}` | Cambia fecha y hora. |
| POST | `/api/citas/{codigo}/cancelar` | Cancela la cita y libera su horario. |
| DELETE | `/api/citas/{codigo}` | Elimina la cita. |

Todas las rutas de citas requieren una sesión vigente. La [documentación interactiva de FastAPI](http://127.0.0.1:8000/docs) describe los parámetros. El entorno de este README usa HTTP local y escucha en `127.0.0.1`.
