import { test } from "node:test";
import assert from "node:assert/strict";
import { externoDeTexto, extraerPagina, extraerUrl } from "../src/explica.ts";

test("encuentra el link en el mensaje", () => {
  assert.equal(extraerUrl("Mira esto https://www.elfinanciero.com.mx/economia/nota-123/ ¿qué significa?"), "https://www.elfinanciero.com.mx/economia/nota-123/");
  assert.equal(extraerUrl("(https://expansion.mx/a)."), "https://expansion.mx/a");
  assert.equal(extraerUrl("sin link"), null);
  assert.equal(extraerUrl("javascript:alert(1)"), null);
});

test("saca titular, fuente y párrafos de una nota", () => {
  const html = `<html><head><title>Viejo</title><meta property="og:title" content="Banxico recorta la tasa a 6.75%">
    <meta name="description" content="La Junta de Gobierno decidió por mayoría.">
    <meta property="og:site_name" content="El Financiero"></head><body><nav><p>Menú de navegación que no importa para nada aquí</p></nav>
    <p>El Banco de México redujo su tasa de interés en 25 puntos base este jueves, a 6.75%.</p><p>corto</p>
    <script>var x = "<p>no</p>";</script></body></html>`;
  const e = extraerPagina(html, "https://www.elfinanciero.com.mx/x")!;
  assert.equal(e.title, "Banxico recorta la tasa a 6.75%");
  assert.equal(e.source, "El Financiero");
  assert.match(e.brief, /^La Junta de Gobierno decidió por mayoría\. El Banco de México redujo/);
  assert.doesNotMatch(e.brief, /Menú|corto|no<\/p>/);
  assert.equal(extraerPagina("<html><body>nada</body></html>", "https://a.mx"), null);
});

test("un mensaje reenviado sin link se usa como la noticia", () => {
  const e = externoDeTexto("La Fed mantiene tasas. Powell dice que vigilará la inflación.\nMás detalles…", "Canal X");
  assert.equal(e.title, "La Fed mantiene tasas.");
  assert.equal(e.source, "Canal X");
});
