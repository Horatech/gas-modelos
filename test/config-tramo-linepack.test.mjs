import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const m = require("../dist/index.js");

const base = { idCliente: "c", codigo: "088-001-A" };

test("sin configurar: no se completa ningún valor", () => {
  const r = m.ConfigTramoLinepackSchema.parse(base);
  assert.deepEqual(r, base);
});

test("sentido y derivación: valores válidos, null e inválidos", () => {
  const ok = (o) => m.ConfigTramoLinepackSchema.safeParse({ ...base, ...o }).success;
  for (const v of ["a-favor", "en-contra", null]) assert.ok(ok({ sentidoConfigurado: v }));
  for (const v of ["si", "no", "sin-identificar", null]) assert.ok(ok({ esDerivacion: v }));
  assert.ok(ok({ esDerivacion: "si", fuenteDerivacion: "planilla, fila 3" }));
  assert.equal(ok({ sentidoConfigurado: "inverso" }), false);
  assert.equal(ok({ esDerivacion: false }), false);
  assert.equal(ok({ codigo: "" }), false);
  assert.equal(ok({ codigo: undefined }), false);
  assert.equal(ok({ idCliente: undefined }), false);
});

test("Create, Update y valores del PUT", () => {
  assert.ok(m.CreateConfigTramoLinepackSchema.safeParse(base).success);
  assert.deepEqual(m.UpdateConfigTramoLinepackSchema.parse({ sentidoConfigurado: null }), {
    sentidoConfigurado: null,
  });
  assert.deepEqual(m.ValoresConfigTramoLinepackSchema.parse({ ...base, esDerivacion: "no" }), {
    esDerivacion: "no",
  });
});
