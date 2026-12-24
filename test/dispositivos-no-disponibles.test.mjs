import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const m = require("../dist/index.js");

const base = { deveui: "0000000000000260", motivos: ["Otra localidad"] };

test("un dispositivo no disponible lleva al menos un motivo conocido", () => {
  const s = m.DispositivoNoDisponibleSchema;
  assert.ok(s.safeParse(base).success);
  assert.ok(!s.safeParse({ ...base, motivos: [] }).success);
  assert.ok(!s.safeParse({ ...base, motivos: ["Otro"] }).success);
});

test("número de serie repetido: el total puede superar a las unidades visibles", () => {
  assert.ok(m.NumeroSerieRepetidoSchema.safeParse({ total: 1, unidades: [] }).success);
});
