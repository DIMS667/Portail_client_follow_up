// Champ date toujours affiché en JJ/MM/AAAA : le champ natif suit la langue du navigateur (souvent MM/JJ/AAAA).
// La valeur reçue et renvoyée reste au format AAAA-MM-JJ. L'icône ouvre le calendrier du navigateur.
import { useEffect, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { erreurDate, isoVersTexte, masquerDate, texteVersIso } from "../services/dates-fr";
import "./date-field.css";

type Props = {
  id?: string;
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  readOnly?: boolean;
  disabled?: boolean;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-required"?: boolean | "true" | "false";
};

export function DateField({ id, value, onChange, min, max, required, readOnly, disabled, ...aria }: Props) {
  const [texte, setTexte] = useState(() => isoVersTexte(value));
  const [valeurConnue, setValeurConnue] = useState(value);
  const champ = useRef<HTMLInputElement>(null);
  const calendrier = useRef<HTMLInputElement>(null);

  // Valeur changée de l'extérieur (calcul, reprise) : on l'affiche sans écraser une saisie en cours.
  if (value !== valeurConnue) {
    setValeurConnue(value);
    if (value !== texteVersIso(texte)) setTexte(isoVersTexte(value));
  }

  const message = erreurDate(texte, { min, max });
  useEffect(() => { champ.current?.setCustomValidity(message ? `Date : ${message}` : ""); }, [message]);

  const saisir = (brut: string) => {
    const masque = masquerDate(brut);
    setTexte(masque);
    const iso = texteVersIso(masque);
    if (iso !== value) onChange(iso);
  };

  const ouvrirCalendrier = () => {
    const natif = calendrier.current;
    if (!natif) return;
    try { natif.showPicker(); } catch { champ.current?.focus(); }
  };

  const fige = readOnly || disabled;
  return <span className="date-field">
    <input ref={champ} id={id} type="text" inputMode="numeric" autoComplete="off" placeholder="JJ/MM/AAAA" maxLength={10}
      required={required} aria-required={required || undefined} readOnly={readOnly} disabled={disabled} value={texte}
      aria-describedby={aria["aria-describedby"]} aria-invalid={message || aria["aria-invalid"] ? true : undefined}
      onChange={event => saisir(event.target.value)} />
    {!fige && <>
      <button type="button" className="date-field-button" aria-label="Choisir dans le calendrier" onClick={ouvrirCalendrier}>
        <CalendarDays size={16} aria-hidden="true" />
      </button>
      <input ref={calendrier} className="date-field-native" type="date" tabIndex={-1} aria-hidden="true" min={min} max={max}
        value={value} onChange={event => { setTexte(isoVersTexte(event.target.value)); onChange(event.target.value); }} />
    </>}
  </span>;
}
