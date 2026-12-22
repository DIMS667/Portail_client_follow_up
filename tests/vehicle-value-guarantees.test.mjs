import assert from "node:assert/strict";
import test from "node:test";
import { carRenewalVehicle, mapRenewableContract } from "../src/services/contract-renewal.ts";

test("la valeur neuve suit le véhicule lors du renouvellement", () => {
  const contract = mapRenewableContract({ id: "auto", reference: "CTR-AUTO", date_expiration: "2026-12-31",
    sous_type_automobile: "voiture", vehicule: { marque: "Toyota", usage: "cat1_tourisme", valeur_neuve: 10000000, valeur_estimee: 6000000 } });
  assert.ok(contract);
  assert.equal(carRenewalVehicle(contract).newValue, "10000000");
  assert.equal(carRenewalVehicle(contract).estimatedValue, "6000000");
});
