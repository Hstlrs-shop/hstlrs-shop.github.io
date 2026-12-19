import { test } from "node:test";
import assert from "node:assert/strict";
import { sinRepetidas, palabrasClave, mismoTema } from "../src/repetidas.ts";

const t = (title: string) => ({ title });

test("quita titulares del mismo tema (casos reales del 18/12/2026)", () => {
  const items = [
    t("Carney dice que Canadá está cerca de un acuerdo para reducir aranceles con EE.UU."),
    t("Carney dice que Canadá está cerca de un acuerdo para reducir aranceles con EE.UU."),
    t("Banco de la República de Colombia sube su tasa de interés de referencia al 12,5 %"),
    t("Banco de la República de Colombia sube la tasa de interés al 12,50%"),
    t("El Banco de la República sorprende al mercado con un alza de tasas hasta el 12,50%"),
    t("Banxico mantiene la tasa en 6.25% y frena los recortes para cerrar 2026"),
    t("Banxico mantiene su tasa en 6.25% ante repunte de la inflación"),
  ];
  assert.deepEqual(sinRepetidas(items).map((n) => n.title), [items[0].title, items[2].title, items[5].title]);
});

test("no junta temas distintos", () => {
  const items = [
    t("Banxico mantendría la tasa en 6.25% y anticipa una pausa en 2027"),
    t("Banxico mantiene su tasa en 6.25% ante repunte de la inflación"),
    t("El dólar sube a 20.14 pesos y el peso acumula cinco semanas de depreciación"),
    t("La Fed pospone al 2029 su objetivo de inflación del 2% y crece la presión para subir tipos"),
  ];
  assert.equal(sinRepetidas(items).length, 4);
});

test("respeta el límite y usa title_es si existe", () => {
  const items = [{ title: "x", title_es: "Uno dos tres cuatro" }, t("Cinco seis siete ocho"), t("Nueve diez once doce")];
  assert.equal(sinRepetidas(items, 2).length, 2);
  assert.ok(palabrasClave("Tasa al 12,50 %").has("12.5"));
  assert.equal(mismoTema(palabrasClave("Sube"), palabrasClave("Sube")), false);
});
