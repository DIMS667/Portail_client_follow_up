import { estSaisieBackoffice, appelerSaisieBackoffice } from "./saisie-backoffice";
import { beneficiaryFromApi, beneficiaryToApi, type BeneficiaryApi } from "./request-beneficiary";
import type {
  AutoGuarantee,
  AutoRequestType,
  AutoVehicleUsage,
  AutomobileDriver,
  AutomobileInsuranceRequestData,
  AutomobilePartySnapshot,
  InsuranceRequest,
  MotoGuarantee,
  MotoInsuranceRequestData,
  RequestStatus,
  StatusEvent,
  VehicleAttestationData,
} from "../types/domain";
import { ErreurApi } from "./authentication-api";
import { mapRenewableContract, type RenewableContract } from "./contract-renewal";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL
  || (import.meta.env.DEV ? "http://127.0.0.1:8000" : "https://api.followupassurance.com"))
  .replace(/\/+$/, "");
const DEMANDES_BASE_URL = `${API_BASE_URL}/api/v1/frontoffice/demandes/automobile`;

const besoinsVersApi: Record<AutoRequestType, string> = {
  new_vehicle: "nouveau_vehicule",
  renewal: "renouvellement",
  other: "autre",
  switch_insurer: "autre",
  advice: "autre",
};
const besoinsDepuisApi: Record<string, AutoRequestType> = {
  nouveau_vehicule: "new_vehicle",
  renouvellement: "renewal",
  autre: "other",
};
const usagesVoitureVersApi: Record<AutoVehicleUsage, string> = {
  cat1_tourism: "cat1_tourisme",
  cat2_product_transport: "cat2_transport_produits",
  cat3_transport: "cat3_transport_marchandises_tiers",
  cat4a_city_taxi: "cat4a_taxi_ville",
  cat4b_interurban_transport: "cat4b_transport_interurbain",
  cat4c_staff_students_transport: "cat4c_transport_personnel_eleves",
  cat7_driving_school: "cat7_enseignement_conduite",
  cat8_rental: "cat8_location",
  cat9_mobile_construction: "cat9_engins_chantier",
  cat10a_special: "cat10a_vehicules_speciaux",
  cat10b_public_authorities: "cat10b_collectivites_publiques",
  cat10c_agricultural_forestry_tractors: "cat10c_tracteurs_agricoles_forestiers",
  personal: "cat1_tourisme",
  professional: "cat1_tourisme",
  transport: "cat3_transport_marchandises_tiers",
  other: "cat1_tourisme",
};
const usagesVoitureDepuisApi: Record<string, AutoVehicleUsage> = {
  cat1_tourisme: "cat1_tourism",
  cat1_professionnel: "cat1_tourism",
  cat2_transport_produits: "cat2_product_transport",
  cat3_transport_marchandises_tiers: "cat3_transport",
  cat4a_taxi_ville: "cat4a_city_taxi",
  cat4b_transport_interurbain: "cat4b_interurban_transport",
  cat4b_transport_urbain: "cat4a_city_taxi",
  cat4c_transport_personnel_eleves: "cat4c_staff_students_transport",
  cat7_enseignement_conduite: "cat7_driving_school",
  cat8_location: "cat8_rental",
  cat9_engins_chantier: "cat9_mobile_construction",
  cat10a_vehicules_speciaux: "cat10a_special",
  cat10b_collectivites_publiques: "cat10b_public_authorities",
  cat10c_tracteurs_agricoles_forestiers: "cat10c_agricultural_forestry_tractors",
};
const garantiesVersApi: Record<AutoGuarantee | MotoGuarantee, string> = {
  civil_liability: "responsabilite_civile",
  driver_personal_accident: "individuelle_accidents_conducteur",
  ipt: "ipt",
  defense_and_recours: "defense_et_recours",
  glass_all_risk: "bris_glaces_tous_risques",
  glass_outside_all_risk: "bris_glaces_hors_tous_risques",
  glass_and_light_blocks: "bris_glaces_blocs_feux",
  third_party_collision: "tierce_collision",
  all_accident_damage: "dommages_tous_accidents",
  fire: "incendie",
  fire_and_electrical_risks: "incendie_risques_electriques",
  robbery: "vol_braquage",
  total_theft: "vol_total",
  total_partial_theft: "vol_total_partiel",
  repair_assistance: "assistance_reparation",
  advance_on_recours: "avance_sur_recours",
};
const garantiesDepuisApi = Object.fromEntries(
  Object.entries(garantiesVersApi).map(([portail, api]) => [api, portail]),
) as Record<string, AutoGuarantee | MotoGuarantee>;
const statutsDepuisApi: Record<string, RequestStatus> = {
  nouvelle: "new",
  en_analyse: "under_review",
  propositions_disponibles: "proposals_available",
  offre_selectionnee: "offer_selected",
  documents_requis: "documents_required",
  paiement_en_attente: "payment_pending",
  contrat_en_preparation: "policy_issuing",
  police_disponible: "policy_available",
  finalisee: "completed",
};

