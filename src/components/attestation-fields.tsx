// Questions ajoutées pour l'attestation d'assurance : personnes, genre, type, poids et remorque.
import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { carGenres, carTypes, motoGenres, partyFieldId, partyFields, requiresWeights, type PartiesAttestation, type PartyField, type VehicleAttestation } from "../services/attestation";
import { currentLocalDate } from "../services/vehicle-identifiers";
import type { AutoVehicleUsage } from "../types/domain";
import { DateField } from "./date-field";
import { MetierSelect } from "./metier-select";

const Required = () => <><span className="auto-request-required" aria-hidden="true">*</span><span className="sr-only"> obligatoire</span></>;

function Field({ id, label, error, help, children }: { id: string; label: string; error?: string; help?: string; children: ReactNode }) {
  return <div className="auto-request-field">
    <label htmlFor={id}><span className="auto-request-label-text">{label} <Required /></span></label>
    {children}
    {help && <small className="auto-request-field-help" id={`${id}-help`}>{help}</small>}
    {error && <small className="auto-request-field-error" id={`${id}-error`}><CircleAlert size={13} /> {error}</small>}
  </div>;
}

const describedBy = (id: string, error?: string, help?: string) => [error && `${id}-error`, help && `${id}-help`].filter(Boolean).join(" ") || undefined;

const labels: Record<PartyField, string> = { birthDate: "Date de naissance", phone: "Téléphone", occupation: "Profession", taxId: "NIU", city: "Ville" };

export function PartiesAttestationFields({ parties, insuringOther, subscriberDrives, subscriberName, insuredName, errors, onChange }: {
  parties: PartiesAttestation;
  insuringOther: boolean;
  subscriberDrives: boolean;
  subscriberName: string;
  insuredName: string;
  errors: Record<string, string>;
  onChange: (role: "subscriber" | "insured", field: PartyField, value: string) => void;
}) {
  return <>{(["subscriber", "insured"] as const).map(role => {
    const fields = partyFields(role, insuringOther, subscriberDrives);
    if (!fields.length) return null;
    const party = parties[role];
    return <div className="auto-request-driver-block" key={role}><div className="auto-request-driver-fields">
      <h3>Pour l’attestation d’assurance : {role === "subscriber" ? subscriberName : insuredName}</h3>
      <div className="auto-request-form-grid">{fields.map(field => {
        const id = partyFieldId(role, field);
        const error = errors[id];
        const help = field === "taxId" ? "Numéro d’identifiant unique délivré par les impôts." : undefined;
        const change = (value: string) => onChange(role, field, value);
        return <Field key={field} id={id} label={labels[field]} error={error} help={help}>
          {field === "birthDate" ? <DateField id={id} max={currentLocalDate()} value={party.birthDate} onChange={change} aria-invalid={Boolean(error)} aria-describedby={describedBy(id, error)} />
            : field === "occupation" ? <MetierSelect id={id} value={party.occupation} onChange={metier => change(metier.libelle)} required invalid={Boolean(error)} describedBy={describedBy(id, error)} />
              : <input id={id} type={field === "phone" ? "tel" : "text"} value={party[field]} maxLength={field === "city" ? 120 : field === "taxId" ? 40 : 32} required
                onChange={event => change(field === "taxId" ? event.target.value.toUpperCase() : event.target.value)} aria-invalid={Boolean(error)} aria-describedby={describedBy(id, error, help)} />}
        </Field>;
      })}</div>
    </div></div>;
  })}</>;
}

type VehicleProps = {
  vehicle: VehicleAttestation & { usage: AutoVehicleUsage | string };
  errors: Record<string, string>;
  onChange: (key: keyof VehicleAttestation, value: string) => void;
};

export function VehicleAttestationFields({ vehicle, moto = false, errors, onChange }: VehicleProps & { moto?: boolean }) {
  const list = (key: "asacGenre" | "asacType", id: string, label: string, options: Record<string, string>, help: string) =>
    <Field id={id} label={label} error={errors[id]} help={help}>
      <select id={id} value={vehicle[key]} required onChange={event => onChange(key, event.target.value)} aria-invalid={Boolean(errors[id])} aria-describedby={describedBy(id, errors[id], help)}>
        <option value="">Sélectionner</option>
        {Object.entries(options).map(([code, text]) => <option key={code} value={code}>{text}</option>)}
      </select>
    </Field>;
  const weight = (key: "payloadWeight" | "emptyWeight", id: string, label: string) =>
    <Field id={id} label={label} error={errors[id]} help="Indiqué sur la carte grise.">
      <input id={id} type="number" inputMode="numeric" min={key === "payloadWeight" ? 0 : 1} max={100000} step={1} value={vehicle[key]} required
        onChange={event => onChange(key, event.target.value)} aria-invalid={Boolean(errors[id])} aria-describedby={describedBy(id, errors[id], "aide")} />
    </Field>;
  return <>
    {list("asacGenre", "vehicle-asac-genre", moto ? "Genre de la moto" : "Genre du véhicule", moto ? motoGenres : carGenres, "Il figure sur la carte grise.")}
    {!moto && list("asacType", "vehicle-asac-type", "Type du véhicule", carTypes, "Proposé selon l’usage : vérifiez-le.")}
    {!moto && requiresWeights(vehicle.usage as AutoVehicleUsage) && <>
      {weight("payloadWeight", "vehicle-payload-weight", "Charge utile (kg)")}
      {weight("emptyWeight", "vehicle-empty-weight", "Poids à vide (kg)")}
    </>}
  </>;
}

export function TrailerRegistrationField({ vehicle, errors, onChange }: VehicleProps) {
  const id = "vehicle-trailer-registration";
  return <Field id={id} label="Immatriculation de la remorque" error={errors[id]}>
    <input id={id} value={vehicle.trailerRegistration} maxLength={40} required autoCapitalize="characters" onChange={event => onChange("trailerRegistration", event.target.value.toUpperCase())}
      aria-invalid={Boolean(errors[id])} aria-describedby={describedBy(id, errors[id])} />
  </Field>;
}
