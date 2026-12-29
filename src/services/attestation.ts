// Informations demandées par l'ASAC pour éditer l'attestation d'assurance (codes : backend/partage/asac.py).
import type { AutomobilePartySnapshot, AutoVehicleUsage } from "../types/domain";

export const carGenres: Record<string, string> = {
  GV04: "Voiture (4 roues)", GV02: "Camionnette", GV07: "Fourgonnette", GV01: "Camion", GV06: "Car",
  GV12: "Tracteur routier", GV10: "Semi-remorque", GV08: "Remorque", GV11: "Tracteur agricole", GV05: "Engin de chantier",
};
export const motoGenres: Record<string, string> = { GV03: "Cyclomoteur (2 ou 3 roues)", GV09: "Scooter" };
export const carTypes: Record<string, string> = {
  TV10: "Véhicule particulier (3,5 tonnes au maximum)",
  TV09: "Véhicule de tourisme (9 places au maximum, avec chauffeur)",
  TV11: "Véhicule utilitaire (van, fourgonnette, camionnette, camion, tracteur)",
  TV06: "Taxi urbain (VTC compris)",
  TV05: "Taxi communal",
  TV04: "Mini-car (9 à 40 passagers, sans compter le chauffeur)",
  TV02: "Autocar (plus de 41 passagers, sans compter le chauffeur)",
  TV07: "Véhicule d'auto-école",
  TV12: "Voiture de location",
  TV01: "Ambulance",
  TV03: "Corbillard",
  TV08: "Véhicule de service public (État, ramassage d'ordures)",
};
/** Un seul type existe pour une moto : il est rempli sans poser la question. */
export const MOTO_TYPE = "TV13";

const genreByUsage: Partial<Record<AutoVehicleUsage, string>> = {
  cat1_tourism: "GV04", cat4a_city_taxi: "GV04", cat4b_interurban_transport: "GV06", cat4c_staff_students_transport: "GV06",
  cat9_mobile_construction: "GV05", cat10c_agricultural_forestry_tractors: "GV11",
};
const typeByUsage: Partial<Record<AutoVehicleUsage, string>> = {
  cat1_tourism: "TV10", cat2_product_transport: "TV11", cat3_transport: "TV11", cat4a_city_taxi: "TV06",
  cat7_driving_school: "TV07", cat8_rental: "TV12", cat10b_public_authorities: "TV08",
};

type VehicleHints = { usage: AutoVehicleUsage | ""; seatCount: string; asacGenre: string; asacType: string };

function proposedType({ usage, seatCount }: VehicleHints) {
  if (usage === "cat4b_interurban_transport" || usage === "cat4c_staff_students_transport") {
    const passengers = Number(seatCount || 0) - 1;
    return passengers > 41 ? "TV02" : passengers >= 9 && passengers <= 40 ? "TV04" : "";
  }
  return usage ? typeByUsage[usage] ?? "" : "";
}
const proposedGenre = ({ usage }: VehicleHints) => usage ? genreByUsage[usage] ?? "" : "";

/** Propose le genre et le type quand l'usage ou les places changent, sans écraser un choix encore valable. */
export function withAsacProposals<T extends VehicleHints>(before: T, after: T): T {
  const next = { ...after };
  if (proposedGenre(before) !== proposedGenre(after)) next.asacGenre = proposedGenre(after);
  if (proposedType(before) !== proposedType(after)) next.asacType = proposedType(after);
  return next;
}

/** Remplit seulement ce qui est vide : brouillon ou contrat antérieur à ces questions. */
export const completeAsac = <T extends VehicleHints>(vehicle: T): T =>
  ({ ...vehicle, asacGenre: vehicle.asacGenre || proposedGenre(vehicle), asacType: vehicle.asacType || proposedType(vehicle) });

/** L'ASAC exige le poids total pour le transport de marchandises (catégories 2 et 3). */
export const requiresWeights = (usage: AutoVehicleUsage | "") => usage === "cat2_product_transport" || usage === "cat3_transport";

export interface VehicleAttestation {
  asacGenre: string; asacType: string; payloadWeight: string; emptyWeight: string; trailerRegistration: string;
}
export const emptyVehicleAttestation: VehicleAttestation = { asacGenre: "", asacType: "", payloadWeight: "", emptyWeight: "", trailerRegistration: "" };

export function validateVehicleAttestation(vehicle: VehicleAttestation & { usage: string; hasTrailer: boolean | null }, moto: boolean) {
  const errors: Record<string, string> = {};
  if (!(vehicle.asacGenre in (moto ? motoGenres : carGenres))) errors["vehicle-asac-genre"] = "Choisissez le genre du véhicule.";
  if (!moto && !(vehicle.asacType in carTypes)) errors["vehicle-asac-type"] = "Choisissez le type du véhicule.";
  if (!moto && requiresWeights(vehicle.usage as AutoVehicleUsage)) {
    const weight = (value: string, minimum: number) => /^\d+$/.test(value) && Number(value) >= minimum && Number(value) <= 100000;
    if (!weight(vehicle.payloadWeight, 0)) errors["vehicle-payload-weight"] = "Indiquez la charge utile en kilogrammes (carte grise).";
    if (!weight(vehicle.emptyWeight, 1)) errors["vehicle-empty-weight"] = "Indiquez le poids à vide en kilogrammes (carte grise).";
  }
  if (vehicle.hasTrailer && !vehicle.trailerRegistration.trim()) errors["vehicle-trailer-registration"] = "Indiquez l’immatriculation de la remorque.";
  return errors;
}