interface PersonneApi {
  prenom: string;
  nom: string;
  telephone: string;
  adresse_email: string | null;
  adresse: string;
  ville: string;
  date_naissance?: string | null;
  profession?: string;
  nui?: string;
}

interface DocumentDemandeApi {
  id: string;
  titre: string;
  nom_fichier?: string | null;
  type: string;
  dossier: string;
  statut: "requis" | "recu" | "en_verification" | "valide" | "correction_requise";
  date?: string | null;
}

const statutsDocumentsVersApi = {
  required: "requis",
  received: "recu",
  reviewing: "en_verification",
  validated: "valide",
  correction_required: "correction_requise",
} as const;
const statutsDocumentsDepuisApi = Object.fromEntries(
  Object.entries(statutsDocumentsVersApi).map(([portail, api]) => [api, portail]),
) as Record<DocumentDemandeApi["statut"], "required" | "received" | "reviewing" | "validated" | "correction_required">;

interface DemandeAutomobileApi {
  beneficiaire?: BeneficiaryApi | null;
  id: string;
  reference: string;
  sous_type_automobile: "voiture" | "moto_deux_trois_roues";
  mode_preparation: "saisie_directe" | "delegation_courtier";
  message_delegation?: string | null;
  type_besoin?: string | null;
  contrat_a_renouveler_id?: string | null;
  precision_autre_besoin?: string | null;
  souscripteur?: PersonneApi | null;
  assure?: PersonneApi | null;
  conducteur?: {
    est_souscripteur: boolean;
    prenoms?: string | null;
    nom?: string | null;
    date_naissance?: string | null;
    telephone?: string | null;
    profession?: string | null;
    categorie_professionnelle?: AutomobileDriver["occupationCategory"] | null;
    numero_permis?: string | null;
    categorie_permis?: string | null;
    permis_delivre_le?: string | null;
    permis_valide_jusqu_au?: string | null;
  } | null;
  vehicule?: Record<string, unknown> | null;
  couverture?: {
    duree_mois: 2 | 3 | 4 | 6 | 8 | 12;
    date_effet_souhaitee?: string | null;
    date_effet_inconnue: boolean;
    garanties: string[];
  } | null;
  possede_vignette?: boolean | null;
  possede_dta?: boolean | null;
  documents: DocumentDemandeApi[];
  statut: string;
  cree_le: string;
  historique_statuts: Array<{ statut: string; cree_le: string }>;
  courtier?: {
    id: string;
    nom_complet: string;
    adresse_email: string;
    numero_telephone: string;
    role: "gestionnaire" | "admin" | "super_admin";
  } | null;
}

const chaineStatuts: Array<{ statut: string; libelle: string }> = [
  { statut: "nouvelle", libelle: "Demande envoyée" },
  { statut: "en_analyse", libelle: "Analyse du dossier" },
  { statut: "propositions_disponibles", libelle: "Propositions disponibles" },
  { statut: "offre_selectionnee", libelle: "Offre sélectionnée" },
  { statut: "documents_requis", libelle: "Informations à compléter" },
  { statut: "paiement_en_attente", libelle: "Échange avec le gestionnaire" },
  { statut: "contrat_en_preparation", libelle: "Contrat en préparation" },
  { statut: "police_disponible", libelle: "Police disponible" },
  { statut: "finalisee", libelle: "Demande terminée" },
];

