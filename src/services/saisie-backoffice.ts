import type {InsuranceRequest} from "../types/domain";

type Transport = (operation: string, donnees?: unknown) => Promise<unknown>;
export type RepriseSaisieAgence = {
  request: InsuranceRequest;
  reference: string;
  contratRenouvelableId: string | null;
  dateEffetSuggeree: string | null;
};
let transport: Transport | undefined;
let reprise: RepriseSaisieAgence | undefined;
export function configurerSaisieBackoffice(valeur: Transport, source?: RepriseSaisieAgence) { transport = valeur; reprise = source; }
export function estSaisieBackoffice() { return Boolean(transport); }
export function obtenirRepriseSaisie() { return transport ? reprise : undefined; }
export function appelerSaisieBackoffice<T>(operation: string, donnees?: unknown): Promise<T> {
  if (!transport) throw new Error("Saisie agence non initialisée.");
  return transport(operation, donnees) as Promise<T>;
}
