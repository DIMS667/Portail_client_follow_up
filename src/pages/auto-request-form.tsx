import { DateField } from "../components/date-field";
import {dateCouranteCameroun,dateEffetAutorisee} from "../services/dates";
import { dateEcheanceAssurance, lendemain } from "../services/durees-assurance";
import {prefillAgencyAuto} from "../services/prefill-agency-request";
import { estSaisieBackoffice } from "../services/saisie-backoffice";
import { profileParty } from "../services/request-beneficiary";
import { PartiesAttestationFields, TrailerRegistrationField, VehicleAttestationFields } from "../components/attestation-fields";
import { carGenres, carTypes, completeAsac, emptyParties, emptyVehicleAttestation, initialParties, partyFieldId, partySnapshots, validateParties, validateVehicleAttestation, vehicleAttestationData, withAsacProposals, type PartiesAttestation } from "../services/attestation";
import { MetierSelect } from "../components/metier-select";
import { metierDuProfil } from "../services/metiers";
import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Car,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleHelp,
  FileText,
  Mic,
  RefreshCcw,
  Save,
  Square,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { usePortal } from "../app/portal-context";
import { PageHeader } from "../components/portal-ui";
import { formatDate, formatFcfa } from "../services/portal-service";
import { carLicenceCategories, driverOccupationLabel, validateAutomobileDriver } from "../services/automobile-driver";
import { obtenirContratsRenouvelables } from "../services/automobile-request-api";
import { VEHICLE_VALUE_ERROR, glassLocked, isOptionalVehicleValue, toggleVehicleGuarantee, valuesUsedForPrice } from "../services/vehicle-value-guarantees";
import { concerneLicenceTransport, montantDta } from "../services/automobile-dta";
import { carRenewalVehicle, isRenewalDue, type RenewableContract } from "../services/contract-renewal";
import {
  AUTO_REGISTRATION_PATTERN,
  CHASSIS_NUMBER_PATTERN,
  currentLocalDate,
  formatAutoRegistration,
  isValidFirstRegistrationDate,
  normalizeChassisNumber,
} from "../services/vehicle-identifiers";
import type {
  AutoCoverageDurationMonths,
  AutoGuarantee,
  AutoRequestType,
  AutoVehicleCategory,
  AutoVehicleEnergy,
  AutoVehicleUsage,
  AutomobileDriverOccupationCategory,
  BrokerDelegatedAutomobileInsuranceRequestData,
  InsuranceRequest,
  SelfServiceAutomobileInsuranceRequestData,
} from "../types/domain";

const DRAFT_KEY = "portail-client-demo:auto-request-draft:v10";
const STEP_LABELS = ["Besoin", "Personnes", "Véhicule", "Durée", "Garanties", "Vérification"] as const;
const DEFAULT_DURATION_OPTIONS: readonly AutoCoverageDurationMonths[] = [2, 4, 6, 8, 12];
const durationOptionsByUsage: Partial<Record<AutoVehicleUsage, readonly AutoCoverageDurationMonths[]>> = {
  cat1_tourism: [2, 4, 6, 8, 12],
  cat2_product_transport: [2, 4, 6, 8, 12],
  cat3_transport: [2, 4, 6, 8, 12],
  cat4a_city_taxi: [3, 6, 12],
  cat4b_interurban_transport: [6, 12],
  cat4c_staff_students_transport: [12],
};

function durationOptionsForUsage(usage: AutoVehicleUsage | "") {
  return (usage && durationOptionsByUsage[usage]) || DEFAULT_DURATION_OPTIONS;
}

const totalSeatOptionsByUsage: Partial<Record<AutoVehicleUsage, readonly number[]>> = {
  cat1_tourism: [5],
  cat2_product_transport: [5],
  cat3_transport: [3],
  // Le tarif Royal exprime les CAT4 A et CAT4 B en places passagers,
  // sans compter le conducteur. Le formulaire, lui, collecte le total.
  cat4a_city_taxi: [5, 6],
  cat4b_interurban_transport: [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 30, 31, 32, 35, 52, 56, 59, 70],
};

function totalSeatOptionsForUsage(usage: AutoVehicleUsage | "") {
  return usage ? totalSeatOptionsByUsage[usage] : undefined;
}

function normalizedSeatCountForUsage(usage: AutoVehicleUsage | "", currentValue: string) {
  if (!currentValue) return "";
  const options = totalSeatOptionsForUsage(usage);
  if (!options) return currentValue;
  const currentCount = Number(currentValue);
  return options.includes(currentCount) ? currentValue : String(options[0]);
}

function seatOptionLabel(usage: AutoVehicleUsage | "", total: number) {
  if (usage === "cat4a_city_taxi" || usage === "cat4b_interurban_transport") {
    return `${total} places au total (${total - 1} passagers + conducteur)`;
  }
  return `${total} places, conducteur compris`;
}

function invalidSeatCountMessage(usage: AutoVehicleUsage | "", options: readonly number[]) {
  if (options.length === 1) {
    return `Le tarif Royal de cette catégorie est établi pour ${options[0]} places, conducteur compris.`;
  }
  if (usage === "cat4a_city_taxi") {
    return "Le tarif Royal CAT4 A accepte 4 ou 5 passagers, auxquels s’ajoute le conducteur.";
  }
  return "Choisissez un nombre total de places prévu par le tarif Royal pour cette catégorie.";
}

const guaranteeOptions: Array<{ value: AutoGuarantee; label: string; mandatory?: boolean }> = [
  { value: "civil_liability", label: "Responsabilité Civile", mandatory: true },
  { value: "ipt", label: "IPT" },
  { value: "defense_and_recours", label: "Défense et Recours", mandatory: true },
  { value: "glass_all_risk", label: "Bris de Glaces en cas de TOUT RISQUE" },
  { value: "glass_outside_all_risk", label: "Bris de Glaces hors TR" },
  { value: "glass_and_light_blocks", label: "Bris de Glaces et Blocs feux" },
  { value: "third_party_collision", label: "Tierce Collision" },
  { value: "all_accident_damage", label: "Dommages Tous Accidents" },
  { value: "fire", label: "Incendie" },
  { value: "fire_and_electrical_risks", label: "Incendie et Risques Électriques" },
  { value: "robbery", label: "Vol Braquage" },
  { value: "total_theft", label: "Vol Total" },
  { value: "total_partial_theft", label: "Vol Total / Vol Partiel" },
  { value: "repair_assistance", label: "Assistance à Réparation" },
  { value: "advance_on_recours", label: "Avance sur Recours" },
];

const guaranteeLabels = Object.fromEntries(guaranteeOptions.map(({ value, label }) => [value, label])) as Record<AutoGuarantee, string>;

const requestOptions: Array<{ value: AutoRequestType; label: string; help: string; icon: LucideIcon }> = [
  { value: "new_vehicle", label: "Assurer un nouveau véhicule", help: "Pour un véhicule récemment acquis", icon: Car },
  { value: "renewal", label: "Renouveler mon assurance", help: "Pour anticiper votre prochaine échéance", icon: RefreshCcw },
  { value: "other", label: "Autre besoin", help: "Pour une situation particulière", icon: FileText },
];

const requestLabels: Record<AutoRequestType, string> = {
  new_vehicle: "Assurer un nouveau véhicule",
  renewal: "Renouveler mon assurance",
  switch_insurer: "Changer d’assureur",
  advice: "Obtenir un conseil",
  other: "Autre besoin",
};

const energyLabels: Record<AutoVehicleEnergy, string> = { petrol: "Essence", diesel: "Diesel" };
const usageLabels: Record<AutoVehicleUsage, string> = {
  cat1_tourism: "CAT1 (Véhicules de tourisme)",
  cat2_product_transport: "CAT2 (Véhicule à usage de transport de produit)",
  cat3_transport: "CAT3 (Véhicules de transport de marchandises appartenant à des tiers)",
  cat4a_city_taxi: "CAT4 A (Taxis de ville)",
  cat4b_interurban_transport: "CAT4 B (Transport interurbain de voyageurs à titre payant)",
  cat4c_staff_students_transport: "CAT4 C (Transport du personnel et des élèves)",
  cat7_driving_school: "CAT7 (Véhicules destinés à l’enseignement de la conduite)",
  cat8_rental: "CAT8 (Véhicules destinés à la location avec ou sans chauffeur)",
  cat9_mobile_construction: "CAT9 (Engins mobiles de chantier)",
  cat10a_special: "CAT10 A (Véhicules spéciaux)",
  cat10b_public_authorities: "CAT10 B (Véhicules des collectivités publiques)",
  cat10c_agricultural_forestry_tractors: "CAT10 C (Tracteurs agricoles ou forestiers)",
  personal: "Usage personnel",
  professional: "Usage professionnel",
  transport: "Transport",
  other: "Autre",
};
const usageOptions: AutoVehicleUsage[] = [
  "cat1_tourism",
  "cat2_product_transport",
  "cat3_transport",
  "cat4a_city_taxi",
  "cat4b_interurban_transport",
  "cat4c_staff_students_transport",
  "cat7_driving_school",
  "cat8_rental",
  "cat9_mobile_construction",
  "cat10a_special",
  "cat10b_public_authorities",
  "cat10c_agricultural_forestry_tractors",
];