function personneVersApi(personne: AutomobilePartySnapshot): PersonneApi {
  return {
    prenom: personne.firstName,
    nom: personne.lastName || personne.firstName,
    telephone: personne.phone,
    adresse_email: personne.email,
    adresse: personne.address,
    ville: personne.city,
    date_naissance: personne.birthDate || null,
    profession: personne.occupation ?? "",
    nui: personne.taxId ?? "",
  };
}

/** Genre, type, poids et remorque de l'attestation. */
const attestationVersApi = (vehicule: VehicleAttestationData) => ({
  genre_asac: vehicule.asacGenre || null,
  type_asac: vehicule.asacType || null,
  charge_utile_kg: vehicule.payloadWeight ?? null,
  poids_vide_kg: vehicule.emptyWeight ?? null,
  immatriculation_remorque: vehicule.trailerRegistration || null,
});

function personneDepuisApi(personne: PersonneApi) {
  return {
    firstName: personne.prenom,
    lastName: personne.nom,
    phone: personne.telephone,
    email: personne.adresse_email ?? "",
    address: personne.adresse,
    city: personne.ville,
    birthDate: personne.date_naissance ?? undefined,
    occupation: personne.profession || undefined,
    taxId: personne.nui || undefined,
  };
}

function conducteurVersApi(conducteur: AutomobileDriver) {
  return {
    est_souscripteur: conducteur.isSubscriber,
    prenoms: conducteur.firstNames,
    nom: conducteur.lastName,
    date_naissance: conducteur.birthDate,
    telephone: conducteur.phone,
    profession: conducteur.occupation,
    categorie_professionnelle: conducteur.occupationCategory,
    numero_permis: conducteur.licenceNumber,
    categorie_permis: conducteur.licenceCategory,
    permis_delivre_le: conducteur.licenceIssuedOn,
    permis_valide_jusqu_au: conducteur.licenceValidUntil,
  };
}

function conducteurDepuisApi(conducteur: NonNullable<DemandeAutomobileApi["conducteur"]>) {
  return {
    isSubscriber: conducteur.est_souscripteur,
    firstNames: conducteur.prenoms ?? "",
    lastName: conducteur.nom ?? "",
    birthDate: conducteur.date_naissance ?? "",
    phone: conducteur.telephone ?? "",
    occupation: conducteur.profession ?? "",
    occupationCategory: conducteur.categorie_professionnelle ?? undefined,
    licenceNumber: conducteur.numero_permis ?? "",
    licenceCategory: conducteur.categorie_permis ?? "",
    licenceIssuedOn: conducteur.permis_delivre_le ?? "",
    licenceValidUntil: conducteur.permis_valide_jusqu_au ?? "",
  };
}

function documentsVersApi(data: Partial<InsuranceRequest>): DocumentDemandeApi[] {
  return (data.documents ?? []).map((document) => ({
    id: document.id,
    titre: document.title,
    nom_fichier: document.fileName,
    type: document.type,
    dossier: document.folder,
    statut: statutsDocumentsVersApi[document.status],
    date: document.date,
  }));
}

