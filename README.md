# Bamboo Light Studios

Sitio de [bamboolightstudios.com](https://bamboolightstudios.com/). La página está en inglés; esta guía, en español.

## Cómo está hecho

El texto, los proyectos y los enlaces son HTML normal: se leen sin JavaScript, sin WebGL y con lector de pantalla. El bosque es una capa aparte, dibujada en vivo con Three.js.

| Archivo | Qué contiene |
| --- | --- |
| `index.html` | Todo el texto del sitio |
| `src/style.css` | Tipografía, color y composición |
| `src/scene/forest.js` | Tallos, hojas, sendero, rocas y lluvia |
| `src/scene/figure.js` | La persona y la rendija de luz |
| `src/scene/post.js` | Niebla, rayos de luna y acabado de tinta |
| `src/scene/quality.js` | Niveles gráficos |
| `src/audio.js` | Ambiente sintetizado |
| `tools/make-illustration.mjs` | Genera `public/forest.svg`, la ilustración que se ve sin WebGL |
| `tools/make-social.mjs` | Genera `public/social.jpg` a partir de la propia escena |

No hay imágenes de generadores, texturas descargadas ni grabaciones.

## Usarlo en tu equipo

Requiere Node.js 22.12 o posterior.

```
npm ci
npm run dev       # edición, http://localhost:5173
npm run build     # compila en dist/
npm run preview   # sirve dist/ en http://localhost:4180
npm test          # con la vista previa abierta en otra terminal; usa Chrome
```

`dist/` es un sitio estático con rutas relativas. Funciona en cualquier servidor web, también dentro de una subcarpeta. Necesita un servidor: el navegador bloquea los módulos si se abre `index.html` con doble clic.

## Niveles gráficos

Todos empiezan con una versión ligera. **Auto** mide la fluidez real: baja si el equipo sufre y sube solo si le sobra capacidad. **Ultra** nunca se activa solo. **Still** congela la imagen. Con ahorro de datos activado se muestra la ilustración. La escena se detiene en pestañas ocultas y al bajar por la página, y es una imagen fija si el sistema pide menos movimiento.

Para probar un nivel: `?graphics=low`, `medium`, `high`, `ultra` u `off`.

## Publicar

```
npm run deploy
```

Compila y sube `dist/` a la rama `gh-pages`, que es la que sirve GitHub Pages. `public/CNAME` contiene el dominio.

## Pruebas

En Chrome, con una Intel HD Graphics 520. `npm test` revisa:

- siete tamaños de pantalla, entre ellos 390 × 844 y 1440 × 900, sin desbordes ni textos encimados;
- teclado, foco visible, encabezados y enlaces internos y externos;
- sonido apagado hasta pulsar el botón, sin saturación;
- sin WebGL y sin JavaScript;
- movimiento reducido, pestaña oculta, escena fuera de pantalla y pérdida de la GPU;
- resolución limitada en móvil y 30 cuadros por segundo en Auto.

Pendiente de probar en aparatos reales: iPhone, Android, Safari, Firefox y una tarjeta gráfica potente en Ultra. Las pruebas móviles se hicieron con emulación.

## Licencias

Three.js usa MIT y las tipografías usan SIL Open Font License 1.1. Los textos están en `public/licenses/`. No se ha elegido una licencia abierta para el código y los textos propios del sitio.