export interface AutoRequestFormState {
  delegatedMessage: string;
  requestType: AutoRequestType | "";
  renewalContractId: string;
  otherNeed: string;
  driver: {
    isSubscriber: boolean | null;
    firstNames: string;
    lastName: string;
    birthDate: string;
    phone: string;
    occupation: string;
    occupationCategory: AutomobileDriverOccupationCategory | "";
    licenceNumber: string;
    licenceCategory: string;
    licenceIssuedOn: string;
    licenceValidUntil: string;
  };
  vehicle: {
    category: AutoVehicleCategory;
    brand: string;
    model: string;
    firstRegistrationDate: string;
    registration: string;
    energy: AutoVehicleEnergy | "";
    fiscalPower: string;
    seatCount: string;
    chassisNumber: string;
    circulationArea: string;
    usage: AutoVehicleUsage | "";
    hasTransportLicence: boolean | null;
    estimatedValue: string;
    newValue: string;
    carriesFlammableMaterials: boolean | null;
    hasTrailer: boolean | null;
    trailerRegistration: string;
    asacGenre: string;
    asacType: string;
    payloadWeight: string;
    emptyWeight: string;
  };
  parties: PartiesAttestation;
  coverage: {
    durationMonths: AutoCoverageDurationMonths | null;
    desiredStartDate: string;
    guarantees: AutoGuarantee[];
  };
  hasVignette: boolean | null;
}

interface AutoDraft {
  mode: "self" | "broker" | null;
  step: number;
  form: AutoRequestFormState;
}

const initialForm: AutoRequestFormState = {
  delegatedMessage: "",
  requestType: "new_vehicle",
  renewalContractId: "",
  otherNeed: "",
  driver: { isSubscriber: null, firstNames: "", lastName: "", birthDate: "", phone: "", occupation: "", occupationCategory: "", licenceNumber: "", licenceCategory: "", licenceIssuedOn: "", licenceValidUntil: "" },
  vehicle: {
    category: "tourism",
    brand: "",
    model: "",
    firstRegistrationDate: "",
    registration: "",
    energy: "",
    fiscalPower: "",
    seatCount: "",
    chassisNumber: "",
    circulationArea: "",
    usage: "",
    hasTransportLicence: null,
    estimatedValue: "",
    newValue: "",
    carriesFlammableMaterials: null,
    hasTrailer: null,
    ...emptyVehicleAttestation,
  },
  parties: emptyParties,
  coverage: { durationMonths: null, desiredStartDate: "", guarantees: ["civil_liability", "defense_and_recours"] },
  hasVignette: null,
};

function loadDraft(): AutoDraft {
  if (estSaisieBackoffice()) return { mode: "self", step: 0, form: prefillAgencyAuto(initialForm) };
  if (typeof window === "undefined") return { mode: null, step: 0, form: initialForm };
  try {
    const saved = JSON.parse((estSaisieBackoffice() ? null : window.sessionStorage.getItem(DRAFT_KEY)) ?? "null") as Partial<AutoDraft> | null;
    const savedForm = saved?.form as Partial<AutoRequestFormState> | undefined;
    return {
      mode: saved?.mode === "self" || saved?.mode === "broker" ? saved.mode : null,
      step: typeof saved?.step === "number" && saved.step >= 0 && saved.step < STEP_LABELS.length ? saved.step : 0,
      form: {
        ...initialForm,
        ...savedForm,
        driver: {
          ...initialForm.driver,
          ...savedForm?.driver,
          occupationCategory: metierDuProfil(savedForm?.driver?.occupation ?? "", savedForm?.driver?.occupationCategory)?.categorie || savedForm?.driver?.occupationCategory || (savedForm?.driver?.occupation?.trim() ? "autre" : ""),
          occupation: metierDuProfil(savedForm?.driver?.occupation ?? "", savedForm?.driver?.occupationCategory)?.libelle ?? savedForm?.driver?.occupation ?? "",
        },
        vehicle: (() => {
          const usage = savedForm?.vehicle?.usage ?? initialForm.vehicle.usage;
          return completeAsac({
            ...initialForm.vehicle,
            ...savedForm?.vehicle,
            seatCount: normalizedSeatCountForUsage(
              usage,
              savedForm?.vehicle?.seatCount ?? initialForm.vehicle.seatCount,
            ),
          });
        })(),
        coverage: {
          ...initialForm.coverage,
          ...savedForm?.coverage,
          guarantees: Array.from(new Set(["civil_liability", "defense_and_recours", ...(savedForm?.coverage?.guarantees ?? initialForm.coverage.guarantees)])) as AutoGuarantee[],
        },
      },
    };
  } catch {
    return { mode: null, step: 0, form: initialForm };
  }
}

function validateStep(step: number, form: AutoRequestFormState, renewableContracts: RenewableContract[], insuringOther: boolean) {
  const errors: Record<string, string> = {};
  if (step === 0) {
    if (!form.requestType) errors["request-type"] = "Choisissez le besoin qui correspond à votre situation.";
    if (form.requestType === "other" && !form.otherNeed.trim()) errors["other-need"] = "Précisez brièvement votre besoin.";
    if (form.requestType === "renewal" && !renewableContracts.some(contract => contract.id === form.renewalContractId)) errors["renewal-contract"] = "Choisissez un contrat actif qui arrive à échéance dans les 30 prochains jours.";
  }
  if (step === 1) {
    Object.assign(errors, validateAutomobileDriver(form.driver, currentLocalDate()));
    if (form.driver.isSubscriber !== null) Object.assign(errors, validateParties(form.parties, insuringOther, form.driver.isSubscriber, currentLocalDate()));
  }
  if (step === 2) {
    const fiscalPower = Number(form.vehicle.fiscalPower);
    const seatCount = Number(form.vehicle.seatCount);
    const estimatedValue = Number(form.vehicle.estimatedValue);
    if (!form.vehicle.brand.trim()) errors["vehicle-brand"] = "Renseignez la marque du véhicule.";
    if (!form.vehicle.model.trim()) errors["vehicle-model"] = "Renseignez le modèle du véhicule.";
    if (!isValidFirstRegistrationDate(form.vehicle.firstRegistrationDate)) errors["vehicle-first-registration-date"] = "Indiquez une date de mise en circulation valide.";
    if (!AUTO_REGISTRATION_PATTERN.test(form.vehicle.registration)) errors["vehicle-registration"] = "Utilisez le format LT 123 AB.";
    if (!form.vehicle.energy) errors["vehicle-energy"] = "Choisissez l’énergie du véhicule.";
    if (!Number.isInteger(fiscalPower) || fiscalPower < 1 || fiscalPower > 99) errors["vehicle-fiscal-power"] = "Indiquez une puissance fiscale entière comprise entre 1 et 99 CV.";
    const allowedSeatCounts = totalSeatOptionsForUsage(form.vehicle.usage);
    if (!Number.isInteger(seatCount) || seatCount <= 0) {
      errors["vehicle-seat-count"] = "Indiquez un nombre de places entier et positif.";
    } else if (allowedSeatCounts && !allowedSeatCounts.includes(seatCount)) {
      errors["vehicle-seat-count"] = invalidSeatCountMessage(form.vehicle.usage, allowedSeatCounts);
    }
    if (!CHASSIS_NUMBER_PATTERN.test(form.vehicle.chassisNumber)) errors["vehicle-chassis-number"] = "Le numéro de châssis doit contenir exactement 17 caractères alphanumériques.";
    if (!form.vehicle.circulationArea) errors["vehicle-circulation-area"] = "Choisissez la zone principale de circulation.";
    if (!form.vehicle.usage) errors["vehicle-usage"] = "Choisissez l’usage du véhicule.";
    if (concerneLicenceTransport(form.vehicle.usage) && form.vehicle.hasTransportLicence === null) errors["vehicle-transport-licence"] = "Indiquez si le véhicule possède une licence de transport (LT).";
    if (form.vehicle.estimatedValue && (!Number.isFinite(estimatedValue) || estimatedValue <= 0)) errors["vehicle-estimated-value"] = "Indiquez une valeur positive ou laissez ce champ vide.";
    if (form.vehicle.carriesFlammableMaterials === null) errors["vehicle-flammable"] = "Indiquez si le véhicule transporte des matières inflammables.";
    if (form.vehicle.hasTrailer === null) errors["vehicle-trailer"] = "Indiquez si le véhicule utilise une remorque.";
    Object.assign(errors, validateVehicleAttestation(form.vehicle, false));
  }
  if (step === 4) {
    const values = valuesUsedForPrice(form.coverage.guarantees, form.vehicle.usage);
    if (values.newValue && !isOptionalVehicleValue(form.vehicle.newValue)) errors["vehicle-new-value"] = VEHICLE_VALUE_ERROR;
    if (values.estimatedValue && !isOptionalVehicleValue(form.vehicle.estimatedValue)) errors["vehicle-estimated-value"] = VEHICLE_VALUE_ERROR;
  }
  if (step === 3) {
    const dureesDisponibles = durationOptionsForUsage(form.vehicle.usage);
    if (!form.coverage.durationMonths || !dureesDisponibles.includes(form.coverage.durationMonths)) errors.duration = "Choisissez une durée disponible pour cet usage.";
    if (!dateEffetAutorisee(form.coverage.desiredStartDate)) errors["desired-start-date"] = "Choisissez aujourd’hui ou une date future pour la prise d’effet.";
    if (form.hasVignette === null) errors["has-vignette"] = "Indiquez si la DTA est déjà acquittée.";
  }
  return errors;
}

