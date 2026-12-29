import assert from "node:assert/strict";
import test from "node:test";
import {
  completeAsac, emptyVehicleAttestation, initialParties, partyFields, partySnapshots,
  validateParties, validateVehicleAttestation, vehicleAttestationData, withAsacProposals,
} from "../src/services/attestation.ts";

const vehicle = { usage: "", seatCount: "", hasTrailer: false, ...emptyVehicleAttestation };
const client = { firstName: "Jeanne", lastName: "Exemple", phone: "699000000", email: "a@example.com", address: "", city: "Douala" };
const proche = { firstName: "Awa", lastName: "Proche", phone: "", email: "", address: "", city: "" };

test("genre et type proposés selon l'usage, sans écraser le choix du client", () => {
  const tourisme = withAsacProposals(vehicle, { ...vehicle, usage: "cat1_tourism", seatCount: "5" });
  assert.deepEqual([tourisme.asacGenre, tourisme.asacType], ["GV04", "TV10"]);
  const corrige = withAsacProposals({ ...tourisme, asacType: "TV01" }, { ...tourisme, asacType: "TV01", seatCount: "4" });
  assert.equal(corrige.asacType, "TV01");
  assert.equal(withAsacProposals(tourisme, { ...tourisme, usage: "cat2_product_transport" }).asacGenre, "");
  const car = withAsacProposals(vehicle, { ...vehicle, usage: "cat4b_interurban_transport", seatCount: "52" });
  assert.deepEqual([car.asacGenre, car.asacType], ["GV06", "TV02"]);
  assert.equal(completeAsac({ ...vehicle, usage: "cat1_tourism", asacGenre: "GV02" }).asacGenre, "GV02");
});

test("poids et remorque exigés seulement quand ils sont utiles", () => {
  const complet = { ...vehicle, usage: "cat1_tourism", asacGenre: "GV04", asacType: "TV10" };
  assert.deepEqual(validateVehicleAttestation(complet, false), {});
  assert.deepEqual(Object.keys(validateVehicleAttestation({ ...complet, usage: "cat2_product_transport", hasTrailer: true }, false)),
    ["vehicle-payload-weight", "vehicle-empty-weight", "vehicle-trailer-registration"]);
  assert.deepEqual(validateVehicleAttestation({ ...vehicle, usage: "cat5", asacGenre: "GV09" }, true), {});
  assert.deepEqual(vehicleAttestationData({ ...complet, payloadWeight: "900", emptyWeight: "1200", trailerRegistration: "LT 1" }, false),
    { asacGenre: "GV04", asacType: "TV10", payloadWeight: null, emptyWeight: null, trailerRegistration: null });
});

test("les réponses du conducteur ne sont pas redemandées", () => {
  assert.deepEqual(partyFields("subscriber", false, true), ["taxId", "city"]);
  assert.deepEqual(partyFields("subscriber", false, false), ["birthDate", "occupation", "taxId", "city"]);
  assert.deepEqual(partyFields("insured", false, false), []);
  assert.equal(partyFields("insured", true, true).length, 5);
});

test("souscripteur au volant : naissance et profession viennent du conducteur", () => {
  const parties = initialParties(undefined, client, client);
  assert.equal(parties.subscriber.city, "Douala");
  assert.deepEqual(Object.keys(validateParties(parties, false, true, "2026-12-29")), ["party-subscriber-tax-id"]);
  parties.subscriber.taxId = " p01 ";
  const { subscriber, insured } = partySnapshots(parties, client, client, false, { isSubscriber: true, birthDate: "1990-01-01", occupation: "Médecin" });
  assert.deepEqual([subscriber.taxId, subscriber.birthDate, subscriber.occupation, subscriber.city], ["P01", "1990-01-01", "Médecin", "Douala"]);
  assert.equal(insured, subscriber);
});

test("les informations d'un proche ne passent pas à une autre personne", () => {
  const saved = initialParties(undefined, client, proche);
  saved.insured.taxId = "NIU-AWA";
  assert.equal(initialParties(saved, client, proche).insured.taxId, "NIU-AWA");
  assert.equal(initialParties(saved, client, { ...proche, firstName: "Paul" }).insured.taxId, "");
  assert.ok(validateParties(saved, true, true, "2026-12-29")["party-insured-phone"]);
});