/** Valeurs envoyées, sans les réponses devenues inutiles (remorque retirée, autre usage). */
export function vehicleAttestationData(vehicle: VehicleAttestation & { usage: string; hasTrailer: boolean | null }, moto: boolean) {
  const weights = !moto && requiresWeights(vehicle.usage as AutoVehicleUsage);
  return {
    asacGenre: vehicle.asacGenre,
    asacType: moto ? MOTO_TYPE : vehicle.asacType,
    payloadWeight: weights ? Number(vehicle.payloadWeight) : null,
    emptyWeight: weights ? Number(vehicle.emptyWeight) : null,
    trailerRegistration: vehicle.hasTrailer ? vehicle.trailerRegistration.trim().toUpperCase() : null,
  };
}

export interface PartyAttestation { birthDate: string; phone: string; occupation: string; taxId: string; city: string }
export type PartyField = keyof PartyAttestation;
export interface PartiesAttestation { subscriberKey: string; insuredKey: string; subscriber: PartyAttestation; insured: PartyAttestation }

const emptyParty: PartyAttestation = { birthDate: "", phone: "", occupation: "", taxId: "", city: "" };
export const emptyParties: PartiesAttestation = { subscriberKey: "", insuredKey: "", subscriber: emptyParty, insured: emptyParty };

/** Reprend le brouillon seulement s'il concerne les mêmes personnes ; sinon, repart de leurs coordonnées connues. */
export function initialParties(saved: PartiesAttestation | undefined, subscriber: AutomobilePartySnapshot, insured: AutomobilePartySnapshot): PartiesAttestation {
  const key = (person: AutomobilePartySnapshot) => `${person.lastName} ${person.firstName} ${person.email}`.trim();
  const party = (person: AutomobilePartySnapshot, draft?: PartyAttestation): PartyAttestation =>
    draft ? { ...emptyParty, ...draft } : { ...emptyParty, phone: person.phone, city: person.city };
  return {
    subscriberKey: key(subscriber), insuredKey: key(insured),
    subscriber: party(subscriber, saved?.subscriberKey === key(subscriber) ? saved.subscriber : undefined),
    insured: party(insured, saved?.insuredKey === key(insured) ? saved.insured : undefined),
  };
}

/** Questions à poser : celles déjà répondues pour le conducteur ne sont pas répétées. */
export function partyFields(role: "subscriber" | "insured", insuringOther: boolean, subscriberDrives: boolean): PartyField[] {
  if (role === "insured") return insuringOther ? ["birthDate", "phone", "occupation", "taxId", "city"] : [];
  if (subscriberDrives) return ["taxId", "city"];
  return insuringOther ? ["occupation", "taxId", "city"] : ["birthDate", "occupation", "taxId", "city"];
}

export const partyFieldId = (role: "subscriber" | "insured", field: PartyField) => `party-${role}-${field.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}`;

export function validateParties(parties: PartiesAttestation, insuringOther: boolean, subscriberDrives: boolean, today: string) {
  const errors: Record<string, string> = {};
  const messages: Record<PartyField, string> = {
    birthDate: "Indiquez une date de naissance valide, antérieure à aujourd’hui.",
    phone: "Indiquez un numéro de téléphone valide.",
    occupation: "Choisissez la profession dans la liste.",
    taxId: "Renseignez le NIU : il est obligatoire pour l’attestation.",
    city: "Renseignez la ville.",
  };
  for (const role of ["subscriber", "insured"] as const) {
    for (const field of partyFields(role, insuringOther, subscriberDrives)) {
      const value = parties[role][field].trim();
      const valid = field === "birthDate" ? /^\d{4}-\d{2}-\d{2}$/.test(value) && value < today
        : field === "phone" ? /^\d{8,15}$/.test(value.replace(/\D/g, "")) : Boolean(value);
      if (!valid) errors[partyFieldId(role, field)] = messages[field];
    }
  }
  return errors;
}

/** Souscripteur et assuré complétés, prêts à être envoyés avec la demande. */
export function partySnapshots(
  parties: PartiesAttestation, subscriber: AutomobilePartySnapshot, insured: AutomobilePartySnapshot, insuringOther: boolean,
  driver: { isSubscriber: boolean | null; birthDate: string; occupation: string },
) {
  const own = parties.subscriber;
  const completeSubscriber: AutomobilePartySnapshot = {
    ...subscriber,
    city: own.city.trim() || subscriber.city,
    taxId: own.taxId.trim().toUpperCase(),
    birthDate: driver.isSubscriber ? driver.birthDate : insuringOther ? "" : own.birthDate,
    occupation: driver.isSubscriber ? driver.occupation : own.occupation,
  };
  if (!insuringOther) return { subscriber: completeSubscriber, insured: completeSubscriber };
  const other = parties.insured;
  return {
    subscriber: completeSubscriber,
    insured: { ...insured, phone: other.phone.trim(), city: other.city.trim(), taxId: other.taxId.trim().toUpperCase(), birthDate: other.birthDate, occupation: other.occupation },
  };
}
