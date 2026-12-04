# AppCenar

Aplicación web para el control de pedidos de delivery a comercios, construida con **Node.js + Express** bajo una arquitectura **MVC** (con capa de *services* para la lógica de negocio). Proyecto final de ITLA.

## Roles

| Rol | Qué puede hacer |
|---|---|
| **Cliente** | Explorar comercios por tipo, buscar, marcar favoritos, armar un pedido, elegir dirección, ver sus pedidos, gestionar perfil y direcciones |
| **Comercio** | Ver pedidos recibidos, asignar delivery, gestionar perfil, categorías y productos |
| **Delivery** | Ver pedidos asignados, completar entregas, gestionar perfil |
| **Administrador** | Dashboard, activar/inactivar usuarios, configurar el ITBIS, gestionar administradores y tipos de comercio |

## Tecnologías

- Node.js, Express, Mongoose (MongoDB)
- Handlebars (`hbs`) con `layout.hbs` como plantilla base
- Bootstrap 5 + CSS propio (`public/css/styles.css`)
- `express-session` + `connect-mongo` (sesiones guardadas en MongoDB)
- `express-validator` (validaciones del lado del servidor)
- Multer (subida de imágenes), Nodemailer (correos)
- `dotenv` + `cross-env` (entornos `development` y `qa`)
- `bcryptjs` (contraseñas encriptadas)

## Requisitos previos

- Node.js 18 o superior
- MongoDB corriendo en local (`mongodb://127.0.0.1:27017`) o una cadena de MongoDB Atlas
- Una cuenta de Gmail con **contraseña de aplicación** (requiere verificación en dos pasos) para enviar correos

## Instalación

```bash
git clone <url-del-repositorio>
cd appcenar
npm install
```

## Variables de entorno

Crea dos archivos en la raíz del proyecto. Cada entorno usa una **base de datos distinta**.

`.env.development`

```
PORT=3000
MONGO_URI=mongodb://127.0.0.1:27017/appcenar_dev
SESSION_SECRET=cambia_esto_dev
APP_URL=http://localhost:3000
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=tucorreo@gmail.com
EMAIL_PASS=tu_contraseña_de_aplicacion
```

`.env.qa`

```
PORT=3001
MONGO_URI=mongodb://127.0.0.1:27017/appcenar_qa
SESSION_SECRET=cambia_esto_qa
APP_URL=http://localhost:3001
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=tucorreo@gmail.com
EMAIL_PASS=tu_contraseña_de_aplicacion
```

| Variable | Descripción |
|---|---|
| `PORT` | Puerto del servidor |
| `MONGO_URI` | Cadena de conexión a MongoDB |
| `SESSION_SECRET` | Secreto para firmar la cookie de sesión |
| `APP_URL` | URL base usada en los enlaces de los correos (activación y reset) |
| `EMAIL_*` | Credenciales SMTP. `EMAIL_PASS` es la contraseña de aplicación de Google, sin espacios |

> Los archivos `.env.*` están en `.gitignore`. Nunca subas credenciales reales al repositorio.

## Scripts

| Comando | Descripción |
|---|---|
| `npm run dev` | Entorno `development` con nodemon (puerto 3000, base `appcenar_dev`) |
| `npm run qa` | Entorno `qa` con nodemon (puerto 3001, base `appcenar_qa`) |
| `npm start` | Entorno `development` con node |
| `npm run seed` | Carga datos iniciales en `appcenar_dev` |
| `npm run seed:qa` | Carga datos iniciales en `appcenar_qa` |

## Datos iniciales (seed)

Antes de usar la app por primera vez, ejecuta:

```bash
npm run seed
```

Es seguro repetirlo: no duplica datos. Crea:

- Un **administrador**
- La **configuración** con ITBIS en 18 %
- Los **tipos de comercio** (Restaurantes, Supermercados, Bebidas, Café y postres, Farmacias, Tiendas) con sus iconos en `public/img/types/`

**Credenciales del administrador:**

| Usuario | Contraseña |
|---|---|
| `admin` | `Admin123*` |

> Cambia esta contraseña antes de desplegar la aplicación.

## Cómo probar el flujo completo

1. Inicia sesión como `admin` y revisa el dashboard.
2. Registra un **comercio** desde el login (*Registrar mi comercio*), un **cliente** y un **delivery** (*Registrarme como cliente o delivery*).
3. Los usuarios nuevos quedan **inactivos**. Actívalos con el enlace del correo o desde el panel del administrador (`/admin/clients`, `/admin/deliveries`, `/admin/commerces`).
4. Como **comercio**: crea categorías y luego productos.
5. Como **cliente**: crea una dirección, abre el comercio, agrega productos y pulsa *Continuar* → elige dirección → *Pedir*.
6. Como **comercio**: abre el pedido y pulsa *Asignar delivery*.
7. Como **delivery**: abre el pedido y pulsa *Completar el pedido*.

## Estructura del proyecto

