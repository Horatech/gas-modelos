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

test("límites del tramo: completo, sin máximos, sin crítico, fuera de orden y null", () => {
  const juego = { lo: 20, lolo: 15, hi: 55, hihi: 60, unidad: "bar" };
  const schemas = [
    [m.ConfigTramoLinepackSchema, base],
    [m.CreateConfigTramoLinepackSchema, base],
    [m.UpdateConfigTramoLinepackSchema, {}],
    [m.ValoresConfigTramoLinepackSchema, {}],
  ];
  for (const [schema, fila] of schemas) {
    const parse = (limites) => schema.safeParse({ ...fila, limites });
    assert.deepEqual(parse(juego).data.limites, juego);
    assert.ok(parse({ lo: 20, lolo: 15, unidad: "bar" }).success);
    assert.ok(parse({ ...juego, hi: null, hihi: null }).success);
    assert.equal(parse(null).data.limites, null);
    for (const malo of [
      { ...juego, lolo: undefined },
      { ...juego, lolo: null },
      { ...juego, lo: null },
      { ...juego, lolo: 21 },
      { ...juego, hi: 20 },
      { ...juego, hihi: 50 },
      { ...juego, lolo: -1 },
      { ...juego, unidad: "" },
    ])
      assert.equal(parse(malo).success, false, JSON.stringify(malo));
  }
});

test("límites por extremo: cada campo es independiente y el PUT no toma los por defecto", () => {
  const juego = { lo: 20, lolo: 15, unidad: "bar" };
  const defecto = { lo: 22, lolo: 17, hi: null, hihi: null, origen: "proveedor", fecha: "2026-12-28T12:00:00Z" };
  for (const campo of ["limitesInicial", "limitesFinal"]) {
    const r = m.ValoresConfigTramoLinepackSchema.parse({ [campo]: juego });
    assert.deepEqual(r, { [campo]: juego });
    assert.ok(m.ValoresConfigTramoLinepackSchema.safeParse({ [campo]: null }).success);
    assert.equal(m.ValoresConfigTramoLinepackSchema.safeParse({ [campo]: { lo: 20, unidad: "bar" } }).success, false);
    assert.equal(m.ValoresConfigTramoLinepackSchema.safeParse({ [campo]: { ...juego, lolo: 21 } }).success, false);
  }
  for (const campo of ["limitesDefectoInicial", "limitesDefectoFinal"]) {
    assert.deepEqual(m.ConfigTramoLinepackSchema.parse({ ...base, [campo]: defecto })[campo], defecto);
    assert.equal(m.CreateConfigTramoLinepackSchema.parse({ ...base, [campo]: null })[campo], null);
    assert.equal(m.ConfigTramoLinepackSchema.safeParse({ ...base, [campo]: { ...defecto, origen: "otro" } }).success, false);
    assert.deepEqual(m.ValoresConfigTramoLinepackSchema.parse({ [campo]: defecto }), {});
  }
  assert.deepEqual(m.ExtremoTramoLinepackSchema.options, ["inicial", "final"]);
});
