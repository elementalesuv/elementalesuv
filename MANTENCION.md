# Guía de mantención — Elementales UV

Esta guía explica cómo actualizar la malla curricular, agregar carpetas de nuevos semestres o ramos, y trasladar cambios desde el laboratorio (`jstk000/elementales-uv-demo`) al sitio oficial (`elementalesuv/elementalesuv`).

---

## 1. Agregar material a un ramo o semestre futuro

Toda la malla de 11 semestres y las colecciones viven en un solo archivo: **`materials.js`**.

### Opción A: Habilitar la carpeta general de un semestre (por ejemplo, Semestre IV)
Busca el semestre correspondiente en `semesters` y pega el enlace de Drive en `folderUrl`:

```js
{
  num: 4,
  roman: 'IV',
  year: 2,
  title: 'Cuarto Semestre',
  folderUrl: 'https://drive.google.com/drive/folders/ID_DE_LA_CARPETA?usp=drive_link',
  courses: [ ... ]
}
```

Automáticamente todos los ramos de ese semestre pasarán de *«Próximamente»* a *«En carpeta semestral»*.

### Opción B: Agregar la carpeta directa de un ramo específico
Dentro del arreglo `courses` del semestre, pega la URL en `url` (y opcionalmente completa `code` si quieres mostrar la sigla):

```js
{
  id: 's2-mat121',
  name: 'Cálculo Diferencial',
  code: 'MAT121',
  area: 'basicas',
  url: 'https://drive.google.com/drive/folders/ID_DEL_RAMO?usp=drive_link',
  keywords: 'calculo 1 derivadas limites continuidad matematicas'
}
```

> **Importante:** Todas las URLs deben comenzar con `https://` y estar compartidas en Drive como *«Cualquier persona con el enlace puede ver»*.

---

## 2. Actualizar comunidad, integrantes o preguntas frecuentes

Edita la vista `#comunidad` en **`index.html`**:
- **Discord, Instagram y correo:** dentro de `.community-grid`. Mantén siempre `target="_blank" rel="noopener noreferrer"` en enlaces externos.
- **Equipo:** dentro de `<ul class="people">`.
- **Preguntas frecuentes:** bloques `<details><summary>...</summary><p>...</p></details>`.

---

## 3. Actualizar la versión offline al publicar cambios

Cada vez que publiques cambios nuevos, incrementa `CACHE_NAME` en la primera línea de **`sw.js`**:

```js
const CACHE_NAME = 'elementales-uv-v1.4.1';
```

---

## 4. Lista de verificación al pasar del laboratorio (`jstk000`) al sitio oficial (`elementalesuv`)

- [ ] **Eliminar `<meta name="robots" content="noindex">` en `index.html`** (solo debe existir en el repositorio de laboratorio `jstk000/elementales-uv-demo`).
- [ ] Verificar que `canonical`, `og:url`, `og:image`, `robots.txt` y `sitemap.xml` apunten a `https://elementalesuv.github.io/elementalesuv/`.
- [ ] Subir `CACHE_NAME` en `sw.js`.
- [ ] Probar en modo claro, modo oscuro y móvil antes de hacer merge a `main`.