const focusTargets: Record<string, string> = {
  "request-type": "request-type-new_vehicle",
  duration: "duration-options",
  "has-vignette": "has-vignette-yes",
  "vehicle-transport-licence": "vehicle-transport-licence-yes",
};

export function AutoRequestForm({ onBack, onSubmit, insuredPerson, insuringOther = false, backLabel = "Changer d’assurance" }: { onBack: () => void; onSubmit: (data: Partial<InsuranceRequest>) => Promise<void> | void; insuredPerson?: import("../types/domain").AutomobilePartySnapshot; insuringOther?: boolean; backLabel?: string }) {
  const { store } = usePortal();
  const insured = insuredPerson ?? profileParty(store.client);
  const [draft, setDraft] = useState<AutoDraft>(() => {
    const saved = loadDraft();
    return { ...saved, form: { ...saved.form, parties: initialParties(saved.form.parties, profileParty(store.client), insured) } };
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submissionError, setSubmissionError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { mode, step, form } = draft;
  const [renewalContracts, setRenewalContracts] = useState<RenewableContract[]>([]);
  const [loadingRenewals, setLoadingRenewals] = useState(true);
  const [renewalError, setRenewalError] = useState("");
  const [renewalRefresh, setRenewalRefresh] = useState(0);
  const eligibleRenewals = renewalContracts.filter(contract => contract.vehicleKind === "car" && isRenewalDue(contract.expirationDate, currentLocalDate()));
  const priceValues = valuesUsedForPrice(form.coverage.guarantees, form.vehicle.usage);
  const availableSeatCounts = totalSeatOptionsForUsage(form.vehicle.usage);
  const tarifDta = form.hasVignette===true ? 0 : form.hasVignette===false && form.vehicle.usage && (!concerneLicenceTransport(form.vehicle.usage) || form.vehicle.hasTransportLicence !== null)
    ? montantDta(form.vehicle.usage, Number(form.vehicle.fiscalPower), form.vehicle.hasTransportLicence)
    : undefined;

  useEffect(() => {
    let active = true;
    setLoadingRenewals(true);
    obtenirContratsRenouvelables().then(contracts => {
      if (active) { setRenewalContracts(contracts); setRenewalError(""); }
    }).catch(() => {
      if (active) { setRenewalContracts([]); setRenewalError("Les contrats à renouveler sont momentanément indisponibles."); }
    }).finally(() => { if (active) setLoadingRenewals(false); });
    return () => { active = false; };
  }, [store.client.id, renewalRefresh]);

  useEffect(() => {
    try {
      if (!estSaisieBackoffice()) window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // The form still works when browser storage is unavailable.
    }
  }, [draft]);

  const updateForm = (updater: (current: AutoRequestFormState) => AutoRequestFormState) => {
    setDraft((current) => ({ ...current, form: updater(current.form) }));
  };
  const clearError = (key: string) => setErrors((current) => {
    if (!current[key]) return current;
    const next = { ...current };
    delete next[key];
    return next;
  });
  const updateVehicle = <K extends keyof AutoRequestFormState["vehicle"]>(key: K, value: AutoRequestFormState["vehicle"][K]) => {
    updateForm((current) => ({ ...current, vehicle: withAsacProposals(current.vehicle, { ...current.vehicle, [key]: value }) }));
    clearError(`vehicle-${String(key).replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`);
  };
  const updateUsage = (usage: AutoVehicleUsage | "") => {
    updateForm((current) => {
      const dureesDisponibles = durationOptionsForUsage(usage);
      const dureeActuelle = current.coverage.durationMonths;
      return {
        ...current,
        vehicle: withAsacProposals(current.vehicle, {
          ...current.vehicle,
          usage,
          hasTransportLicence: concerneLicenceTransport(usage) ? current.vehicle.hasTransportLicence : null,
          seatCount: normalizedSeatCountForUsage(usage, current.vehicle.seatCount),
        }),
        coverage: {
          ...current.coverage,
          durationMonths:
            dureeActuelle && dureesDisponibles.includes(dureeActuelle)
              ? dureeActuelle
              : null,
        },
      };
    });
    clearError("vehicle-usage");
    clearError("vehicle-asac-genre");
    clearError("vehicle-asac-type");
    clearError("vehicle-transport-licence");
    clearError("vehicle-seat-count");
    clearError("duration");
  };
  const updateDriver = <K extends keyof AutoRequestFormState["driver"]>(key: K, value: AutoRequestFormState["driver"][K]) => {
    updateForm((current) => ({ ...current, driver: { ...current.driver, [key]: value } }));
    clearError(`driver-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`);
  };
  const updateParty = (role: "subscriber" | "insured", field: keyof PartiesAttestation["insured"], value: string) => {
    updateForm((current) => ({ ...current, parties: { ...current.parties, [role]: { ...current.parties[role], [field]: value } } }));
    clearError(partyFieldId(role, field));
  };
  const updateCoverage = <K extends keyof AutoRequestFormState["coverage"]>(key: K, value: AutoRequestFormState["coverage"][K]) => {
    updateForm((current) => ({ ...current, coverage: { ...current.coverage, [key]: value } }));
  };
  const toggleGuarantee = (guarantee: AutoGuarantee) => {
    if (guarantee === "civil_liability" || guarantee === "defense_and_recours") return;
    updateForm((current) => {
      const selected = current.coverage.guarantees.includes(guarantee);
      return {
        ...current,
        coverage: {
          ...current.coverage,
          guarantees: toggleVehicleGuarantee(current.coverage.guarantees, guarantee, !selected),
        },
      };
    });
  };
  const focusFirstError = (nextErrors: Record<string, string>) => {
    const first = Object.keys(nextErrors)[0];
    if (!first) return;
    window.requestAnimationFrame(() => document.getElementById(focusTargets[first] ?? first)?.focus());
  };
  const goToPreviousStep = () => {
    setErrors({});
    setDraft((current) => ({ ...current, step: Math.max(0, current.step - 1) }));
  };
  const chooseMode = (nextMode: "self" | "broker") => {
    setErrors({});
    setDraft((current) => ({ ...current, mode: nextMode, step: 0 }));
  };
  const returnToModeSelection = () => {
    if (estSaisieBackoffice()) { onBack(); return; }
    setErrors({});
    setDraft((current) => ({ ...current, mode: null, step: 0 }));
  };
  const handleTopBack = () => step === 0 ? returnToModeSelection() : goToPreviousStep();
  const clearSavedDraft = () => {
    try {
      if (!estSaisieBackoffice()) window.sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      // Nothing to clean up when browser storage is unavailable.
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step < STEP_LABELS.length - 1) {
      const nextErrors = validateStep(step, form, eligibleRenewals, insuringOther);
      setErrors(nextErrors);
      if (Object.keys(nextErrors).length > 0) {
        focusFirstError(nextErrors);
        return;
      }
      setDraft((current) => ({ ...current, step: current.step + 1 }));
      window.requestAnimationFrame(() => document.getElementById("auto-request-step-title")?.focus());
      return;
    }

    for (let index = 0; index < STEP_LABELS.length - 1; index += 1) {
      const nextErrors = validateStep(index, form, eligibleRenewals, insuringOther);
      if (Object.keys(nextErrors).length > 0) {
        setErrors(nextErrors);
        setDraft((current) => ({ ...current, step: index }));
        focusFirstError(nextErrors);
        return;
      }
    }

    const clientSnapshot = {
      firstName: store.client.firstName,
      lastName: store.client.lastName,
      phone: store.client.phone,
      email: store.client.email,
      address: store.client.address,
      city: store.client.city,
    };
    const people = partySnapshots(form.parties, clientSnapshot, insured, insuringOther, {
      isSubscriber: form.driver.isSubscriber, birthDate: form.driver.birthDate,
      occupation: driverOccupationLabel(form.driver.occupationCategory, form.driver.occupation),
    });
    const automobileRequest: SelfServiceAutomobileInsuranceRequestData = {
      completionMode: "self_service",
      requestType: form.requestType as AutoRequestType,
      ...(form.requestType === "renewal" ? { renewalContractId: form.renewalContractId } : {}),
      ...(form.requestType === "other" ? { otherNeed: form.otherNeed.trim() } : {}),
      ...people,
      driver: {
        isSubscriber: Boolean(form.driver.isSubscriber),
        firstNames: form.driver.isSubscriber ? clientSnapshot.firstName : form.driver.firstNames.trim(),
        lastName: form.driver.isSubscriber ? clientSnapshot.lastName : form.driver.lastName.trim(),
        birthDate: form.driver.birthDate,
        phone: form.driver.isSubscriber ? clientSnapshot.phone : form.driver.phone.trim(),
        occupation: driverOccupationLabel(form.driver.occupationCategory, form.driver.occupation),
        occupationCategory: form.driver.occupationCategory || undefined,
        licenceNumber: form.driver.licenceNumber.trim().toUpperCase(),
        licenceCategory: form.driver.licenceCategory.trim().toUpperCase(),
        licenceIssuedOn: form.driver.licenceIssuedOn,
        licenceValidUntil: form.driver.licenceValidUntil,
      },
      vehicle: {
        category: form.vehicle.category,
        brand: form.vehicle.brand.trim(),
        model: form.vehicle.model.trim(),
        year: Number(form.vehicle.firstRegistrationDate.slice(0, 4)),
        firstRegistrationDate: form.vehicle.firstRegistrationDate,
        registration: form.vehicle.registration.trim().toUpperCase(),
        energy: form.vehicle.energy as AutoVehicleEnergy,
        fiscalPower: Number(form.vehicle.fiscalPower),
        seatCount: Number(form.vehicle.seatCount),
        chassisNumber: form.vehicle.chassisNumber.trim().toUpperCase(),
        circulationArea: form.vehicle.circulationArea,
        usage: form.vehicle.usage as AutoVehicleUsage,
        hasTransportLicence: concerneLicenceTransport(form.vehicle.usage) ? form.vehicle.hasTransportLicence : null,
        estimatedValue: form.vehicle.estimatedValue ? Number(form.vehicle.estimatedValue) : null,
        newValue: form.vehicle.newValue ? Number(form.vehicle.newValue) : null,
        carriesFlammableMaterials: Boolean(form.vehicle.carriesFlammableMaterials),
        hasTrailer: Boolean(form.vehicle.hasTrailer),
        ...vehicleAttestationData(form.vehicle, false),
      },
      coverage: {
        durationMonths: form.coverage.durationMonths as AutoCoverageDurationMonths,
        desiredStartDate: form.coverage.desiredStartDate,
        guarantees: Array.from(new Set(["civil_liability", "defense_and_recours", ...form.coverage.guarantees])) as AutoGuarantee[],
      },
      hasVignette: Boolean(form.hasVignette),
    };

    setSubmissionError("");
    setSubmitting(true);
    try {
      await onSubmit({
        product: "automobile",
        productLabel: "Assurance automobile",
        vehicleKind: "car",
        automobileRequest,
        vehicle: {
          brand: automobileRequest.vehicle.brand,
          model: automobileRequest.vehicle.model,
          year: String(automobileRequest.vehicle.year),
          registration: automobileRequest.vehicle.registration,
          value: automobileRequest.vehicle.estimatedValue,
          usage: usageLabels[automobileRequest.vehicle.usage],
        },
        desiredStartDate: automobileRequest.coverage.desiredStartDate ?? undefined,
      });
      clearSavedDraft();
    } catch (error) {
      setSubmissionError(error instanceof Error ? error.message : "La demande n’a pas pu être transmise.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitDelegatedRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = form.delegatedMessage.trim();
    if (!message) {
      const nextErrors = { "delegated-message": "Décrivez brièvement votre besoin avant de transmettre la demande." };
      setErrors(nextErrors);
      window.requestAnimationFrame(() => document.getElementById("delegated-message")?.focus());
      return;
    }
    const automobileRequest: BrokerDelegatedAutomobileInsuranceRequestData = {
      completionMode: "broker_delegation",
      delegatedMessage: message,
    };
    setSubmissionError("");
    setSubmitting(true);
    try {
      await onSubmit({
        product: "automobile",
        productLabel: "Assurance automobile",
        vehicleKind: "car",
        automobileRequest,
        comments: message,
      });
      clearSavedDraft();
    } catch (error) {
      setSubmissionError(error instanceof Error ? error.message : "La demande n’a pas pu être transmise.");
    } finally {
      setSubmitting(false);
    }
  };

  if (mode === null) {
    return <div className="page-stack request-flow-page auto-request-page">
      <button className="back-link" type="button" onClick={onBack}><ArrowLeft size={17} /> {backLabel}</button>
      <PageHeader eyebrow="Assurance automobile" title="Comment souhaitez-vous préparer votre demande ?" description="Choisissez le parcours qui vous convient. Vous pourrez remplir les informations vous-même ou confier cette étape à votre gestionnaire." />
      <section className="flow-card auto-request-card auto-request-mode-card">
        <div className="auto-request-mode-grid">
          <button type="button" onClick={() => chooseMode("self")}>
            <span><FileText size={25} /></span><div><strong>Remplir moi-même</strong><p>Je renseigne mon véhicule, la durée et les garanties souhaitées.</p></div><ChevronRight size={20} />
          </button>
          <button type="button" onClick={() => chooseMode("broker")}>
            <span><CircleHelp size={25} /></span><div><strong>Déléguer à mon gestionnaire</strong><p>J’explique librement mon besoin et mon gestionnaire me recontacte pour compléter le dossier.</p></div><ChevronRight size={20} />
          </button>
        </div>
      </section>
    </div>;
  }

  if (mode === "broker") {
    return <div className="page-stack request-flow-page auto-request-page">
      <button className="back-link" type="button" onClick={returnToModeSelection}><ArrowLeft size={17} /> Choisir un autre parcours</button>
      <PageHeader eyebrow="Assurance automobile" title="Déléguez votre demande à votre gestionnaire" description="Expliquez votre besoin avec vos propres mots. Votre gestionnaire vous recontactera pour recueillir les informations nécessaires." />
      <form className="flow-card auto-request-card auto-request-delegated-card" onSubmit={submitDelegatedRequest} noValidate>
        <header><span><CircleHelp size={25} /></span><div><h2>Que souhaitez-vous confier à votre gestionnaire ?</h2><p>Vous pouvez écrire ou utiliser le microphone pour dicter votre demande.</p></div></header>
        <VoiceTextarea id="delegated-message" label="Décrivez librement votre besoin" value={form.delegatedMessage} onChange={(value) => {
          updateForm((current) => ({ ...current, delegatedMessage: value }));
          clearError("delegated-message");
        }} error={errors["delegated-message"]} placeholder="Exemple : je souhaite assurer mon véhicule et être accompagné pour choisir les garanties adaptées…" required rows={8} />
        <div className="auto-request-helper"><CircleHelp size={17} /> Votre gestionnaire pourra vous demander des précisions ou des documents avant de préparer ses propositions.</div>
        {submissionError && <div className="form-alert error" role="alert"><CircleAlert size={18} /> {submissionError}</div>}
        {!estSaisieBackoffice() && <div className="auto-request-save"><Save size={15} /><span>Brouillon enregistré automatiquement pendant cette session</span></div>}
        <div className="flow-actions auto-request-actions"><button className="button button-secondary" type="button" onClick={returnToModeSelection}>Retour</button><button className="button button-primary" type="submit" disabled={submitting}>{submitting ? "Transmission…" : "Transmettre au gestionnaire"} {!submitting && <ChevronRight size={18} />}</button></div>
      </form>
    </div>;
  }

  return (
    <div className="page-stack request-flow-page auto-request-page">
      <button className="back-link" type="button" onClick={handleTopBack}><ArrowLeft size={17} /> {step === 0 ? "Choisir un autre parcours" : "Étape précédente"}</button>
      <PageHeader eyebrow="Assurance automobile" title={estSaisieBackoffice() ? "Préparer la souscription du client" : "Votre demande en quelques étapes"} description={estSaisieBackoffice() ? "Renseignez les informations du véhicule, du conducteur et les garanties souhaitées." : "Transmettez les informations utiles à votre gestionnaire. Il analysera ensuite votre besoin et préparera les propositions adaptées."} />

      <div className="auto-request-progress">
        <ol className="stepper auto-request-stepper" aria-label="Progression de la demande">
          {STEP_LABELS.map((label, index) => (
            <li className={index < step ? "done" : index === step ? "active" : ""} aria-current={index === step ? "step" : undefined} key={label}>
              <span>{index < step ? <Check size={15} /> : index + 1}</span><small>{label}</small>
            </li>
          ))}
        </ol>
        <p className="auto-request-progress-copy">Étape {step + 1} sur {STEP_LABELS.length} <span>·</span> <strong>{STEP_LABELS[step]}</strong></p>
      </div>

      <form className="flow-card auto-request-card" onSubmit={handleSubmit} noValidate>
        {step === 0 && (
          <section aria-labelledby="auto-request-step-title">
            <AutoStepHeading number="1" title="Parlez-nous de votre besoin" description="Que souhaitez-vous faire ?" />
            <fieldset className="auto-request-choice-grid" aria-describedby={errors["request-type"] ? "request-type-error" : undefined}>
              <legend className="sr-only">Que souhaitez-vous faire ?</legend>
              {requestOptions.filter(option => option.value !== "renewal" || eligibleRenewals.length > 0 || form.requestType === "renewal").map(({ value, label, help, icon: Icon }) => (
                <label className={form.requestType === value ? "selected" : ""} key={value}>
                  <input id={`request-type-${value}`} type="radio" name="request-type" value={value} checked={form.requestType === value} onChange={() => {
                    updateForm((current) => ({ ...current, requestType: value, renewalContractId: "" }));
                    clearError("request-type");
                  }} />
                  <span className="auto-request-choice-icon"><Icon size={21} /></span>
                  <span><strong>{label}</strong><small>{help}</small></span>
                  <CheckCircle2 className="auto-request-choice-check" size={18} aria-hidden="true" />
                </label>
              ))}
            </fieldset>
            <FieldError id="request-type-error" message={errors["request-type"]} />
            {loadingRenewals ? <p className="auto-request-helper">Vérification des contrats à renouveler…</p> : renewalError ? <p className="auto-request-helper" role="status">{renewalError} <button type="button" className="text-link" onClick={() => setRenewalRefresh(value => value + 1)}>Réessayer</button></p> : eligibleRenewals.length === 0 && <p className="auto-request-helper">Le renouvellement sera proposé lorsqu’un de vos contrats actifs arrivera à échéance dans les 30 prochains jours.</p>}
            {form.requestType === "renewal" && <label htmlFor="renewal-contract" className="auto-request-other"><span className="auto-request-label-text">Contrat à renouveler <RequiredMark /></span><select id="renewal-contract" value={form.renewalContractId} disabled={loadingRenewals} aria-invalid={Boolean(errors["renewal-contract"])} onChange={(event) => {
              const contract = eligibleRenewals.find(item => item.id === event.target.value);
              updateForm(current => ({ ...current, renewalContractId: contract?.id ?? "", ...(contract ? { vehicle: completeAsac(carRenewalVehicle(contract)), coverage: { ...current.coverage, desiredStartDate: lendemain(contract.expirationDate) } } : {}) }));
              clearError("renewal-contract");
            }}><option value="">Choisir un contrat</option>{eligibleRenewals.map(contract => <option value={contract.id} key={contract.id}>{contract.policyNumber || contract.reference} · {String(contract.vehicle.immatriculation || "Véhicule")} · échéance le {formatDate(contract.expirationDate)}</option>)}</select>{eligibleRenewals.filter(contract => contract.id === form.renewalContractId).map(contract => <small className="auto-request-field-help" key={contract.id}>Contrat {contract.policyNumber || contract.reference} · {String(contract.vehicle.immatriculation || "Véhicule")} · Échéance : {formatDate(contract.expirationDate)}</small>)}<FieldError id="renewal-contract-error" message={errors["renewal-contract"]} /></label>}
            {form.requestType === "other" && <VoiceTextField className="auto-request-other" id="other-need" label="Précisez votre besoin" value={form.otherNeed} onChange={(value) => {
                updateForm((current) => ({ ...current, otherNeed: value }));
                clearError("other-need");
              }} error={errors["other-need"]} required inputProps={{ placeholder: "Décrivez votre besoin en quelques mots" }} />}
            <p className="auto-request-helper"><CircleHelp size={17} /> Ces informations permettront à votre gestionnaire de mieux comprendre votre demande.</p>
          </section>
        )}

        {step === 1 && (
          <section aria-labelledby="auto-request-step-title">
            <AutoStepHeading number="2" title="Souscripteur, assuré et conducteur habituel" description="Le souscripteur est le client connecté. La personne assurée est celle choisie au début de la demande. Renseignez la personne qui conduit habituellement le véhicule, même s’il s’agit de vous." />
            <div className="auto-request-parties-grid">
              <PartySummary title="Souscripteur" badge="Paie la cotisation" name={`${store.client.lastName} ${store.client.firstName}`} phone={store.client.phone} email={store.client.email} />
              <PartySummary title="Assuré" badge="Personne couverte" name={`${insured.lastName} ${insured.firstName}`} phone={insured.phone} email={insured.email} />
            </div>
            <div className="auto-request-driver-block">
              <BinaryChoice id="driver-is-subscriber" legend="Le souscripteur est-il également le conducteur habituel ?" value={form.driver.isSubscriber} error={errors["driver-is-subscriber"]} onChange={(value) => {
                updateDriver("isSubscriber", value);
                clearError("driver-is-subscriber");
              }} required />
              {form.driver.isSubscriber !== null && <div className="auto-request-driver-fields"><h3>Informations sur le conducteur habituel</h3>{form.driver.isSubscriber && <p className="auto-request-helper">Votre nom et vos coordonnées sont repris de votre compte. Complétez votre profession et les informations de votre permis.</p>}<div className="auto-request-form-grid">
                {form.driver.isSubscriber === false && <>
                <VoiceTextField id="driver-last-name" label="Nom" value={form.driver.lastName} onChange={(value) => updateDriver("lastName", value)} error={errors["driver-last-name"]} required />
                <VoiceTextField id="driver-first-names" label="Prénoms" value={form.driver.firstNames} onChange={(value) => updateDriver("firstNames", value)} error={errors["driver-first-names"]} required />
                <VoiceTextField id="driver-phone" label="Téléphone" value={form.driver.phone} onChange={(value) => updateDriver("phone", value)} error={errors["driver-phone"]} required inputProps={{ type: "tel" }} />
                </>}
                <label htmlFor="driver-birth-date"><span className="auto-request-label-text">Date de naissance <RequiredMark /></span><DateField id="driver-birth-date" max={currentLocalDate()} value={form.driver.birthDate} onChange={(valeur) => updateDriver("birthDate", valeur)} aria-invalid={Boolean(errors["driver-birth-date"])} aria-describedby={errors["driver-birth-date"] ? "driver-birth-date-error" : undefined} /><FieldError id="driver-birth-date-error" message={errors["driver-birth-date"]} /></label>
                <div className="grid gap-2"><label htmlFor="driver-occupation-category"><span className="auto-request-label-text">Métier du conducteur habituel <RequiredMark /></span></label><MetierSelect id="driver-occupation-category" value={driverOccupationLabel(form.driver.occupationCategory, form.driver.occupation)} onChange={metier => {
                  updateDriver("occupationCategory", metier.categorie);
                  updateDriver("occupation", metier.libelle);
                  clearError("driver-occupation-category");
                  clearError("driver-occupation");
                }} required invalid={Boolean(errors["driver-occupation-category"])} describedBy={errors["driver-occupation-category"] ? "driver-occupation-category-error" : undefined}/><FieldError id="driver-occupation-category-error" message={errors["driver-occupation-category"]} /></div>
                <VoiceTextField id="driver-licence-number" label="Numéro du permis" value={form.driver.licenceNumber} onChange={(value) => updateDriver("licenceNumber", value.toUpperCase())} error={errors["driver-licence-number"]} required inputProps={{ maxLength: 80 }} />
                <label htmlFor="driver-licence-category"><span className="auto-request-label-text">Catégorie du permis <RequiredMark /></span><select id="driver-licence-category" value={form.driver.licenceCategory} onChange={(event) => updateDriver("licenceCategory", event.target.value)} required aria-invalid={Boolean(errors["driver-licence-category"])} aria-describedby={errors["driver-licence-category"] ? "driver-licence-category-error" : undefined}><option value="">Choisir une catégorie</option>{carLicenceCategories.map(category => <option key={category} value={category}>Catégorie {category}</option>)}</select><FieldError id="driver-licence-category-error" message={errors["driver-licence-category"]} /></label>
                <label htmlFor="driver-licence-issued-on"><span className="auto-request-label-text">Date d’obtention du permis <RequiredMark /></span><DateField id="driver-licence-issued-on" min={form.driver.birthDate || undefined} max={currentLocalDate()} value={form.driver.licenceIssuedOn} onChange={(valeur) => updateDriver("licenceIssuedOn", valeur)} aria-invalid={Boolean(errors["driver-licence-issued-on"])} aria-describedby={errors["driver-licence-issued-on"] ? "driver-licence-issued-on-help driver-licence-issued-on-error" : "driver-licence-issued-on-help"} /><small id="driver-licence-issued-on-help">Indiquez la date d’obtention initiale, même si le permis a été renouvelé.</small><FieldError id="driver-licence-issued-on-error" message={errors["driver-licence-issued-on"]} /></label>
                <label htmlFor="driver-licence-valid-until"><span className="auto-request-label-text">Permis valable jusqu’au <RequiredMark /></span><DateField id="driver-licence-valid-until" min={form.driver.licenceIssuedOn || undefined} value={form.driver.licenceValidUntil} onChange={(valeur) => updateDriver("licenceValidUntil", valeur)} aria-invalid={Boolean(errors["driver-licence-valid-until"])} aria-describedby={errors["driver-licence-valid-until"] ? "driver-licence-valid-until-error" : undefined} /><FieldError id="driver-licence-valid-until-error" message={errors["driver-licence-valid-until"]} /></label>
              </div></div>}
            </div>
            {form.driver.isSubscriber !== null && <PartiesAttestationFields parties={form.parties} insuringOther={insuringOther} subscriberDrives={form.driver.isSubscriber}
              subscriberName={`${store.client.lastName} ${store.client.firstName}`} insuredName={`${insured.lastName} ${insured.firstName}`} errors={errors} onChange={updateParty} />}
          </section>
        )}

        {step === 2 && (
          <section aria-labelledby="auto-request-step-title">
            <AutoStepHeading number="3" title="Informations sur votre véhicule" description="Les caractéristiques essentielles permettent à votre gestionnaire d’analyser correctement votre demande." />
            <div className="auto-request-form-grid">
              <VoiceTextField id="vehicle-brand" label="Marque" value={form.vehicle.brand} onChange={(value) => updateVehicle("brand", value)} error={errors["vehicle-brand"]} required inputProps={{ autoComplete: "organization" }} />
              <VoiceTextField id="vehicle-model" label="Modèle" value={form.vehicle.model} onChange={(value) => updateVehicle("model", value)} error={errors["vehicle-model"]} required />
              <label htmlFor="vehicle-first-registration-date"><span className="auto-request-label-text">Date de première mise en circulation <RequiredMark /></span>
                <DateField id="vehicle-first-registration-date" min="1950-01-01" max={currentLocalDate()} value={form.vehicle.firstRegistrationDate} onChange={(valeur) => updateVehicle("firstRegistrationDate", valeur)} aria-invalid={Boolean(errors["vehicle-first-registration-date"])} aria-describedby={errors["vehicle-first-registration-date"] ? "vehicle-first-registration-date-error" : undefined} />
                <FieldError id="vehicle-first-registration-date-error" message={errors["vehicle-first-registration-date"]} />
              </label>
              <VoiceTextField id="vehicle-registration" label="Immatriculation" value={form.vehicle.registration} onChange={(value) => updateVehicle("registration", formatAutoRegistration(value))} error={errors["vehicle-registration"]} required inputProps={{ autoCapitalize: "characters", maxLength: 9, placeholder: "LT 123 AB" }} />
              <label htmlFor="vehicle-energy"><span className="auto-request-label-text">Énergie <RequiredMark /></span>
                <select id="vehicle-energy" value={form.vehicle.energy} onChange={(event) => updateVehicle("energy", event.target.value as AutoVehicleEnergy | "")} aria-invalid={Boolean(errors["vehicle-energy"])} aria-describedby={errors["vehicle-energy"] ? "vehicle-energy-error" : undefined}>
                  <option value="">Sélectionner</option><option value="petrol">Essence</option><option value="diesel">Diesel</option>
                </select>
                <FieldError id="vehicle-energy-error" message={errors["vehicle-energy"]} />
              </label>
              <label htmlFor="vehicle-fiscal-power"><span className="auto-request-label-text">Puissance fiscale (CV) <RequiredMark /></span>
                <input id="vehicle-fiscal-power" type="number" inputMode="numeric" min="1" max="99" step="1" value={form.vehicle.fiscalPower} onChange={(event) => updateVehicle("fiscalPower", event.target.value)} aria-invalid={Boolean(errors["vehicle-fiscal-power"])} aria-describedby={errors["vehicle-fiscal-power"] ? "vehicle-fiscal-power-error" : "vehicle-fiscal-power-help"} />
                <small className="auto-request-field-help" id="vehicle-fiscal-power-help">Cette information figure généralement sur la carte grise.</small>
                <FieldError id="vehicle-fiscal-power-error" message={errors["vehicle-fiscal-power"]} />
              </label>
              <label htmlFor="vehicle-usage"><span className="auto-request-label-text">Usage du véhicule <RequiredMark /></span>
                <select id="vehicle-usage" value={form.vehicle.usage} onChange={(event) => updateUsage(event.target.value as AutoVehicleUsage | "")} aria-invalid={Boolean(errors["vehicle-usage"])} aria-describedby={errors["vehicle-usage"] ? "vehicle-usage-error" : undefined}>
                  <option value="">Sélectionner</option>{usageOptions.map((usage)=><option value={usage} key={usage}>{usageLabels[usage]}</option>)}
                </select>
                <FieldError id="vehicle-usage-error" message={errors["vehicle-usage"]} />
              </label>
              <label htmlFor="vehicle-seat-count"><span className="auto-request-label-text">Nombre total de places (conducteur compris) <RequiredMark /></span>
                {availableSeatCounts ? (
                  <select id="vehicle-seat-count" value={form.vehicle.seatCount} onChange={(event) => updateVehicle("seatCount", event.target.value)} aria-invalid={Boolean(errors["vehicle-seat-count"])} aria-describedby={errors["vehicle-seat-count"] ? "vehicle-seat-count-error" : "vehicle-seat-count-help"}>
                    <option value="">Choisir le nombre de places</option>
                    {availableSeatCounts.map((count) => <option value={count} key={count}>{seatOptionLabel(form.vehicle.usage, count)}</option>)}
                  </select>
                ) : (
                  <input id="vehicle-seat-count" type="number" inputMode="numeric" min="1" max="100" step="1" value={form.vehicle.seatCount} onChange={(event) => updateVehicle("seatCount", event.target.value)} aria-invalid={Boolean(errors["vehicle-seat-count"])} aria-describedby={errors["vehicle-seat-count"] ? "vehicle-seat-count-error" : undefined} />
                )}
                {availableSeatCounts && <small className="auto-request-field-help" id="vehicle-seat-count-help">
                  {form.vehicle.usage === "cat4a_city_taxi" || form.vehicle.usage === "cat4b_interurban_transport"
                    ? "Le tarif Royal compte les passagers séparément ; le total affiché ajoute le conducteur."
                    : "Nombre de places fixé par le tarif Royal pour cette catégorie."}
                </small>}
                <FieldError id="vehicle-seat-count-error" message={errors["vehicle-seat-count"]} />
              </label>
              <VoiceTextField id="vehicle-chassis-number" label="Numéro de châssis" value={form.vehicle.chassisNumber} onChange={(value) => updateVehicle("chassisNumber", normalizeChassisNumber(value))} error={errors["vehicle-chassis-number"]} required inputProps={{ autoCapitalize: "characters", maxLength: 17, minLength: 17, placeholder: "17 caractères alphanumériques" }} />
              <label htmlFor="vehicle-circulation-area"><span className="auto-request-label-text">Zone principale de circulation <RequiredMark /></span>
                <select id="vehicle-circulation-area" value={form.vehicle.circulationArea} onChange={(event) => updateVehicle("circulationArea", event.target.value)} aria-invalid={Boolean(errors["vehicle-circulation-area"])} aria-describedby={errors["vehicle-circulation-area"] ? "vehicle-circulation-area-error" : "vehicle-circulation-area-help"}>
                  <option value="">Sélectionner</option>
                  <option value="A">Zone A</option>
                  <option value="B">Zone B</option>
                  <option value="C">Zone C</option>
                </select>
                <small className="auto-request-field-help" id="vehicle-circulation-area-help">Choisissez la zone tarifaire indiquée par votre gestionnaire.</small>
                <FieldError id="vehicle-circulation-area-error" message={errors["vehicle-circulation-area"]} />
              </label>
              <VehicleAttestationFields vehicle={form.vehicle} errors={errors} onChange={updateVehicle} />
              <label htmlFor="vehicle-estimated-value">Valeur actuelle du véhicule (FCFA) <span className="field-optional">Facultatif</span>
                <input id="vehicle-estimated-value" type="number" inputMode="numeric" min="1" value={form.vehicle.estimatedValue} onChange={(event) => updateVehicle("estimatedValue", event.target.value)} aria-invalid={Boolean(errors["vehicle-estimated-value"])} aria-describedby={errors["vehicle-estimated-value"] ? "vehicle-estimated-value-error" : undefined} placeholder="À renseigner si vous la connaissez" />
                <FieldError id="vehicle-estimated-value-error" message={errors["vehicle-estimated-value"]} />
              </label>
            </div>
            <div className="auto-request-vehicle-questions">
              {concerneLicenceTransport(form.vehicle.usage) && <div>
                <BinaryChoice id="vehicle-transport-licence" legend="Le véhicule possède-t-il une licence de transport (LT) ?" value={form.vehicle.hasTransportLicence} error={errors["vehicle-transport-licence"]} onChange={value => { updateVehicle("hasTransportLicence", value); clearError("vehicle-transport-licence"); }} required />
                <p className="auto-request-field-help">Sans licence de transport, le tarif général de la DTA s’applique. Votre demande reste possible.</p>
                {form.vehicle.hasTransportLicence === true && <p className="auto-request-field-help">Vous pourrez déposer la licence de transport dans les Documents de votre dossier.</p>}
              </div>}
              {tarifDta !== undefined && <p className="self-start rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700" role="status">DTA à ajouter : <strong>{formatFcfa(tarifDta)}</strong>. {form.hasVignette ? "Déjà acquittée." : concerneLicenceTransport(form.vehicle.usage) && form.vehicle.hasTransportLicence ? "Tarif avec LT." : "Tarif général."}</p>}
              <BinaryChoice id="vehicle-flammable" legend="Le véhicule transporte-t-il des matières inflammables ?" value={form.vehicle.carriesFlammableMaterials} error={errors["vehicle-flammable"]} onChange={(value) => { updateVehicle("carriesFlammableMaterials", value); clearError("vehicle-flammable"); }} required />
              <BinaryChoice id="vehicle-trailer" legend="Le véhicule utilise-t-il une remorque ?" value={form.vehicle.hasTrailer} error={errors["vehicle-trailer"]} onChange={(value) => { updateVehicle("hasTrailer", value); clearError("vehicle-trailer"); }} required />
              {form.vehicle.hasTrailer && <TrailerRegistrationField vehicle={form.vehicle} errors={errors} onChange={updateVehicle} />}
            </div>
          </section>
        )}

        {step === 3 && (
          <section aria-labelledby="auto-request-step-title">
            <AutoStepHeading number="4" title="Pour quelle période souhaitez-vous être assuré ?" description="Choisissez une durée, puis indiquez la date de prise d’effet souhaitée." />
            <fieldset id="duration-options" className="auto-request-duration-grid" aria-describedby={errors.duration ? "duration-error" : undefined}>
              <legend>Durée souhaitée <RequiredMark /></legend>
              {durationOptionsForUsage(form.vehicle.usage).map((duration) => <label className={form.coverage.durationMonths === duration ? "selected" : ""} key={duration}>
                <input id={`duration-${duration}`} type="radio" name="duration" value={duration} checked={form.coverage.durationMonths === duration} onChange={() => {
                  updateCoverage("durationMonths", duration);
                  clearError("duration");
                }} />
                <CalendarDays size={19} /><strong>{duration} mois</strong>{form.coverage.durationMonths === duration && <Check size={17} />}
              </label>)}
            </fieldset>
            <FieldError id="duration-error" message={errors.duration} />
            <div className="auto-request-date-block">
              <label htmlFor="desired-start-date"><span className="auto-request-label-text">Date souhaitée de prise d’effet <RequiredMark /></span>
                <DateField id="desired-start-date" min={dateCouranteCameroun()} value={form.coverage.desiredStartDate} required aria-required="true" onChange={(valeur) => {
                  updateCoverage("desiredStartDate", valeur);
                  clearError("desired-start-date");
                }} aria-invalid={Boolean(errors["desired-start-date"])} aria-describedby={errors["desired-start-date"] ? "desired-start-date-error" : undefined} />
                <FieldError id="desired-start-date-error" message={errors["desired-start-date"]} />
              </label>
              <label htmlFor="coverage-expiry-date"><span className="auto-request-label-text">Date d’échéance</span>
                <DateField id="coverage-expiry-date" value={dateEcheanceAssurance(form.coverage.desiredStartDate, form.coverage.durationMonths)} readOnly aria-describedby="coverage-expiry-help" onChange={() => undefined} />
                <small id="coverage-expiry-help" className="auto-request-field-help">Calculée automatiquement selon la date d’effet et la durée. Couverture jusqu’à cette date incluse.</small>
              </label>
            </div>
            <div className="auto-request-duration-vignette">
              <BinaryChoice id="has-vignette" legend="La DTA a-t-elle déjà été acquittée ?" value={form.hasVignette} error={errors["has-vignette"]} onChange={(value) => {
                updateForm((current) => ({ ...current, hasVignette: value }));
                clearError("has-vignette");
              }} required />
            </div>
          </section>
        )}

        {step === 4 && (
          <section aria-labelledby="auto-request-step-title">
            <AutoStepHeading number="5" title="Choisissez vos garanties" description="La Responsabilité Civile et la Défense et Recours sont obligatoires. Sélectionnez ensuite les garanties complémentaires qui correspondent à votre besoin." />
            <div className="auto-request-guarantee-note"><CheckCircle2 size={19} /><div><strong>Deux garanties obligatoires incluses</strong><span>La Responsabilité Civile et la Défense et Recours sont automatiquement sélectionnées et ne peuvent pas être retirées.</span></div></div>
            <fieldset className="auto-request-guarantee-grid">
              <legend className="sr-only">Garanties souhaitées</legend>
              {guaranteeOptions.map(({ value, label, mandatory }) => {
                const selected = form.coverage.guarantees.includes(value);
                return <label className={`${selected ? "selected" : ""} ${mandatory ? "mandatory" : ""}`.trim()} key={value}>
                  <input type="checkbox" value={value} checked={selected} disabled={mandatory || (value === "glass_all_risk" && glassLocked(form.coverage.guarantees))} onChange={() => toggleGuarantee(value)} />
                  <span className="auto-request-guarantee-check">{selected && <Check size={15} />}</span>
                  <span><strong>{label}</strong><small>{mandatory ? "Obligatoire" : value === "glass_all_risk" ? "Inclus avec Dommages Tous Accidents" : "Facultative"}</small></span>
                </label>;
              })}
            </fieldset>
            {(priceValues.newValue || priceValues.estimatedValue) && <div className="auto-request-form-grid" style={{ marginTop: 22 }}>
              {priceValues.newValue && <label htmlFor="vehicle-new-value">Valeur neuve du véhicule (FCFA) <span className="field-optional">Facultatif</span>
                <input id="vehicle-new-value" type="number" inputMode="numeric" min="1" value={form.vehicle.newValue} onChange={(event) => updateVehicle("newValue", event.target.value)} aria-invalid={Boolean(errors["vehicle-new-value"])} aria-describedby="vehicle-new-value-help" />
                <small className="auto-request-field-help" id="vehicle-new-value-help">Le prix du véhicule lorsqu’il est neuf.</small>
                <FieldError id="vehicle-new-value-error" message={errors["vehicle-new-value"]} />
              </label>}
              {priceValues.estimatedValue && <label htmlFor="vehicle-estimated-value">Valeur actuelle du véhicule (FCFA) <span className="field-optional">Facultatif</span>
                <input id="vehicle-estimated-value" type="number" inputMode="numeric" min="1" value={form.vehicle.estimatedValue} onChange={(event) => updateVehicle("estimatedValue", event.target.value)} aria-invalid={Boolean(errors["vehicle-estimated-value"])} aria-describedby="vehicle-estimated-value-help" />
                <small className="auto-request-field-help" id="vehicle-estimated-value-help">Le prix auquel le véhicule se vendrait aujourd’hui.</small>
                <FieldError id="vehicle-estimated-value-error" message={errors["vehicle-estimated-value"]} />
              </label>}
              <p className="auto-request-field-help">Le prix de ces garanties dépend de la valeur du véhicule. Si vous ne la connaissez pas, votre gestionnaire la complétera avec vous.</p>
            </div>}
          </section>
        )}

        {step === 5 && (
          <section aria-labelledby="auto-request-step-title">
            <AutoStepHeading number="6" title="Vérifiez votre demande" description="Relisez les informations avant de les transmettre à votre gestionnaire." />
            <div className="auto-request-review">
              <ReviewSection title="Votre besoin" items={[["Demande", form.requestType ? requestLabels[form.requestType] : "Non renseigné"], ...(form.requestType === "other" ? [["Précision", form.otherNeed]] as Array<[string, string]> : [])]} />
              <ReviewSection title="Souscripteur et assuré" items={[["Souscripteur", `${store.client.lastName} ${store.client.firstName}`], ["Assuré", `${insured.lastName} ${insured.firstName}`], ["NIU du souscripteur", form.parties.subscriber.taxId], ["Ville du souscripteur", form.parties.subscriber.city], ...(form.driver.isSubscriber ? [] : [...(insuringOther ? [] : [["Naissance du souscripteur", formatDate(form.parties.subscriber.birthDate)]]), ["Profession du souscripteur", form.parties.subscriber.occupation]] as Array<[string, string]>), ...(insuringOther ? [["Naissance de l’assuré", formatDate(form.parties.insured.birthDate)], ["Téléphone de l’assuré", form.parties.insured.phone], ["NIU de l’assuré", form.parties.insured.taxId], ["Profession de l’assuré", form.parties.insured.occupation], ["Ville de l’assuré", form.parties.insured.city]] as Array<[string, string]> : [])]} />
              <ReviewSection title="Conducteur habituel" items={[
                ["Conducteur", form.driver.isSubscriber ? `${store.client.lastName} ${store.client.firstName}` : `${form.driver.lastName} ${form.driver.firstNames}`],
                ["Date de naissance", formatDate(form.driver.birthDate)],
                ["Profession", driverOccupationLabel(form.driver.occupationCategory, form.driver.occupation)],
                ["Permis", `${form.driver.licenceNumber} · catégorie ${form.driver.licenceCategory}`],
                ["Permis obtenu le", formatDate(form.driver.licenceIssuedOn)],
                ["Permis valable jusqu’au", formatDate(form.driver.licenceValidUntil)],
              ]} />
              <ReviewSection title="Votre véhicule" items={[
                ["Véhicule", `${form.vehicle.brand} ${form.vehicle.model}`], ["Première mise en circulation", formatDate(form.vehicle.firstRegistrationDate)],
                ["Immatriculation", form.vehicle.registration.toUpperCase()], ["Énergie", form.vehicle.energy ? energyLabels[form.vehicle.energy] : "Non renseignée"],
                ["Puissance fiscale", `${form.vehicle.fiscalPower} CV`], ["Nombre de places", form.vehicle.seatCount], ["Numéro de châssis", form.vehicle.chassisNumber.toUpperCase()], ["Usage", form.vehicle.usage ? usageLabels[form.vehicle.usage] : "Non renseigné"],
                ...(concerneLicenceTransport(form.vehicle.usage) ? [["Licence de transport (LT)", form.vehicle.hasTransportLicence ? "Oui" : "Non — tarif général de la DTA"]] as Array<[string, string]> : []),
                ["Zone de circulation", form.vehicle.circulationArea ? `Zone ${form.vehicle.circulationArea}` : "Non renseignée"],
                ["Matières inflammables", form.vehicle.carriesFlammableMaterials ? "Oui" : "Non"], ["Remorque", form.vehicle.hasTrailer ? `Oui · ${form.vehicle.trailerRegistration}` : "Non"], ["Genre", carGenres[form.vehicle.asacGenre] ?? "Non renseigné"], ["Type", carTypes[form.vehicle.asacType] ?? "Non renseigné"],
                ["Valeur actuelle", form.vehicle.estimatedValue ? formatFcfa(Number(form.vehicle.estimatedValue)) : "Non renseignée"],
                ...(form.vehicle.newValue ? [["Valeur neuve", formatFcfa(Number(form.vehicle.newValue))]] as Array<[string, string]> : []),
              ]} />
              <ReviewSection title="Période de couverture" items={[["Durée", `${form.coverage.durationMonths} mois`], ["Prise d’effet", formatDate(form.coverage.desiredStartDate)], ["Échéance incluse", formatDate(dateEcheanceAssurance(form.coverage.desiredStartDate, form.coverage.durationMonths))]]} />
              <ReviewSection title="Garanties choisies" items={[["Obligatoires", `${guaranteeLabels.civil_liability} · ${guaranteeLabels.defense_and_recours}`], ["Complémentaires", form.coverage.guarantees.filter((item) => item !== "civil_liability" && item !== "defense_and_recours").map((item) => guaranteeLabels[item]).join(" · ") || "Aucune garantie complémentaire"]]} />
              <ReviewSection title="DTA" items={[["DTA déjà acquittée", form.hasVignette ? "Oui" : "Non"]]} />
            </div>
            <div className="auto-request-doc-note"><FileText size={20} /><div><strong>Documents à fournir ultérieurement</strong><p>Certains documents pourront être demandés ultérieurement pour finaliser votre dossier. Vous pourrez les déposer dans le module Documents de votre espace client.</p></div></div>
          </section>
        )}

        {Object.keys(errors).length > 0 && <div className="form-alert error auto-request-error-summary" role="alert"><CircleAlert size={18} /><span>Vérifiez les champs signalés avant de continuer.</span></div>}
        {submissionError && <div className="form-alert error auto-request-error-summary" role="alert"><CircleAlert size={18} /><span>{submissionError}</span></div>}
        {!estSaisieBackoffice() && <div className="auto-request-save"><Save size={15} /><span>Brouillon enregistré automatiquement pendant cette session</span></div>}
        <div className="flow-actions auto-request-actions">
          {step > 0 && <button className="button button-secondary" type="button" onClick={goToPreviousStep}><ChevronLeft size={18} /> Précédent</button>}
          <button className="button button-primary" type="submit" disabled={submitting}>{submitting ? "Transmission…" : step === STEP_LABELS.length - 1 ? (estSaisieBackoffice() ? "Enregistrer la souscription" : "Envoyer ma demande") : "Continuer"}{!submitting && step < STEP_LABELS.length - 1 && <ChevronRight size={18} />}</button>
        </div>
      </form>
    </div>
  );
}

function AutoStepHeading({ number, title, description }: { number: string; title: string; description: string }) {
  return <header className="flow-heading auto-request-heading"><span>{number}</span><div><small>Étape {number} sur {STEP_LABELS.length}</small><h2 id="auto-request-step-title" tabIndex={-1}>{title}</h2><p>{description}</p></div></header>;
}

interface SpeechRecognitionResultEventLike {
  results: ArrayLike<{ 0?: { transcript?: string } }>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;
type VoiceEnabledWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

function appendDictation(current: string, transcript: string) {
  const normalized = transcript.trim();
  if (!normalized) return current;
  return current.trim() ? `${current.trimEnd()} ${normalized}` : normalized;
}

function VoiceDictationButton({ fieldLabel, onTranscript }: { fieldLabel: string; onTranscript: (transcript: string) => void }) {
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => () => {
    recognitionRef.current?.abort();
  }, []);

  const toggleListening = () => {
    if (recognitionRef.current && listening) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
      setListening(false);
      setMessage("Écoute arrêtée.");
      return;
    }

    const speechWindow = window as VoiceEnabledWindow;
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setMessage("La dictée vocale n’est pas disponible dans ce navigateur.");
      return;
    }

    const recognition = new Recognition();
    recognition.lang = "fr-FR";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results).map((result) => result[0]?.transcript ?? "").join(" ").trim();
      if (transcript) onTranscript(transcript);
      setMessage(transcript ? "Texte ajouté." : "Aucune parole reconnue.");
    };
    recognition.onerror = (event) => {
      const permissionDenied = event.error === "not-allowed" || event.error === "service-not-allowed";
      setMessage(permissionDenied ? "Autorisation du microphone refusée." : "La dictée n’a pas pu être effectuée.");
      setListening(false);
      recognitionRef.current = null;
    };
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    setListening(true);
    setMessage("Écoute en cours…");
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setMessage("Impossible de démarrer la dictée vocale.");
    }
  };

  return <div className="auto-request-voice-action">
    <button className={listening ? "listening" : ""} type="button" onClick={toggleListening} aria-pressed={listening} aria-label={`${listening ? "Arrêter la dictée" : "Dicter"} — ${fieldLabel}`} title={`${listening ? "Arrêter la dictée" : "Dicter"} pour ${fieldLabel}`}>
      {listening ? <Square size={15} fill="currentColor" /> : <Mic size={17} />}<span>{listening ? "Arrêter" : "Dicter"}</span>
    </button>
    {message && <small className={listening ? "listening" : ""} aria-live="polite">{message}</small>}
  </div>;
}

