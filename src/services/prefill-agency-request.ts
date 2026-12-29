import {normaliserGarantiesMoto} from "./moto-guarantees";
import type {AutoRequestFormState} from "../pages/auto-request-form";
import type {MotoRequestFormState} from "../pages/moto-request-form";
import {obtenirRepriseSaisie} from "./saisie-backoffice";

export function prefillAgencyAuto(initial:AutoRequestFormState):AutoRequestFormState {
  const source=obtenirRepriseSaisie();const auto=source?.request.automobileRequest;
  if(!source||auto?.completionMode!=="self_service")return initial;
  const d=auto.driver,v=auto.vehicle;
  return {...initial,requestType:source.contratRenouvelableId?"renewal":"new_vehicle",renewalContractId:source.contratRenouvelableId??"",otherNeed:"",
    driver:{isSubscriber:d.isSubscriber,firstNames:d.firstNames??"",lastName:d.lastName??"",phone:d.phone??"",birthDate:d.birthDate??"",occupation:d.occupation??"",occupationCategory:d.occupationCategory??(d.occupation?"autre":""),licenceNumber:d.licenceNumber??"",licenceCategory:d.licenceCategory??"",licenceIssuedOn:d.licenceIssuedOn??"",licenceValidUntil:d.licenceValidUntil??""},
    vehicle:{...initial.vehicle,category:v.category,brand:v.brand,model:v.model,firstRegistrationDate:v.firstRegistrationDate??"",registration:v.registration,energy:v.energy,fiscalPower:String(v.fiscalPower),seatCount:String(v.seatCount),chassisNumber:v.chassisNumber,circulationArea:v.circulationArea,usage:v.usage,hasTransportLicence:v.hasTransportLicence??null,estimatedValue:v.estimatedValue==null?"":String(v.estimatedValue),newValue:v.newValue==null?"":String(v.newValue),carriesFlammableMaterials:v.carriesFlammableMaterials,hasTrailer:v.hasTrailer},
    coverage:{durationMonths:auto.coverage.durationMonths,desiredStartDate:source.dateEffetSuggeree??"",guarantees:Array.from(new Set(["civil_liability","defense_and_recours",...auto.coverage.guarantees])) as AutoRequestFormState["coverage"]["guarantees"]},hasVignette:auto.hasVignette,
  };
}
export function prefillAgencyMoto(initial:MotoRequestFormState):MotoRequestFormState {
  const source=obtenirRepriseSaisie();const moto=source?.request.motoRequest;
  if(!source||moto?.completionMode!=="self_service")return initial;
  const d=moto.driver,v=moto.vehicle;
  return {...initial,requestType:source.contratRenouvelableId?"renewal":"new_vehicle",renewalContractId:source.contratRenouvelableId??"",otherNeed:"",
    driver:{isSubscriber:d.isSubscriber,firstNames:d.firstNames??"",lastName:d.lastName??"",phone:d.phone??"",birthDate:d.birthDate??"",occupation:d.occupation??"",licenceNumber:d.licenceNumber??"",licenceCategory:"A",licenceIssuedOn:d.licenceIssuedOn??"",licenceValidUntil:d.licenceValidUntil??""},
    vehicle:{...initial.vehicle,brand:v.brand,model:v.model,firstRegistrationDate:v.firstRegistrationDate??"",registration:v.registration,energy:v.energy,cylinderCapacity:String(v.cylinderCapacity),seatCount:String(v.seatCount),chassisNumber:v.chassisNumber,usage:v.usage,estimatedValue:v.estimatedValue==null?"":String(v.estimatedValue),carriesFlammableMaterials:v.carriesFlammableMaterials,hasTrailer:v.hasTrailer},
    coverage:{durationMonths:moto.coverage.durationMonths,desiredStartDate:source.dateEffetSuggeree??"",guarantees:normaliserGarantiesMoto(moto.coverage.guarantees)},hasVignette:moto.hasVignette,
  };
}

export function valeurHistorique(valeur:string|undefined,type:string):string {
  if(!valeur||valeur==="Non renseigné"||valeur==="Non renseignée")return "";
  if(type==="number"){
    const nombre=valeur.replace(/[^0-9,.-]/g,"").replace(",",".");
    return nombre&&Number.isFinite(Number(nombre))?nombre:"";
  }
  if(type==="date"){
    if(/^\d{4}-\d{2}-\d{2}$/.test(valeur))return valeur;
    const mois=["janvier","fevrier","mars","avril","mai","juin","juillet","aout","septembre","octobre","novembre","decembre"];
    const date=valeur.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);
    const m=date?mois.indexOf(date[2]):-1;
    return date&&m>=0?`${date[3]}-${String(m+1).padStart(2,"0")}-${date[1].padStart(2,"0")}`:"";
  }
  return valeur;
}
