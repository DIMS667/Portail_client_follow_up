import type { AutoGuarantee, AutoVehicleUsage, Offer } from "../types/domain";
import { formatFcfa } from "./portal-service";

// Garanties dont le prix est un pourcentage de la valeur du véhicule. Les taux restent sur le serveur.
const ON_NEW_VALUE: AutoGuarantee[] = ["glass_outside_all_risk", "glass_and_light_blocks", "third_party_collision", "all_accident_damage"];
const ON_ESTIMATED_VALUE: AutoGuarantee[] = ["fire", "fire_and_electrical_risks", "robbery", "total_theft", "total_partial_theft", "advance_on_recours"];

export const VEHICLE_VALUE_ERROR = "Indiquez une valeur positive ou laissez ce champ vide.";

/** Seules les catégories 1 à 3 ont des prix automatiques pour ces garanties. */
export function valuesUsedForPrice(guarantees: AutoGuarantee[], usage: AutoVehicleUsage | "") {
  const priced = /^cat[123]_/.test(usage);
  return {
    newValue: priced && guarantees.some((item) => ON_NEW_VALUE.includes(item)),
    estimatedValue: priced && guarantees.some((item) => ON_ESTIMATED_VALUE.includes(item)),
  };
}

export function isOptionalVehicleValue(value: string): boolean {
  return !value || (Number.isInteger(Number(value)) && Number(value) > 0 && Number(value) <= 2_000_000_000);
}

/** Les dommages tous accidents comprennent déjà le bris de glaces. */
export function toggleVehicleGuarantee(guarantees: AutoGuarantee[], guarantee: AutoGuarantee, chosen: boolean): AutoGuarantee[] {
  const others = guarantees.filter((item) => item !== guarantee);
  if (guarantee !== "all_accident_damage") return chosen ? [...others, guarantee] : others;
  const withoutGlass = others.filter((item) => item !== "glass_all_risk" && (!chosen || item !== "glass_outside_all_risk"));
  return chosen ? [...withoutGlass, guarantee, "glass_all_risk"] : withoutGlass;
}

export const glassLocked = (guarantees: AutoGuarantee[]) =>
  guarantees.includes("all_accident_damage") || !guarantees.includes("glass_all_risk");

export function deductibleSummary(offer: Pick<Offer, "deductible" | "pricingBreakdown">): string {
  if (offer.deductible > 0) return formatFcfa(offer.deductible);
  return offer.pricingBreakdown?.guarantees.some((item) => item.deductible) ? "Selon la garantie" : "Aucune";
}