interface VoiceTextFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  required?: boolean;
  optional?: boolean;
  className?: string;
  inputProps?: Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "value" | "onChange">;
}

function VoiceTextField({ id, label, value, onChange, error, required, optional, className = "", inputProps }: VoiceTextFieldProps) {
  return <div className={`auto-request-field ${className}`.trim()}>
    <label htmlFor={id}><span className="auto-request-label-text">{label}{required && <RequiredMark />}</span>{optional && <span className="field-optional">Facultatif</span>}</label>
    <div className="auto-request-voice-shell">
      <input {...inputProps} id={id} value={value} onChange={(event) => onChange(event.target.value)} required={required} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} />
      <VoiceDictationButton fieldLabel={label} onTranscript={(transcript) => onChange(appendDictation(value, transcript))} />
    </div>
    <FieldError id={`${id}-error`} message={error} />
  </div>;
}

export function VoiceTextarea({ id, label, value, onChange, error, required, optional, placeholder, rows = 5 }: { id: string; label: string; value: string; onChange: (value: string) => void; error?: string; required?: boolean; optional?: boolean; placeholder?: string; rows?: number }) {
  return <div className="auto-request-field auto-request-voice-textarea">
    <label htmlFor={id}><span className="auto-request-label-text">{label}{required && <RequiredMark />}</span>{optional && <span className="field-optional">Facultatif</span>}</label>
    <div className="auto-request-voice-shell">
      <textarea id={id} rows={rows} value={value} onChange={(event) => onChange(event.target.value)} required={required} placeholder={placeholder} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} />
      <VoiceDictationButton fieldLabel={label} onTranscript={(transcript) => onChange(appendDictation(value, transcript))} />
    </div>
    <FieldError id={`${id}-error`} message={error} />
  </div>;
}

