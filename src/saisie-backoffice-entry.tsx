import {versDemandePortail} from "./services/automobile-request-api";
import {toPortalRequest} from "./services/general-request-api";
import {useEffect,useState} from "react";
import {createRoot} from "react-dom/client";
import {SaisieClientProvider} from "./app/portal-context";
import {NewRequestPage} from "./pages/flow-pages";
import {configurerSaisieBackoffice} from "./services/saisie-backoffice";
import type {Client} from "./types/domain";
import "./styles.css";
import "./saisie-backoffice.css";

function App(){
  const [client,setClient]=useState<Client|null>(null);
  const [erreur,setErreur]=useState("");
  useEffect(()=>{
    let canal="";
    const attentes=new Map<string,{resolve:(valeur:unknown)=>void;reject:(cause:Error)=>void}>();
    const recevoir=(event:MessageEvent)=>{
      if(event.origin!==location.origin||event.source!==parent)return;
      const data=event.data;
      if(data?.type==="saisie:init"&&!canal){
        canal=data.canal;
        const source=data.reprise;
        configurerSaisieBackoffice((operation,donnees)=>new Promise((resolve,reject)=>{
          const id=crypto.randomUUID();attentes.set(id,{resolve,reject});setErreur("");
          parent.postMessage({type:"saisie:appel",canal,id,operation,donnees},location.origin);
        }),source?{request:source.produit==="automobile"?versDemandePortail(source.demande):toPortalRequest(source.demande),reference:source.reference,contratRenouvelableId:source.contrat_renouvelable_id,dateEffetSuggeree:source.date_effet_suggeree}:undefined);
        setClient(data.client);
      }
      if(data?.type==="saisie:resultat"&&data.canal===canal){
        const attente=attentes.get(data.id);if(!attente)return;attentes.delete(data.id);
        if(data.erreur){setErreur(data.erreur);attente.reject(new Error(data.erreur));}
        else attente.resolve(data.resultat);
      }
    };
    const observer=new ResizeObserver(()=>{
      if(canal)parent.postMessage({type:"saisie:taille",canal,hauteur:document.getElementById("root")!.getBoundingClientRect().height+4},location.origin);
    });
    observer.observe(document.getElementById("root")!);
    let etape="";
    const navigation=new MutationObserver(()=>{
      const courante=document.querySelector('[aria-current="step"]')?.textContent??document.querySelector("h1")?.textContent??"";
      if(canal&&courante!==etape){etape=courante;parent.postMessage({type:"saisie:etape",canal},location.origin)}
    });
    navigation.observe(document.getElementById("root")!,{subtree:true,childList:true,attributes:true,attributeFilter:["aria-current"]});
    window.addEventListener("message",recevoir);
    parent.postMessage({type:"saisie:pret"},location.origin);
    return()=>{observer.disconnect();navigation.disconnect();window.removeEventListener("message",recevoir);};
  },[]);
  return <main className="saisie-agence-formulaire" style={{padding:8,maxWidth:1250,margin:"auto"}}>{erreur&&<div role="alert" className="form-alert error">{erreur}</div>}{client?<SaisieClientProvider client={client} onNavigate={()=>undefined}><NewRequestPage/></SaisieClientProvider>:<p>Chargement du formulaire…</p>}</main>;
}
createRoot(document.getElementById("root")!).render(<App/>);
