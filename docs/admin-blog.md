# Blog desde el administrador

## Uso del cliente

1. Entra a `/admin` con la cuenta administrativa actual y abre **Blog → Nuevo artículo**.
2. Completa título, resumen, autor, fecha, temas separados por comas y portada con descripción accesible.
3. Escribe o pega texto en el editor. Puedes usar subtítulos, negritas, cursivas, listas, citas y enlaces HTTP/HTTPS. El contenido pegado se convierte a texto para evitar estilos extraños. Se permiten tres imágenes adicionales, insertadas al final y eliminables con **Quitar imagen**.
4. Abre **Vista previa**. No es una publicación ni una URL pública.
5. **Guardar borrador** conserva el artículo en GitHub y permite reabrirlo desde Blog. El borrador necesita los campos obligatorios completos. No aparece en el catálogo ni tiene página pública.
6. **Publicar artículo** o **Publicar cambios** guarda los archivos y dispara el despliegue automático de Vercel. El mensaje de éxito confirma el guardado en GitHub, no el éxito del despliegue. La aparición en el sitio depende de que ese despliegue termine correctamente.

No se programa la publicación: la fecha es la fecha editorial visible. Los artículos ya publicados no se pueden convertir de nuevo en borrador desde este formulario. La dirección queda fija al primer guardado para conservar los enlaces. Los artículos anteriores al editor siguen editándose en el repositorio; aparecen como enlaces de consulta.

El contenido sin guardar permanece solo en la pestaña abierta. Se avisa al salir con cambios; no se almacena una copia automática en el navegador. Si la sesión caduca, se puede iniciar sesión en otra pestaña y reintentar sin cerrar el editor.

## Configuración privada

El código está listo sin credenciales incluidas. Añade en Vercel, en el entorno Production:

```env
BLOG_GITHUB_TOKEN=tu_token_privado
BLOG_GITHUB_OWNER=veraedwinem
BLOG_GITHUB_REPO=Ava-New-Website
BLOG_GITHUB_BRANCH=main
```

Solo `BLOG_GITHUB_TOKEN` es obligatorio; los otros tres tienen los valores anteriores como predeterminados. Para trabajar contra otro repositorio de prueba, configura los cuatro. Ninguna variable lleva `PUBLIC_`.

Crea un token de GitHub de acceso detallado (fine-grained), limitado a este repositorio, con **Contents: Read and write**. No necesita permisos de administración ni workflows. Configura una caducidad y renueva la variable al rotarlo. Usa una cuenta de GitHub con acceso al proyecto de Vercel; según el plan de Vercel, la identidad del autor de los commits debe tener acceso al despliegue. Si la rama requiere PRs o commits firmados, la escritura directa será rechazada; no se omiten ni se desactivan esas reglas.

Después de añadir las variables, vuelve a desplegar el proyecto. No pegues el token en el navegador ni lo subas al repositorio. La API solo lo usa del lado del servidor. Revisa que las credenciales locales no estén rastreadas por Git antes de añadir nuevas variables.

## Archivos y publicación

Cada guardado crea un único commit con:

- `src/content/blog/<slug>.md`: frontmatter compatible con el esquema existente y contenido Markdown.
- `public/uploads/blog/<slug>-<hash>.webp`: imágenes nuevas optimizadas, con nombres inmutables.
- `src/data/blog-editor/articles/<slug>.json`: documento estructurado para reabrirlo sin perder formato.
- `src/data/blog-editor/index.json`: listado administrativo.

Los JSON no se sirven como archivos públicos por Astro. Si el repositorio es público, los borradores y sus imágenes también serán visibles en GitHub; “borrador” significa oculto en el sitio, no confidencial.

El servidor no escribe en el disco temporal de Vercel ni hace `git push` local. Usa GitHub Git Database API, conserva el árbol base y actualiza `main` sin `force`. Una colisión de dirección o una edición concurrente del mismo artículo se rechaza. Los cambios concurrentes en otros archivos se conservan. Los reintentos de una misma operación se reconocen para no crear publicaciones duplicadas.

Las imágenes se optimizan en el navegador y se vuelven a decodificar en servidor con Sharp (JPEG, PNG, WebP sin animación; se eliminan metadatos). Límite original del cliente: 12 MB / 25 megapíxeles. Cada archivo enviado: menos de 1 MB. Solicitud completa: máximo 4 MB. El cuerpo y el número de bloques también tienen límites.

Se reutilizan la sesión administrativa de Supabase, la comprobación del correo autorizado y la validación de origen. Las páginas y respuestas privadas usan `no-store` y `noindex`. Los títulos y el frontmatter se serializan, los enlaces se validan y el contenido se genera desde un formato restringido: no admite HTML ejecutable, MDX, scripts ni rutas arbitrarias.

## Validación realizada y activación

Las pruebas automatizadas usan un GitHub simulado: formato Markdown, imágenes, borrador → publicación, colisiones, dos sesiones, actualización atómica y respuesta de éxito perdida. No crean commits, despliegues ni artículos reales.

Para la prueba final con credenciales, usa primero un repositorio/rama de prueba conectado a un entorno de vista previa. Comprueba el guardado, reapertura de un borrador, publicación, aparición en el catálogo y recuperación desde el historial de GitHub. En producción, confirma el despliegue en Vercel; el editor no consulta actualmente el estado de Vercel.

## Eliminar artículos

En las tarjetas del listado hay un enlace **Eliminar artículo**. La confirmación pide escribir el título exacto. Solo puede eliminarse la revisión que se mostró al abrirla; si otra sesión la cambia, se exige revisarla otra vez.

La eliminación quita el Markdown de `src/content/blog/` y su documento activo, actualiza el índice y conserva una copia en `src/data/blog-editor/deleted/`, todo en un único commit sin force. Las imágenes se conservan porque pueden estar compartidas. La recuperación es manual desde esa copia o el historial de GitHub. Las direcciones eliminadas quedan reservadas para evitar confundir reintentos o sesiones antiguas. Los artículos anteriores al editor continúan administrándose en el repositorio.

## Trabajo local mientras el cliente publica

GitHub es la fuente compartida: publicar, editar, guardar borradores o eliminar desde el panel genera commits. Sincroniza tu copia antes de comenzar y antes de enviar cambios. Con el árbol limpio, `git pull --ff-only origin main` es la opción conservadora: si hay divergencia se detiene. Si tienes cambios locales, conserva primero un commit de tus archivos de trabajo (sin secretos); luego integra los commits remotos mediante rebase o merge y resuelve cualquier conflicto. No uses force push para reemplazar las publicaciones del cliente. No hay que hacer pull después de cada artículo mientras no estés trabajando localmente.
