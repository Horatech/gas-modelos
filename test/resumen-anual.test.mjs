import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const m = require("../dist/index.js");

const ventana = { anio: 2026, desde: "2026-12-10", hasta: "2026-12-30" };
// Instantes en UTC; Argentina es UTC−3.
const ar = (dia, hora) => new Date(`${dia}T${hora}:00-03:00`);

test("ventana: valida días reales y desde ≤ hasta", () => {
  assert.ok(m.VentanaResumenAnualSchema.safeParse(ventana).success);
  assert.ok(m.VentanaResumenAnualSchema.safeParse({ ...ventana, hasta: "2026-12-10" }).success);
  assert.ok(!m.VentanaResumenAnualSchema.safeParse({ ...ventana, desde: "2026-12-31" }).success);
  assert.ok(!m.VentanaResumenAnualSchema.safeParse({ ...ventana, hasta: "2026-02-30" }).success);
  assert.ok(!m.VentanaResumenAnualSchema.safeParse({ ...ventana, desde: "10/12/2026" }).success);
  assert.ok(!m.VentanaResumenAnualSchema.safeParse({ ...ventana, anio: 2026.5 }).success);
  assert.ok(!m.VentanaResumenAnualSchema.safeParse({ desde: "2026-12-10", hasta: "2026-12-30" }).success);
});

test("ventana en la config del cliente", () => {
  const r = m.ConfigClienteSchema.safeParse({ resumenAnual: ventana });
  assert.ok(r.success);
  assert.deepEqual(r.data.resumenAnual, ventana);
  assert.ok(!m.ConfigClienteSchema.safeParse({ resumenAnual: { ...ventana, desde: "2027-01-01" } }).success);
  assert.ok(m.ConfigClienteSchema.safeParse({}).success);
  // null: así la borra gas-web-admin (el merge de config es shallow).
  assert.ok(m.ConfigClienteSchema.safeParse({ resumenAnual: null }).success);
  assert.equal(m.estadoVentanaResumenAnual(null, ar("2026-12-11", "10:00")), "sin");
});

test("diaArgentina: corta a la medianoche de Argentina, no de UTC", () => {
  assert.equal(m.diaArgentina(ar("2026-12-09", "23:59")), "2026-12-09");
  assert.equal(m.diaArgentina(ar("2026-12-10", "00:00")), "2026-12-10");
  // 01:00 UTC del 31-dic es todavía el 30-dic en Argentina.
  assert.equal(m.diaArgentina(new Date("2026-12-31T01:00:00Z")), "2026-12-30");
});

test("estadoVentanaResumenAnual: bordes inclusive y sin ventana", () => {
  assert.equal(m.estadoVentanaResumenAnual(undefined, ar("2026-12-11", "10:00")), "sin");
  assert.equal(m.estadoVentanaResumenAnual({ ...ventana, desde: "x" }, ar("2026-12-11", "10:00")), "sin");
  assert.equal(m.estadoVentanaResumenAnual(ventana, ar("2026-12-09", "23:59")), "antes");
  assert.equal(m.estadoVentanaResumenAnual(ventana, ar("2026-12-10", "00:00")), "abierta");
  assert.equal(m.estadoVentanaResumenAnual(ventana, ar("2026-12-30", "23:59")), "abierta");
  assert.equal(m.estadoVentanaResumenAnual(ventana, ar("2026-12-31", "00:00")), "despues");
});

test("preguntaResumenAnual", () => {
  assert.equal(m.preguntaResumenAnual(2026), "¿Cómo fue mi 2026?");
});

test("conNombreAsistente: nombre del cliente, genérico y al empezar una oración", () => {
  assert.equal(m.conNombreAsistente("Vos y {asistente}", "Camuzzín"), "Vos y Camuzzín");
  assert.equal(m.conNombreAsistente("{asistente} en la app", "Camuzzín"), "Camuzzín en la app");
  assert.equal(m.conNombreAsistente("Vos y {asistente}", "Asistente"), "Vos y el asistente");
  assert.equal(m.conNombreAsistente("Vos y {asistente}", " asistente "), "Vos y el asistente");
  assert.equal(m.conNombreAsistente("{asistente} en la app", "Asistente"), "El asistente en la app");
  assert.equal(m.conNombreAsistente("Gracias. {asistente} ya busca", ""), "Gracias. El asistente ya busca");
  assert.equal(m.conNombreAsistente("¿{asistente} te sirvió?", undefined), "¿El asistente te sirvió?");
  assert.equal(
    m.conNombreAsistente("Desde el 26-nov, {asistente} busca; {asistente} también", "INSIDEbot"),
    "Desde el 26-nov, INSIDEbot busca; INSIDEbot también",
  );
  assert.equal(m.conNombreAsistente("sin marca", "Camuzzín"), "sin marca");
});

