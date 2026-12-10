import type {MotoGuarantee} from "../types/domain";

export const motoGuaranteeOptions: Array<{value:MotoGuarantee;label:string;mandatory?:boolean}> = [
  {value:"civil_liability",label:"Responsabilité civile / Recours des tiers incendie",mandatory:true},
  {value:"fire",label:"Incendie"},
  {value:"driver_personal_accident",label:"Individuelle accidents — conducteur uniquement"},
];

export const motoGuaranteeLabels = Object.fromEntries(motoGuaranteeOptions.map(g=>[g.value,g.label])) as Record<MotoGuarantee,string>;

export function normaliserGarantiesMoto(valeurs:readonly unknown[]):MotoGuarantee[]{
  return [...new Set<MotoGuarantee>(["civil_liability",...valeurs.filter((v):v is MotoGuarantee=>motoGuaranteeOptions.some(g=>g.value===v))])];
}

// Les anciens choix restent lisibles dans l'historique, sans être proposés à nouveau.
const anciennesGaranties:Record<string,string>={defense_and_recours:"Défense et recours",ipt:"Individuelle personnes transportées",third_party_collision:"Tierce collision",all_accident_damage:"Dommages tous accidents",robbery:"Vol par braquage",total_theft:"Vol total",total_partial_theft:"Vol total / partiel",repair_assistance:"Assistance à réparation",advance_on_recours:"Avance sur recours"};
export const libelleGarantieMoto=(code:string)=>motoGuaranteeLabels[code as MotoGuarantee]??anciennesGaranties[code]??code;