function construireEntree(data: Partial<InsuranceRequest>) {
  const estMoto = data.vehicleKind === "moto";
  const demande = estMoto ? data.motoRequest : data.automobileRequest;
  if (!demande) throw new Error("Les informations de la demande automobile sont incomplètes.");
  if (demande.completionMode === "broker_delegation") {
    return {
      sous_type_automobile: estMoto ? "moto_deux_trois_roues" : "voiture",
      mode_preparation: "delegation_courtier",
      message_delegation: demande.delegatedMessage,
      documents: documentsVersApi(data),
    };
  }
  const base = {
    sous_type_automobile: estMoto ? "moto_deux_trois_roues" : "voiture",
    mode_preparation: "saisie_directe",
    type_besoin: besoinsVersApi[demande.requestType],
    ...(demande.requestType === "renewal" ? { contrat_a_renouveler_id: demande.renewalContractId } : {}),
    precision_autre_besoin: demande.otherNeed,
    souscripteur: personneVersApi(demande.subscriber),
    assure: { ...personneVersApi(demande.insured), adresse_email: demande.insured.email || null },
    conducteur: conducteurVersApi(demande.driver),
    couverture: {
      duree_mois: demande.coverage.durationMonths,
      date_effet_souhaitee: demande.coverage.desiredStartDate,
      date_effet_inconnue: demande.coverage.startDateUnknown ?? false,
      garanties: demande.coverage.guarantees.map((garantie) => garantiesVersApi[garantie]),
    },
    ...(estMoto ? {possede_vignette: demande.hasVignette} : {possede_dta: demande.hasVignette}),
    documents: documentsVersApi(data),
  };
  if (estMoto) {
    const moto = demande as Extract<MotoInsuranceRequestData, { completionMode: "self_service" }>;
    return {
      ...base,
      vehicule: {
        type_vehicule: "moto_deux_trois_roues",
        marque: moto.vehicle.brand,
        modele: moto.vehicle.model,
        annee: moto.vehicle.year,
        date_premiere_mise_circulation: moto.vehicle.firstRegistrationDate,
        immatriculation: moto.vehicle.registration,
        energie: moto.vehicle.energy === "electric" ? "electrique" : "essence",
        cylindree_cm3: moto.vehicle.cylinderCapacity,
        nombre_places: moto.vehicle.seatCount,
        numero_chassis: moto.vehicle.chassisNumber,
        usage: moto.vehicle.usage,
        valeur_estimee: moto.vehicle.estimatedValue,
        transporte_matieres_inflammables: moto.vehicle.carriesFlammableMaterials,
        possede_remorque: moto.vehicle.hasTrailer,
        ...attestationVersApi(moto.vehicle),
      },
    };
  }
  const auto = demande as Extract<AutomobileInsuranceRequestData, { completionMode: "self_service" }>;
  return {
    ...base,
    vehicule: {
      type_vehicule: "voiture",
      marque: auto.vehicle.brand,
      modele: auto.vehicle.model,
      annee: auto.vehicle.year,
      date_premiere_mise_circulation: auto.vehicle.firstRegistrationDate,
      immatriculation: auto.vehicle.registration,
      energie: auto.vehicle.energy === "diesel" ? "diesel" : "essence",
      puissance_fiscale: auto.vehicle.fiscalPower,
      nombre_places: auto.vehicle.seatCount,
      numero_chassis: auto.vehicle.chassisNumber,
      zone_circulation_principale: auto.vehicle.circulationArea,
      usage: usagesVoitureVersApi[auto.vehicle.usage],
      possede_licence_transport: auto.vehicle.hasTransportLicence ?? null,
      valeur_estimee: auto.vehicle.estimatedValue,
      valeur_neuve: auto.vehicle.newValue ?? null,
      transporte_matieres_inflammables: auto.vehicle.carriesFlammableMaterials,
      possede_remorque: auto.vehicle.hasTrailer,
      ...attestationVersApi(auto.vehicle),
    },
  };
}

