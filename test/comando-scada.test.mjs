/**
 * Comando de mando sobre una válvula SCADA: auditoría, estados y apertura esperada.
 *
 * Corre con el runner nativo de Node contra `dist/` (npm test hace el build antes).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const m = require("../dist/index.js");

test("la apertura esperada es la previa ± 10, entre 0 y 100", () => {
  assert.equal(m.aperturaEsperadaMando(40, "ABRIR_10"), 50);
  assert.equal(m.aperturaEsperadaMando(40, "CERRAR_10"), 30);
  assert.equal(m.aperturaEsperadaMando(95, "ABRIR_10"), 100);
  assert.equal(m.aperturaEsperadaMando(100, "ABRIR_10"), 100);
  assert.equal(m.aperturaEsperadaMando(5, "CERRAR_10"), 0);
  assert.equal(m.aperturaEsperadaMando(0, "CERRAR_10"), 0);
});

test("sólo PENDIENTE y APLICADO dejan el comando abierto", () => {
  const abiertos = m.EstadoComandoScadaSchema.options.filter((e) => m.comandoScadaAbierto(e));
  assert.deepEqual(abiertos, ["PENDIENTE", "APLICADO"]);
});

const comando = (extra = {}) => ({
  comandoId: "c1",
  idCliente: "cli",
  tag: "AND_ESQ_PT_PM469VALVULAVALTEK_SW_ABRIR",
  idScadaApertura: "s1",
  accion: "ABRIR_10",
  usuario: { id: "u1", nombre: "dberesvil" },
  aperturaPrevia: 40,
  aperturaEsperada: 50,
  estado: "PENDIENTE",
  fechaCreacion: "2026-12-15T12:00:00.000Z",
  venceTs: "2026-12-15T12:00:30.000Z",
  ...extra,
});

test("el comando valida acción, estado y apertura esperada", () => {
  assert.equal(m.ComandoScadaSchema.safeParse(comando()).success, true);
  assert.equal(m.ComandoScadaSchema.safeParse(comando({ accion: "ABRIR_20" })).success, false);
  assert.equal(m.ComandoScadaSchema.safeParse(comando({ estado: "CANCELADO" })).success, false);
  assert.equal(m.ComandoScadaSchema.safeParse(comando({ aperturaEsperada: 110 })).success, false);
  assert.equal(
    m.ComandoScadaSchema.safeParse(comando({ estado: "RECHAZADO", resultado: "MANDO_EN_CURSO" })).success,
    true,
  );
});

test("el usuario lleva operaValvulas", () => {
  assert.equal(m.UsuarioSchema.parse({ operaValvulas: true }).operaValvulas, true);
});