function RequiredMark() {
  return <><span className="auto-request-required" aria-hidden="true">*</span><span className="sr-only"> obligatoire</span></>;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <small className="auto-request-field-error" id={id}><CircleAlert size={13} /> {message}</small> : null;
}

function BinaryChoice({ id, legend, value, error, onChange, required = false }: { id: string; legend: string; value: boolean | null; error?: string; onChange: (value: boolean) => void; required?: boolean }) {
  return <fieldset className="auto-request-binary" aria-describedby={error ? `${id}-error` : undefined}>
    <legend>{legend}{required && <RequiredMark />}</legend>
    <div>
      <label className={value === true ? "selected" : ""}><input id={`${id}-yes`} type="radio" name={id} checked={value === true} onChange={() => onChange(true)} /><span>Oui</span>{value === true && <Check size={16} />}</label>
      <label className={value === false ? "selected" : ""}><input id={`${id}-no`} type="radio" name={id} checked={value === false} onChange={() => onChange(false)} /><span>Non</span>{value === false && <Check size={16} />}</label>
    </div>
    <FieldError id={`${id}-error`} message={error} />
  </fieldset>;
}

function PartySummary({ title, badge, name, phone, email }: { title: string; badge: string; name: string; phone: string; email: string }) {
  return <article className="auto-request-party-card"><header><strong>{title}</strong><span>{badge}</span></header><h3>{name}</h3><p>{phone}</p><p>{email}</p><small>{title === "Souscripteur" ? "Informations vérifiées dans votre profil" : "Informations de la personne assurée"}</small></article>;
}

function ReviewSection({ title, items }: { title: string; items: Array<[string, string]> }) {
  return <section><h3>{title}</h3>{items.map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</section>;
}
