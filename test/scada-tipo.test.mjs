import test from "node:test";
import assert from "node:assert/strict";
import { TipoScadaSchema } from "../dist/index.js";

test("TipoScadaSchema incluye los tipos de fecha, volumen, composición y Numérico", () => {
  for (const t of [
    "Fecha y hora", "Volumen en m3", "Poder calorífico en kcal/m3",
    "Composición en %", "Ruido en dB", "Densidad en kg/dm3", "Numérico",
  ]) {
    assert.equal(TipoScadaSchema.safeParse(t).success, true, t);
  }
  assert.equal(TipoScadaSchema.safeParse("Presión en bar").success, true);
  assert.equal(TipoScadaSchema.safeParse("Inventado").success, false);
  assert.equal(TipoScadaSchema.safeParse("Estado").success, false);
  assert.equal(TipoScadaSchema.safeParse("Tiempo en s").success, false);
});