```
appcenar/
├── app.js                  # Configuración de Express, sesión, hbs y rutas
├── seed.js                 # Datos iniciales
├── config/                 # env, base de datos, mailer, multer
├── models/                 # Esquemas de Mongoose
├── controllers/            # Capa HTTP (req, res, flash, redirect, render)
├── services/               # Lógica de negocio y acceso a datos
├── routes/                 # Rutas por rol
├── middlewares/
│   ├── isAuth.js           # Exige sesión activa (consulta la BD en cada solicitud)
│   ├── isGuest.js          # Redirige a usuarios ya logueados
│   ├── hasRole.js          # Restringe por rol
│   ├── validate.js         # Resultado de express-validator
│   ├── errorHandler.js     # 404 y errores globales
│   └── validators/         # Reglas de validación
├── utils/                  # Helpers (homeByRole, handle, removeFile, orderView, ...)
├── views/                  # Plantillas .hbs (layout.hbs, partials, una carpeta por rol)
└── public/
    ├── css/
    ├── img/types/          # Iconos de los tipos (generados por el seed)
    └── uploads/            # Imágenes subidas (se crean solas, no se versionan)
```

## Decisiones de diseño

### Interfaz

- Identidad visual berenjena y mandarina, con Bricolage Grotesque para títulos y DM Sans para lectura.
- Navegación por rol, menú móvil, búsqueda local de categorías, contraseñas visibles bajo demanda y vista previa de imágenes.
- La confirmación de activación intenta cerrar la pestaña. Si el navegador lo impide, conserva el mensaje y el acceso al login; los enlaces inválidos o utilizados muestran un error sin intentar cerrarse.
- El correo de activación utiliza los colores de AppCenar, estilos en línea y una alternativa de texto, sin depender de imágenes externas.
- Bootstrap conserva la estructura responsive; estilos e interacciones están en `public/css/styles.css` y `public/js/app.js`, sin dependencias nuevas.
- Fotografías decorativas de Unsplash, guardadas localmente: [hamburguesa](https://images.unsplash.com/photo-1568901346375-23c9450c58cd) y [bowl](https://images.unsplash.com/photo-1546069901-ba9599a7e63c). No representan productos ni comercios disponibles.
- Ejecuta las pruebas de interfaz con `node --test tests/frontend.test.js`. Verifican renderizado, navegación por rol, formularios, catálogo e interacciones de búsqueda.

### Lógica de negocio

- **Controller vs service**: los controllers solo manejan HTTP; los services contienen la lógica y no conocen `req` ni `res`.
- **Control de acceso**: `isAuth` valida la sesión y consulta la base de datos en cada solicitud; si un administrador inactiva a un usuario, este pierde el acceso de inmediato.
- **Carrito en sesión**: solo guarda IDs de productos. Los precios se recalculan en el servidor al mostrar el resumen y al crear el pedido.
- **ITBIS**: se calcula con `subtotal * (itbis / 100) + subtotal` y el porcentaje usado se guarda en cada pedido.
- **Pedidos históricos**: guardan una copia del nombre, precio e imagen de cada producto y de la dirección de entrega, por lo que editar o eliminar esos datos no altera el historial.
- **Asignación de delivery**: el delivery se reserva con una operación atómica (`disponible` → `ocupado`), evitando que dos comercios reciban el mismo.
- **Eliminar un tipo de comercio**: borra en cascada los comercios asociados, sus categorías, productos, favoritos y pedidos.
- **Eliminar una categoría**: se bloquea si tiene productos asociados (el documento no define este caso).
- **Horario del comercio**: se muestra, pero no bloquea la creación de pedidos (el documento no lo exige).

## Problemas comunes

### Probar registro y correo sin usar datos reales

Con `mongod` disponible en PATH:

```bash
npx cross-env RUN_REGISTRATION_TESTS=1 node --test tests/registration.test.js
```

La prueba arranca una copia temporal de la aplicación, MongoDB standalone y un SMTP local que captura los mensajes. Verifica registro de cliente, delivery y comercio, activación, login, validaciones y recuperación tras un SMTP que no responde. No envía correos externos ni usa las credenciales o bases configuradas en los archivos `.env`.

El registro espera la respuesta SMTP antes de volver al login. El transporte limita la espera de conexión, DNS y saludo a 10 segundos y la inactividad del socket a 20 segundos; si falla, se muestra el error de activación y se revierte el usuario para poder reintentar. El log identifica el código SMTP sin mostrar credenciales ni tokens. En Railway, comprueba las variables `EMAIL_*` y que SMTP esté habilitado para tu plan; una prueba local no verifica la salida de red del servidor desplegado.

| Problema | Causa y solución |
|---|---|
| `ECONNREFUSED 127.0.0.1:27017` | MongoDB no está corriendo. Inicia el servicio o usa Atlas |
| `535 Username and Password not accepted` | `EMAIL_PASS` debe ser una contraseña de aplicación de Google, sin espacios. Reinicia nodemon tras editar el `.env` |
| `The partial ... could not be found` | Los partials se leen al arrancar: reinicia con `rs`. Nómbralos sin guiones |
| Iconos de tipos rotos | Ejecuta `npm run seed` |
| Error `E11000` en `favorites` con `user_1_commerce_1` | Índice viejo: elimínalo en Compass y reinicia |
