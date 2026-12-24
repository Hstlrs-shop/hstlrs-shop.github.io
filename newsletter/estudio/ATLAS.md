# Atlas de Lana con Café

## Primer encargo para Claude

El dueño quiere continuar la serie. La idea es que cada persona elija entre dos países antes de ver el dato y después pueda explorar otro año o retar a alguien. Conserva el tono cercano de «El café se disfruta más en compañía», la taza, el fondo oscuro y los acentos cian y violeta del estilo futurista de Citarivo.

1. Revisa el [guion del primer Reel](citarivo/demos/ATLAS-MX-US-2024.json). El dato es histórico. En 2024 el PIB real creció 1.46 % en México y 2.79 % en Estados Unidos. Se compara la tasa de crecimiento anual, no el tamaño de las economías. La fuente de cada cifra está en el guion.
2. Comprueba que A sea México y B Estados Unidos, que la portada no adelante la solución y que el cierre permita cambiar el año. Redacta el texto para Instagram según el [manual](MANUAL.md). Prepara una vista previa local sin gastar créditos.
3. Como segundo borrador, prepara un Short sobre inflación anual de Colombia y Perú en 2024. Verifica el indicador [FP.CPI.TOTL.ZG](https://datos.bancomundial.org/indicador/FP.CPI.TOTL.ZG) para ambos países, conserva las fuentes y la fecha de consulta. Después sigue Japón y México con PIB real.
4. Devuelve al dueño el guion revisado, la vista previa, las fuentes y cualquier bloqueo. Conserva la revisión individual en Telegram. El piloto no reserva un horario ni autoriza publicaciones, compras, despliegues o cambios a la tarea programada.

Desde `newsletter/estudio/citarivo/` valida el borrador antes de producirlo.

```sh
python3 engine.py validar-reel demos/ATLAS-MX-US-2024.json
```

## Cómo continuar la serie

El material de referencia reúne 14 propuestas, 8 videos verticales de diez segundos y 25 tarjetas. Los clips breves sirven como referencia de ritmo y composición. El piloto de cinco escenas adapta la idea al formato habitual de Citarivo. Mantén el aviso «Información, no asesoría financiera» y la llamada a la acción del manual. Comprueba precios y condiciones de Pro antes de mencionarlos. Las fechas del calendario inicial son propuestas. Revisa primero qué se ha hecho para evitar duplicados.

| Formato | Temas del lote |
|---|---|
| Video vertical | PIB real de México y Estados Unidos, Japón y México, España y Portugal, Chile y Uruguay, India y China, Sudáfrica y Egipto. Inflación de Colombia y Perú, Estados Unidos y Japón. |
| Carrusel e historia | Inflación de Brasil y Argentina. Fondo de emergencia en pesos colombianos. |
| Telegram | Duelos de Guatemala y Macao, Perú y Suiza. Meta de ahorro en pesos mexicanos y explicación de las alertas Pro. |

Para cada pieza comprueba el año, el orden de las opciones, la fuente y la respuesta. Con una cifra ausente o un empate, cambia la selección. El selector tiene 250 países y territorios con cobertura variable. Consulta los [datos y licencias](../site/assets/atlas-licenses.txt). Mantén separadas la invitación sin resultado y la gráfica con la respuesta.

## Prueba del recorrido

- Abre [el duelo](https://lanaconcafe.com/#duelo-MX-US-2024), elige B y sigue «Compara los dos países». Comprueba que abre [la gráfica de 2024](https://lanaconcafe.com/#pais-MX-US-2024), conserva ambas cifras y permite crear la imagen. Un duelo compartido deja intacta la racha del [reto diario](https://lanaconcafe.com/#reto).
- Abre [la segunda pregunta](https://lanaconcafe.com/#duelo-CO-PE-ipc-2024) y confirma que muestra inflación. Enlaces fijos para las invitaciones y `#reto` para el reto que rota a medianoche UTC.
- Verifica también [sueldo neto de México](https://lanaconcafe.com/sueldo-neto) y la disponibilidad de `/assets/paises-v1.txt` y `/assets/indicadores-v1.txt`. Un HTTP 200 de la portada por sí solo no valida un enlace con fragmento. Si falta alguna función, avisa antes de difundir el enlace.
- Mantén las etiquetas de campaña antes del fragmento de la URL. Separa visitas, clics, altas y ventas. Si faltan mediciones, déjalas pendientes.

La rama del PR es `codex/diseno-visual`. Si tu tarea usa una copia anterior, consulta los archivos del [PR #6](https://github.com/Hstlrs-shop/hstlrs-shop.github.io/pull/6). Conserva los cambios de ambas ramas y revisa el estado del PR antes de proponer cómo integrarlos.
