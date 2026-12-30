import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { ConfigTablaPuntoSchema, UpdatePuntoMedicionSchema } = require("../dist/index.js");

test("configTabla: parcial, con null para S/D, y sobrevive al schema de update", () => {
  const configTabla = { tags: { bat: "X_UC_BAT", temp: null }, estado: "X_INT_EST" };
  assert.deepEqual(UpdatePuntoMedicionSchema.parse({ configTabla }), { configTabla });
  assert.deepEqual(ConfigTablaPuntoSchema.parse({}), {});
});

test("configTabla: rechaza una columna que no existe", () => {
  for (const clave of ["bateria", "proy"]) {
    assert.equal(ConfigTablaPuntoSchema.safeParse({ tags: { [clave]: "X" } }).success, false);
  }
});
