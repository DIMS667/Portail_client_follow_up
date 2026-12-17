import assert from "node:assert/strict";
import test from "node:test";
import { erreurDate, isoVersTexte, masquerDate, texteVersIso } from "../src/services/dates-fr.ts";

test("les barres s'ajoutent pendant la frappe", () => {
  assert.equal(masquerDate("0710"), "07/10");
  assert.equal(masquerDate("07102027"), "07/10/2027");
  assert.equal(masquerDate("07-10-20279"), "07/10/2027");
});

test("conversion JJ/MM/AAAA et AAAA-MM-JJ", () => {
  assert.equal(isoVersTexte("2027-04-14"), "14/04/2027");
  assert.equal(texteVersIso("14/04/2027"), "2027-04-14");
  assert.equal(texteVersIso("31/02/2027"), "");
});

test("bornes et date incomplète", () => {
  assert.match(erreurDate("14/04"), /JJ\/MM\/AAAA/);
  assert.equal(erreurDate("01/01/2020", { min: "2026-12-17" }), "la date doit être le 17/12/2026 ou après");
});
