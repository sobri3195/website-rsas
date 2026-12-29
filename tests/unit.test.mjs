/**
 * Uji cepat logika murni yang dipakai alur kritis — tanpa jaringan.
 *   node --test tests/unit.test.mjs
 */
import test from "node:test";
import assert from "node:assert/strict";

import { gradeFor, qualityClass } from "../src/data/quality-seed.js";
import { currentMonth, monthLabel, monthList, shiftMonth, skmRecap } from "../src/lib/manajerial.js";
import { localDate } from "../src/lib/local-date.js";

test("gradeFor mengikuti matriks 5×5 (skor dampak × probabilitas)", () => {
  assert.equal(gradeFor(5, 5), "merah");
  assert.equal(gradeFor(3, 5), "merah"); // 15
  assert.equal(gradeFor(3, 3), "kuning"); // 9
  assert.equal(gradeFor(2, 4), "kuning"); // 8
  assert.equal(gradeFor(2, 2), "hijau"); // 4
  assert.equal(gradeFor(1, 2), "biru"); // 2
  assert.equal(gradeFor("3", "3"), "kuning", "nilai string dari form tetap dihitung");
});

test("qualityClass memakai ambang PermenPANRB 14/2017", () => {
  assert.equal(qualityClass(88.31).code, "A");
  assert.equal(qualityClass(88.3).code, "B");
  assert.equal(qualityClass(76.61).code, "B");
  assert.equal(qualityClass(76.6).code, "C");
  assert.equal(qualityClass(65).code, "C");
  assert.equal(qualityClass(64.99).code, "D");
});

test("skmRecap: IKM, responden, per unsur, dan penyaringan bulan", () => {
  const thisMonth = currentMonth();
  const previous = shiftMonth(thisMonth, -1);
  const row = (id, unit, ikm, date, answers = {}) => ({ id, unit, unitLabel: unit, ikm, date, answers });

  const responses = [
    row("a", "igd", 100, `${thisMonth}-05`, { u1: 4, u2: 4 }),
    row("b", "igd", 50, `${thisMonth}-06`, { u1: 2, u2: 3 }),
    row("c", "poliklinik", 80, `${previous}-20`, { u1: 4, u2: 4 }),
  ];

  const recap = skmRecap(responses, { from: thisMonth, to: thisMonth });
  assert.equal(recap.respondents, 2);
  assert.equal(recap.ikm, 75);
  assert.equal(recap.quality.code, "C");
  assert.equal(recap.byMonth.length, 1);
  assert.equal(recap.byMonth[0].respondents, 2);
  assert.equal(recap.byQuestion.find((item) => item.id === "u1").average, 3);
  assert.equal(recap.byQuestion.find((item) => item.id === "u2").average, 3.5);
  assert.equal(recap.units.length, 2, "daftar unit tetap dari seluruh data (untuk filter)");

  const igdOnly = skmRecap(responses, { unit: "igd" });
  assert.deepEqual(igdOnly.byUnit.map((unit) => unit.unit), ["igd"]);
  assert.equal(igdOnly.byUnit[0].respondents, 2);
});

test("currentMonth aman pada 00:00–06:59 tanggal 1 (tidak jatuh ke bulan lalu)", () => {
  // Dibangun dari komponen waktu lokal supaya uji tidak bergantung TZ mesin.
  for (const hour of [0, 3, 6]) {
    const date = new Date(2026, 11, 1, hour, 30);
    assert.equal(currentMonth(date), "2026-12", `pukul ${hour}:30 waktu lokal`);
    if (date.getTimezoneOffset() === -420) {
      // WIB: implementasi lama (potong toISOString) akan menghasilkan 2026-11.
      assert.notEqual(currentMonth(date), date.toISOString().slice(0, 7));
    }
  }
  assert.equal(currentMonth(new Date(2026, 11, 1, 7, 0)), "2026-12");
  assert.equal(monthLabel(currentMonth(new Date(2026, 11, 1, 0, 30))), "Des 2026");
});

test("monthLabel memetakan kunci bulan tanpa bergeser", () => {
  assert.equal(monthLabel("2026-01"), "Jan 2026");
  assert.equal(monthLabel("2026-08"), "Agu 2026");
  assert.equal(monthLabel("2026-12"), "Des 2026");
  assert.equal(monthLabel(""), "");
});

test("shiftMonth & monthList melewati batas tahun", () => {
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2026-03", -14), "2025-01");
  assert.deepEqual(monthList("2025-11", "2026-02"), ["2025-11", "2025-12", "2026-01", "2026-02"]);
});

test("localDate memakai kalender lokal, bukan UTC", () => {
  const instant = new Date("2026-11-30T17:30:00Z");
  assert.equal(currentMonth(instant), localDate(instant).slice(0, 7));
  if (instant.getTimezoneOffset() === -420) {
    // WIB (UTC+7): 00:30 tanggal 1 Desember, sedangkan UTC masih 30 November.
    assert.equal(localDate(instant), "2026-12-01");
    assert.notEqual(localDate(instant), instant.toISOString().slice(0, 10));
  } else {
    console.log("  (lewati cek WIB: zona waktu mesin bukan UTC+7)");
  }
});

test("nomor HP tiket: diingat per tab, hanya nomor wajar, dan tahan storage rusak", async () => {
  const store = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
  };
  const { rememberTicketPhone, recallTicketPhone } = await import("../src/lib/appointment-phone.js");

  rememberTicketPhone("0812-3456-7890");
  assert.equal(recallTicketPhone(), "081234567890", "nomor disimpan dalam bentuk digit saja");

  rememberTicketPhone("0812");
  assert.equal(recallTicketPhone(), "081234567890", "nomor terlalu pendek tidak menimpa yang sah");

  globalThis.sessionStorage = {
    getItem: () => {
      throw new Error("storage diblokir");
    },
    setItem: () => {
      throw new Error("storage diblokir");
    },
  };
  assert.doesNotThrow(() => rememberTicketPhone("081234567890"));
  assert.equal(recallTicketPhone(), "", "storage rusak tidak boleh melempar error");
});
