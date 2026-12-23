# Bamboo Light Studios

Sitio de [bamboolightstudios.com](https://bamboolightstudios.com/). La página está en inglés; esta guía, en español.

## Cómo está hecho

El texto, los proyectos y los enlaces son HTML normal: se leen sin JavaScript, sin WebGL y con lector de pantalla.

La portada es una acuarela técnica que se pinta en el navegador. Three.js dibuja una máquina construida por piezas, de ahí se calculan las líneas de tinta y las aguadas, y un último paso imita el agua: el pigmento se corre de la línea, se junta en los bordes y se asienta en el grano del papel. El cuadro se calcula una vez; después solo se animan el vapor, la luz y la profundidad, y por eso pesa poco.

Las láminas de los proyectos salen del mismo motor, ya pintadas como imágenes. Su acabado indica el estado del trabajo: pintado si funciona y a medias si es investigación abierta.

| Archivo | Qué contiene |
| --- | --- |
| `index.html` | Todo el texto del sitio |
| `src/style.css` | Tipografía, color y composición |
| `src/art/kit.js` | Piezas para construir: placas, juntas, cables, armaduras |
| `src/art/machine.js` | La máquina, el dique y la ciudad de la portada |
| `src/art/person.js` | La persona con mochila |
| `src/art/plates.js` | Una escena por proyecto |
| `src/art/paint.js` | Tinta, aguadas y papel |
| `src/art/index.js` | Cámara, niveles gráficos y animación |
| `src/motion.js` | Entre secciones: la nave, su línea roja y las láminas que se pintan al llegar |
| `src/audio.js` | Ambiente sintetizado |
| `tools/plates.mjs` | `npm run plates`: pinta las láminas y la portada fija en `public/art/` |
| `tools/make-social.mjs` | Genera `public/social.jpg` a partir de la portada |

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

El dibujo es el mismo en todos; cambia la resolución. **Auto** elige según el equipo y baja si le cuesta. **Ultra** nunca se activa solo. **Still** muestra la portada fija, igual que con ahorro de datos o sin WebGL. La animación se detiene en pestañas ocultas y al bajar por la página, y no hay movimiento si el sistema pide reducirlo. Lo mismo vale para la nave y las láminas, que siguen el scroll sin controlarlo.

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