const portada = { id: "portada", titulo: "Tu 2026", frase: "34 días con actividad registrada" };
const cambios = {
  id: "cambios",
  titulo: "Lo que cambiaste",
  cifra: { valor: 592 },
  frase: "cambios desde el 14 de septiembre",
  items: ["alertas cerradas", "equipos asignados"],
  ranking: "4.º de 98 usuarios",
};

test("resumen: disponible con tarjetas, o no disponible", () => {
  const ok = { disponible: true, anio: 2026, variante: "personal", cuentaDesde: "2026-06-02", hasta: "2026-12-11", tarjetas: [portada, cambios] };
  assert.ok(m.ResumenAnualSchema.safeParse(ok).success);
  assert.ok(m.ResumenAnualSchema.safeParse({ disponible: false }).success);
  // «Contando lo nuevo»: sin cifras del usuario ni desde cuándo cuenta.
  const nuevo = { id: "novedades", titulo: "Lo nuevo", frase: "Lo que llegó este año", items: ["Mis avisos"] };
  assert.ok(m.ResumenAnualSchema.safeParse({ ...ok, variante: "novedades", cuentaDesde: undefined, tarjetas: [portada, nuevo] }).success);

  assert.ok(!m.ResumenAnualSchema.safeParse({ ...ok, tarjetas: [cambios, portada] }).success, "la portada va primero");
  assert.ok(!m.ResumenAnualSchema.safeParse({ ...ok, tarjetas: [portada, cambios, cambios] }).success, "sin repetir");
  assert.ok(!m.ResumenAnualSchema.safeParse({ ...ok, tarjetas: [] }).success);
  assert.ok(!m.ResumenAnualSchema.safeParse({ ...ok, tarjetas: [portada, { ...cambios, frase: " " }] }).success);
  assert.ok(!m.ResumenAnualSchema.safeParse({ ...ok, tarjetas: [portada, { ...cambios, id: "otra" }] }).success);
  assert.ok(!m.ResumenAnualSchema.safeParse({ ...ok, tarjetas: [portada, { ...cambios, chips: ["a", "b", "c", "d"] }] }).success);
  assert.ok(!m.ResumenAnualSchema.safeParse({ ...ok, variante: "otra" }).success);
  assert.ok(!m.ResumenAnualSchema.safeParse({ ...ok, hasta: "2026-13-01" }).success);
  assert.ok(!m.ResumenAnualSchema.safeParse({ disponible: true }).success);
});

test("bloque resumen-anual: sólo el año, sin cifras", () => {
  const b = { id: "r1", tipo: "resumen-anual", titulo: "Tu 2026", version: 1, anio: 2026 };
  assert.ok(m.TIPOS_BLOQUE_ASISTENTE.includes("resumen-anual"));
  assert.ok(m.BloqueAsistenteSchema.safeParse(b).success);
  assert.ok(!m.BloqueAsistenteSchema.safeParse({ ...b, anio: undefined }).success);
  assert.ok(m.BloquesRespuestaSchema.safeParse([b]).success);
});

test("mejora de un 👎: aparte de la valoración y fuera del alta", () => {
  const base = {
    idCliente: "c", idUsuario: "u", idConversacion: "k", pregunta: "¿Dónde está SML-270076?", resultado: "ok",
    valoracion: { voto: "negativo", comentario: "no lo encontró" },
  };
  const mejora = { frase: "busca un equipo por su número de serie", fecha: "2026-11-26", ref: "repaso 25-nov" };
  const r = m.ConsultaAsistenteSchema.safeParse({ ...base, mejora });
  assert.ok(r.success);
  assert.deepEqual(r.data.mejora, mejora);
  assert.ok(m.ConsultaAsistenteSchema.safeParse({ ...base, mejora: { frase: "x", fecha: "2026-11-26" } }).success);
  assert.ok(!m.ConsultaAsistenteSchema.safeParse({ ...base, mejora: { ...mejora, fecha: "26-nov" } }).success);
  assert.ok(!m.ConsultaAsistenteSchema.safeParse({ ...base, mejora: { ...mejora, frase: "  " } }).success);
  assert.ok(!m.ConsultaAsistenteSchema.safeParse({ ...base, mejora: { ...mejora, frase: "x".repeat(201) } }).success);
  // El alta no la lleva: strip la saca.
  const alta = m.CreateConsultaAsistenteSchema.parse({ ...base, valoracion: undefined, mejora });
  assert.equal(alta.mejora, undefined);
});
