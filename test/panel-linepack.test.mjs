import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const m = require("../dist/index.js");

const fila = (asset, extra = {}) => ({ titulo: `Tramo ${asset}`, nombre: "A - B", asset, ...extra });
const panel = {
  sistemas: [
    { nombre: "Bahía Blanca", troncal: [], subsistemas: [] },
    {
      nombre: "Cord",
      id: "CORD",
      troncal: [fila("T1")],
      subsistemas: [{ nombre: "S", tramos: [fila("T2")], derivaciones: [{ nombre: "D", tramos: [fila("T3")] }] }],
    },
  ],
};
const t = (asset_id) => ({ asset_id, codigo: asset_id, origen: "X", destino: "Y" });
const red = {
  sistemas: [
    { id: "NUEVO", nombre: "Nuevo", subsistemas: [{ nombre: "N1", tramos: [t("N1A")] }] },
    { id: "CORD", nombre: "Cord", subsistemas: [{ nombre: "S", tramos: [t("T3"), t("T9"), t("T1")] }] },
  ],
};

test("Fila con extremos e invertido", () => {
  const f = fila("T1", { inicio: { nombre: "PM1", tag: "presion-inicial" }, fin: { nombre: "PM2" }, invertido: true });
  assert.ok(m.FilaPanelLinepackSchema.safeParse(f).success);
  assert.equal(m.FilaPanelLinepackSchema.safeParse({ nombre: "x" }).success, false);
});

test("PanelLinepack: schemas create/update", () => {
  const p = { idCliente: "c", sistemas: panel.sistemas, origen: "oh" };
  assert.ok(m.CreatePanelLinepackSchema.safeParse(p).success);
  assert.equal(m.CreatePanelLinepackSchema.safeParse({ ...p, origen: "otro" }).success, false);
  assert.ok(m.UpdatePanelLinepackSchema.safeParse({ origen: "manual" }).success);
});

test("ordenarRed: panel, otros tramos y sistemas no configurados", () => {
  const r = m.ordenarRed(panel, red);
  assert.deepEqual(r.map((s) => s.nombre), ["Bahía Blanca", "Cord", "Nuevo"]);
  assert.deepEqual(r[1].otros.map((f) => f.asset), ["T9"]);
  assert.equal(r[1].enPanel, true);
  assert.equal(r[2].enPanel, false);
  assert.deepEqual(r[2].subsistemas[0].tramos.map((f) => f.asset), ["N1A"]);
});

test("ordenarRed: sin panel, orden de Aquiom", () => {
  const r = m.ordenarRed(null, red);
  assert.deepEqual(r.map((s) => s.id), ["NUEVO", "CORD"]);
  assert.deepEqual(r[1].subsistemas[0].tramos.map((f) => f.asset), ["T3", "T9", "T1"]);
  assert.deepEqual(r[1].troncal, []);
});