export function versDemandePortail(api: DemandeAutomobileApi): InsuranceRequest {
  const estMoto = api.sous_type_automobile === "moto_deux_trois_roues";
  let automobileRequest: AutomobileInsuranceRequestData | undefined;
  let motoRequest: MotoInsuranceRequestData | undefined;
  if (api.mode_preparation === "delegation_courtier") {
    const delegation = { completionMode: "broker_delegation" as const, delegatedMessage: api.message_delegation ?? "" };
    if (estMoto) motoRequest = delegation;
    else automobileRequest = delegation;
  } else if (api.souscripteur && api.assure && api.conducteur && api.vehicule && api.couverture) {
    const vehicule = api.vehicule;
    const commun = {
      brand: String(vehicule.marque),
      model: String(vehicule.modele),
      year: Number(vehicule.annee),
      firstRegistrationDate:
        typeof vehicule.date_premiere_mise_circulation === "string"
          ? vehicule.date_premiere_mise_circulation
          : undefined,
      registration: String(vehicule.immatriculation),
      seatCount: Number(vehicule.nombre_places),
      chassisNumber: String(vehicule.numero_chassis),
      circulationArea: String(vehicule.zone_circulation_principale ?? ""),
      estimatedValue: vehicule.valeur_estimee == null ? null : Number(vehicule.valeur_estimee),
      newValue: vehicule.valeur_neuve == null ? null : Number(vehicule.valeur_neuve),
      carriesFlammableMaterials: Boolean(vehicule.transporte_matieres_inflammables),
      hasTrailer: Boolean(vehicule.possede_remorque),
      asacGenre: typeof vehicule.genre_asac === "string" ? vehicule.genre_asac : undefined,
      asacType: typeof vehicule.type_asac === "string" ? vehicule.type_asac : undefined,
      payloadWeight: vehicule.charge_utile_kg == null ? null : Number(vehicule.charge_utile_kg),
      emptyWeight: vehicule.poids_vide_kg == null ? null : Number(vehicule.poids_vide_kg),
      trailerRegistration: typeof vehicule.immatriculation_remorque === "string" ? vehicule.immatriculation_remorque : null,
    };
    const couverture = {
      durationMonths: api.couverture.duree_mois,
      desiredStartDate: api.couverture.date_effet_souhaitee ?? null,
      ...(api.couverture.date_effet_inconnue ? { startDateUnknown: true } : {}),
      guarantees: api.couverture.garanties.map((garantie) => garantiesDepuisApi[garantie]),
    };
    const base = {
      completionMode: "self_service" as const,
      requestType: besoinsDepuisApi[api.type_besoin ?? "autre"] ?? "other",
      ...(api.contrat_a_renouveler_id ? { renewalContractId: api.contrat_a_renouveler_id } : {}),
      ...(api.precision_autre_besoin ? { otherNeed: api.precision_autre_besoin } : {}),
      subscriber: personneDepuisApi(api.souscripteur),
      insured: personneDepuisApi(api.assure),
      driver: conducteurDepuisApi(api.conducteur),
      hasVignette: Boolean(api.possede_dta ?? api.possede_vignette),
    };
    if (estMoto) {
      motoRequest = {
        ...base,
        vehicle: {
          ...commun,
          energy: vehicule.energie === "electrique" ? "electric" : "petrol",
          cylinderCapacity: Number(vehicule.cylindree_cm3),
          usage: vehicule.usage === "cat5_bis" ? "cat5_bis" : "cat5",
        },
        coverage: { ...couverture, guarantees: couverture.guarantees as MotoGuarantee[] },
      };
    } else {
      automobileRequest = {
        ...base,
        vehicle: {
          category: "tourism",
          ...commun,
          energy: vehicule.energie === "diesel" ? "diesel" : "petrol",
          fiscalPower: Number(vehicule.puissance_fiscale),
          usage: usagesVoitureDepuisApi[String(vehicule.usage)] ?? "cat1_tourism",
          hasTransportLicence: typeof vehicule.possede_licence_transport === "boolean" ? vehicule.possede_licence_transport : null,
        },
        coverage: { ...couverture, guarantees: couverture.guarantees as AutoGuarantee[] },
      };
    }
  }
  const demandeDirecte = estMoto ? motoRequest : automobileRequest;
  const vehicule = demandeDirecte?.completionMode === "self_service" ? demandeDirecte.vehicle : undefined;
  const indexStatut = Math.max(0, chaineStatuts.findIndex((etape) => etape.statut === api.statut));
  const historiqueParStatut = new Map(api.historique_statuts.map((evenement) => [evenement.statut, evenement.cree_le]));
  const timeline: StatusEvent[] = chaineStatuts.map((etape, index) => ({
    label: etape.libelle,
    at: historiqueParStatut.has(etape.statut)
      ? new Date(historiqueParStatut.get(etape.statut)!).toLocaleDateString("fr-FR")
      : undefined,
    done: index < indexStatut || api.statut === "finalisee",
    active: index === indexStatut && api.statut !== "finalisee",
  }));
  const courtier = api.courtier ? {
    id: api.courtier.id,
    name: api.courtier.nom_complet,
    phone: api.courtier.numero_telephone,
    email: api.courtier.adresse_email,
    initials: api.courtier.nom_complet.split(/\s+/).filter(Boolean).map((partie) => partie[0]).join("").slice(0, 2).toUpperCase(),
    role: api.courtier.role,
  } : null;
  return {
    id: api.id,
    reference: api.reference,
    clientId: "",
    product: "automobile",
    productLabel: "Assurance automobile",
    date: api.cree_le.slice(0, 10),
    status: statutsDepuisApi[api.statut] ?? "new",
    advisorId: courtier?.id ?? "",
    advisor: courtier,
    beneficiary: beneficiaryFromApi(api.beneficiaire),
    vehicleKind: estMoto ? "moto" : "car",
    automobileRequest,
    motoRequest,
    documents: (api.documents ?? []).map((document) => ({
      id: document.id,
      title: document.titre,
      fileName: document.nom_fichier ?? undefined,
      type: document.type,
      folder: document.dossier,
      status: statutsDocumentsDepuisApi[document.statut],
      date: document.date ?? undefined,
    })),
    ...(vehicule ? {
      vehicle: {
        brand: vehicule.brand,
        model: vehicule.model,
        year: String(vehicule.year),
        registration: vehicule.registration,
        value: vehicule.estimatedValue,
        usage: vehicule.usage,
      },
      desiredStartDate: demandeDirecte?.completionMode === "self_service"
        ? demandeDirecte.coverage.desiredStartDate ?? undefined
        : undefined,
    } : {}),
    comments: demandeDirecte?.completionMode === "broker_delegation"
      ? demandeDirecte.delegatedMessage
      : undefined,
    timeline,
    scope: "core",
  };
}

