import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const m = require("../dist/index.js");

const cambio = (o) => ({
  idPuntoMedicion: "665f00000000000000000001",
  estadoAnterior: "Operativa",
  estadoNuevo: "Alerta",
  fecha: "2026-12-29T12:00:00.000Z",
  origen: "desconocido",
  ...o,
});
const ok = (o) => m.CreateCambioEstadoPuntoSchema.safeParse(cambio(o)).success;

test("cambio de estado: orígenes admitidos", () => {
  for (const origen of ["ingesta", "cron", "usuario", "otro", "desconocido"]) {
    assert.ok(ok({ origen }), origen);
  }
  assert.equal(ok({ origen: "api" }), false);
  assert.equal(ok({ origen: undefined }), false);
});

test("cambio de estado: sin estado se declara con null, no se omite", () => {
  assert.ok(ok({ estadoAnterior: null }));
  assert.ok(ok({ estadoNuevo: null }));
  assert.equal(ok({ estadoAnterior: undefined }), false);
  assert.equal(ok({ estadoNuevo: undefined }), false);
  assert.equal(ok({ estadoNuevo: "Rota" }), false);
});

test("cambio de estado: punto y fecha obligatorios", () => {
  assert.equal(ok({ idPuntoMedicion: undefined }), false);
  assert.equal(ok({ fecha: undefined }), false);
});
