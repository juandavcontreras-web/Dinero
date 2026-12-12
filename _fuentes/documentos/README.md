# Documentos · Plataforma de automatización documental

Página publicada: https://juandavcontreras-web.github.io/Dinero/documentos/

Esta carpeta (`_fuentes/documentos`) tiene el código fuente. La carpeta `documentos/`
en la raíz del repositorio es la versión ya construida que muestra GitHub Pages.
Como esta carpeta empieza con `_`, GitHub Pages no la publica.

## Qué hace (fases 1 a 3)

- **Diseñador de plantillas**: importa un Word (.docx) conservando su diseño, detecta
  rayitas, puntos, espacios subrayados, marcadores `[NOMBRE]` y celdas vacías, y deja
  convertir cualquier texto seleccionado en un campo. También crea plantillas desde cero
  (títulos, párrafos, tablas, imágenes, firmas, encabezado con logo, pie de página,
  tamaño de hoja, márgenes y letra).
- **Campos**: texto, párrafo, número, fecha, lista desplegable, casilla y opción múltiple;
  obligatorios, valores predeterminados, bloqueados, secciones, formatos (fecha larga,
  pesos, número en letras, mayúsculas).
- **Generar documentos**: formulario que se arma solo, validación, vista previa en vivo y
  descarga del Word lleno.
- **Firmas e imágenes**: campo «Firma o imagen» que se dibuja con el mouse o el dedo, o se
  sube en foto (se le quita el fondo blanco). Con «Recordar lo último» queda lista para el
  siguiente documento.
- **Datos que se recuerdan por opción**: una lista (por ejemplo «Tipo de diagnóstico») puede
  llenar otros campos con lo último que se usó para esa opción. Se guarda al generar
  (gana la última edición). Las listas también pueden marcar ☑/☐ una casilla por opción.
- **Biblioteca, historial, inicio y configuración**: favoritas, categorías, duplicar,
  eliminar, buscar documentos, reutilizar datos, copia de seguridad.

Todo se guarda en el navegador (IndexedDB). No hay servidor.

## Cómo funciona por dentro

| Archivo | Para qué |
| --- | --- |
| `src/lib/docx/session.ts` | Lee el Word, arma el mapa de párrafos y tablas, pone y quita `{{campos}}` sin dañar el formato |
| `src/lib/docx/detect.ts` | Encuentra los espacios para llenar y adivina su nombre |
| `src/lib/docx/fill.ts` | Rellena la plantilla con docxtemplater |
| `src/lib/docx/builder.ts` | Crea el Word de las plantillas hechas desde cero |
| `src/lib/values.ts` | Formatos (fechas, pesos, número en letras), validación, nombre del archivo |
| `src/lib/db.ts` | Base de datos local (IndexedDB) |
| `src/pages/` | Pantallas del menú |
| `src/components/` | Piezas reutilizables (formulario, vista previa, editor visual, etc.) |

Dentro del Word cada campo queda como `{{clave}}`. Algunas variantes:
`{{fecha__largo}}`, `{{fecha__dia}}`, `{{valor__letras}}`, `{{nombre__mayus}}`.

## Cambiar y volver a publicar

```bash
cd _fuentes/documentos
npm install
npm run dev        # para probar en el PC
npm run publicar   # construye y deja la versión nueva en ../../documentos
```

Luego se suben los cambios de `documentos/` y `_fuentes/documentos/` a GitHub.

## Próximas fases

4. Motor de condiciones (SI / ENTONCES, Y, O…)
5. Generación múltiple
6. Exportar a PDF
7. Tamaños de papel y combinar documentos (dos medias cartas en una hoja)
8. Usuarios, roles, base de datos en internet (Supabase) y seguridad
9. Sugerencias inteligentes
10. Pruebas finales y despliegue
