type Transport = (operation: string, donnees?: unknown) => Promise<unknown>;
let transport: Transport | undefined;
export function configurerSaisieBackoffice(valeur: Transport) { transport = valeur; }
export function estSaisieBackoffice() { return Boolean(transport); }
export function appelerSaisieBackoffice<T>(operation: string, donnees?: unknown): Promise<T> {
  if (!transport) throw new Error("Saisie agence non initialisée.");
  return transport(operation, donnees) as Promise<T>;
}
