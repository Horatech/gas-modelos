import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const m = require("../dist/index.js");

const tramo = { idCliente: "c", codigo: "088-001-A" };

test("alertas del tramo: opcional, sin completar, y defecto activa a los 15 minutos", () => {
  assert.deepEqual(m.ConfigTramoLinepackSchema.parse(tramo), tramo);
  assert.deepEqual({ ...m.ALERTA_INVERSION_LINEPACK_DEFECTO }, { activa: true, duracionMin: 15 });
  const parse = (alertas) => m.ValoresConfigTramoLinepackSchema.safeParse({ alertas });
  for (const v of [null, {}, { inversion: null }, { inversion: { activa: false, duracionMin: 10 } }]) {
    assert.deepEqual(parse(v).data.alertas, v);
  }
  for (const inversion of [
    { activa: true },
    { duracionMin: 15 },
    { activa: true, duracionMin: 0 },
    { activa: true, duracionMin: 2.5 },
  ]) {
    assert.equal(parse({ inversion }).success, false, JSON.stringify(inversion));
  }
});

test("destinatarios: una lista por cliente", () => {
  const ok = (o) => m.DestinatariosLinepackSchema.safeParse(o).success;
  assert.ok(ok({ idCliente: "c", idsUsuarios: ["u1", "u2"] }));
  assert.ok(ok({ idCliente: "c", idsUsuarios: [] }));
  assert.equal(ok({ idCliente: "c" }), false);
  assert.equal(ok({ idCliente: "c", idsUsuarios: [""] }), false);
});

test("estado: distingue el invertido al activar y guarda el cambio en curso", () => {
  const base = { ...tramo, sentidoConfigurado: "a-favor", desde: "2026-12-23T12:00:00Z" };
  for (const situacion of ["sin-invertir", "invertido", "invertido-al-activar"]) {
    assert.ok(m.EstadoInversionLinepackSchema.safeParse({ ...base, situacion }).success);
  }
  assert.equal(m.EstadoInversionLinepackSchema.safeParse(base).success, false);
  assert.deepEqual(m.UpdateEstadoInversionLinepackSchema.parse({ cambioPendienteDesde: null }), {
    cambioPendienteDesde: null,
  });
});

test("alerta de inversión y vuelta: tramo, sentidos y diferencia de presión", () => {
  for (const tipo of ["Inversión de flujo en tramo", "Vuelta al sentido configurado en tramo"]) {
    const alerta = {
      tipo,
      idCliente: "c",
      codigoTramoLinepack: tramo.codigo,
      timestamp: "2026-12-23T12:05:00Z",
      valores: { sentidoAnterior: "a-favor", sentidoNuevo: "en-contra", diferenciaPresionBar: 0.12 },
    };
    assert.deepEqual(m.CreateAlertaSchema.parse(alerta), alerta);
    assert.deepEqual(m.UpdateAlertaSchema.parse(alerta), alerta);
  }
});

test("push, registro y campanita llevan el tramo", () => {
  const codigoTramoLinepack = tramo.codigo;
  for (const tipoAlerta of ["Linepack - Inversión de flujo", "Linepack - Vuelta al sentido configurado"]) {
    const push = m.EnvioPushSchema.parse({
      idsUsuarios: ["u1"],
      idCliente: "c",
      tipo: "alerta",
      alerta: { tipoAlerta, codigoTramoLinepack },
      registro: { origen: "linepack", codigoTramoLinepack, reglas: [{ tipo: "destinatariosLinepack" }] },
    });
    assert.equal(push.alerta.codigoTramoLinepack, codigoTramoLinepack);
    assert.equal(push.registro.codigoTramoLinepack, codigoTramoLinepack);
  }
  for (const schema of [m.AvisoEnviadoSchema, m.NotificacionSchema, m.CreateNotificacionSchema]) {
    const r = schema.parse({
      idUsuario: "u1",
      titulo: "t",
      mensaje: "m",
      canal: "campanita",
      resultado: "enviado",
      codigoTramoLinepack,
    });
    assert.equal(r.codigoTramoLinepack, codigoTramoLinepack);
  }
});