async function envoyer<T>(chemin = "", options: RequestInit = {}): Promise<T> {
  if (estSaisieBackoffice()) return appelerSaisieBackoffice<T>(chemin === "/contrats-renouvelables" ? "renouvellements" : "automobile", options.body ? JSON.parse(String(options.body)) : undefined);
  let reponse: Response;
  try {
    reponse = await fetch(`${DEMANDES_BASE_URL}${chemin}`, {
      ...options,
      credentials: "include",
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new ErreurApi("Le service est momentanément inaccessible. Vérifiez votre connexion puis réessayez.", 0);
  }
  if (!reponse.ok) {
    let message = "La demande n’a pas pu être traitée.";
    try {
      const payload = await reponse.json() as { erreur?: { message?: string; details?: Array<{ message?: string }> } };
      message = payload.erreur?.details?.find((detail) => detail.message)?.message
        || payload.erreur?.message
        || message;
    } catch {
      // Une réponse de proxy peut ne pas contenir de JSON.
    }
    throw new ErreurApi(message, reponse.status);
  }
  return reponse.json() as Promise<T>;
}

function enteteCsrf(): HeadersInit {
  const prefixe = `${encodeURIComponent("followup_csrf_client") }=`;
  const cookie = document.cookie.split("; ").find((valeur) => valeur.startsWith(prefixe));
  return cookie ? { "X-CSRF-Token": decodeURIComponent(cookie.slice(prefixe.length)) } : {};
}

export async function creerDemandeAutomobile(data: Partial<InsuranceRequest>) {
  const demande = data.vehicleKind === "moto" ? data.motoRequest : data.automobileRequest;
  // L'assuré complété dans le formulaire (NIU, profession, ville…) remplace celui choisi au début.
  const beneficiaire = data.beneficiary && beneficiaryToApi(demande?.completionMode === "self_service"
    ? { ...data.beneficiary, insured: demande.insured } : data.beneficiary);
  const resultat = await envoyer<DemandeAutomobileApi>("", {
    method: "POST",
    headers: enteteCsrf(),
    body: JSON.stringify({ ...construireEntree(data), ...(beneficiaire ? { beneficiaire } : {}) }),
  });
  return versDemandePortail(resultat);
}

export async function obtenirDemandesAutomobile() {
  const resultats = await envoyer<DemandeAutomobileApi[]>();
  return resultats.map(versDemandePortail);
}

export async function obtenirContratsRenouvelables(): Promise<RenewableContract[]> {
  const resultats = await envoyer<unknown[]>("/contrats-renouvelables");
  return resultats.map(mapRenewableContract).filter((item): item is RenewableContract => item !== undefined);
}

export function fusionnerDemandesAutomobile(
  _existantes: InsuranceRequest[],
  persistantes: InsuranceRequest[],
) {
  return persistantes;
}
