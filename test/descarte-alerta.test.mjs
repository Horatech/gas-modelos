import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const m = require("../dist/index.js");

const descarte = {
  tipo: "Falla de medición",
  fechaDescarte: "2026-01-10T12:00:00.000Z",
  fechaVencimiento: "2026-04-10T12:00:00.000Z",
  idUsuario: "u1",
  lecturaDial: 24614,
  fechaLectura: "2026-01-09T15:00:00.000Z",
};

test("descarte vigente hasta el vencimiento, sólo para su tipo", () => {
  const vigente = (tipo, ahora) =>
    m.descarteAlertaVigente([descarte], tipo, new Date(ahora));
  assert.equal(vigente("Falla de medición", "2026-04-10T11:59:59Z"), descarte);
  assert.equal(vigente("Falla de medición", "2026-04-10T12:00:00Z"), undefined);
  assert.equal(vigente("Batería baja", "2026-02-01T00:00:00Z"), undefined);
  assert.equal(m.descarteAlertaVigente(undefined, "Falla de medición"), undefined);
});

test("la config del equipo conserva los descartes", () => {
  const config = m.DispositivoSmlSchema.parse({ descartesAlerta: [descarte] });
  assert.deepEqual(config.descartesAlerta, [descarte]);
});

test("sólo se descarta la falla de medición", () => {
  assert.equal(
    m.DescarteAlertaSmlSchema.safeParse({ ...descarte, tipo: "Batería baja" }).success,
    false
  );
});

test("el pedido de descarte exige alerta, lectura y fecha", () => {
  const ok = (o) => m.DescartarAlertaSchema.safeParse(o).success;
  const pedido = { idAlerta: "a1", lecturaDial: 0, fechaLectura: "2026-01-09T15:00:00Z" };
  assert.ok(ok(pedido));
  assert.equal(ok({ ...pedido, idAlerta: "" }), false);
  assert.equal(ok({ ...pedido, lecturaDial: -1 }), false);
  assert.equal(ok({ ...pedido, fechaLectura: "09/01/2026" }), false);
});
