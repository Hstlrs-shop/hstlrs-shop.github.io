# Sección "La historia del día" (prueba del 30/11/2026)

Video vertical tipo caricatura hecho solo con código: dibujos a mano (Rough.js) que se van trazando,
stickers (emoji con borde blanco que "saltan"), globos de cómic y letra Caveat. Textos con efecto de máquina de escribir (letra por letra, cursor) al ritmo de la voz.
Voz: Daniela (Cartesia sonic-3, voz `5c5ad5e7-1020-476b-8b91-fdcbe9cc313c`, mexicana, cálida) vía Speko con crédito gratis;
una toma por escena y cada escena dura lo que su voz + 0.8 s. Música de Mixkit abajo con ducking. 48 kHz y limitador.
(ElevenLabs exige recargar Speko desde 5 USD: no se usa sin permiso del dueño.)

- `ejemplo_30nov.html`: la historia del 30/11 (peso, Wall Street, Ormuz, lo que viene). Las escenas y sus tiempos están en `SC`.
- `render.js <desde> <hasta>`: captura cuadros a 30 fps en `fr/` (córrelo en 3 partes en paralelo). Luego ffmpeg con la música.
- Reglas: cifras solo de fuentes verificadas con su fuente en pantalla; nada de gráficas decorativas sin datos;
  evitar stickers que traen fechas u otros datos dibujados (📅 dice "17 de julio"); "Información, no asesoría financiera" al final.
- Pendiente (decisión del dueño): volverla sección fija y automatizarla en la tarea programada.
