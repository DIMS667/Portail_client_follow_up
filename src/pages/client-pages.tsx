import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft, Bell, Bike, Building2, CalendarDays, Car, Check, CheckCircle2, ChevronRight,
  CircleAlert, CircleHelp, ClipboardList, Clock3, Download, Eye, FileCheck2, FileText, Filter, FolderOpen,
  HandCoins, HeartHandshake, HeartPulse, Home, LifeBuoy, Mail, MapPin, MessageCircle,
  LogOut, Phone, Plane, Plus, RefreshCcw, Search, ShieldCheck, Upload, UserRound,
  Trash2, WalletCards,
} from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { assetUrl } from "../app/base-path";
import { usePortal } from "../app/portal-context";
import { EmptyState, InfoCard, LinkButton, PageHeader, StatusBadge, Timeline, documentLabels, requestLabels } from "../components/portal-ui";
import { documentFolderId, documentSlotsByFolder, type DocumentFolderId, type DocumentSlotDefinition } from "../data/document-folders";
import {
  appliquerCompteAuthentifie,
  deconnecter,
  mettreAJourMonCompte,
} from "../services/authentication-api";
import {
  obtenirLienConsultation,
  supprimerDocument as supprimerDocumentServeur,
  televerserDocument,
} from "../services/documents-api";
import {
  marquerNotificationLue,
  marquerToutesNotificationsLues,
} from "../services/notifications-api";
import { obtenirLienPolice, obtenirPaiements } from "../services/subscription-api";
import "./payments-page.css";
import { isOfferChoiceLocked, paymentMethodLabels as paymentLabels } from "../services/payment-history";
import {
  formatDate, formatFcfa, markNotificationRead, removeDocument,
  signOut, updateProfile,
} from "../services/portal-service";
import type {
  AutoClaimPerson, AutoClaimVehicle, AutoGuarantee, AutoRequestType, AutoVehicleEnergy, AutoVehicleUsage,
  ClientDocument, InsuranceProduct, InsuranceRequest, MotoGuarantee, MotoVehicleEnergy, MotoVehicleUsage, Payment, PaymentSchedule,
  SelfServiceAutomobileInsuranceRequestData, SelfServiceMotoInsuranceRequestData,
} from "../types/domain";

const iconForKind: Record<string, typeof Bell> = { proposal: ClipboardList, document: FileCheck2, payment: WalletCards, contract: ShieldCheck, request: FileText, renewal: RefreshCcw, claim: LifeBuoy, message: MessageCircle };

function construireLienWhatsApp(numero: string, message: string) {
  let chiffres = numero.replace(/\D/g, "");
  if (chiffres.startsWith("00")) chiffres = chiffres.slice(2);
  if (chiffres.length === 9) chiffres = `237${chiffres}`;
  if (chiffres.length < 11) return null;
  return `https://wa.me/${chiffres}?text=${encodeURIComponent(message)}`;
}

function WhatsAppIcon({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12.04 2C6.52 2 2.08 6.48 2.08 12c0 1.77.46 3.45 1.29 4.91L2 22l5.21-1.37A9.9 9.9 0 0 0 12.04 22C17.56 22 22 17.52 22 12S17.56 2 12.04 2Zm5.84 14.05c-.25.71-1.46 1.3-2.02 1.39-.52.08-1.18.11-1.9-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5-4.56-5.15-4.76-.15-.2-1.23-1.48-1.23-2.97 0-1.49.78-2.22 1.06-2.52.28-.3.6-.38.8-.38h.58c.18.01.43-.07.68.52.25.6.85 2.07.93 2.22.08.15.13.33.03.53-.1.2-.15.33-.3.51-.15.18-.31.4-.45.53-.15.15-.3.31-.13.61.18.3.78 1.28 1.67 2.07 1.15 1.02 2.12 1.34 2.42 1.49.3.15.48.13.65-.08.18-.2.75-.88.95-1.18.2-.3.4-.25.68-.15.28.1 1.78.84 2.08.99.3.15.5.23.58.35.08.13.08.73-.17 1.44Z" />
    </svg>
  );
}

const claimStatusLabels: Record<string, string> = {
  submitted: "Déclaration reçue",
  under_review: "En cours d’analyse",
  documents_pending: "Documents attendus",
  documents_verified: "Documents vérifiés",
  sent_to_insurer: "Transmis à l’assureur",
  expertise: "En expertise",
  decision: "Décision en cours",
  indemnification: "Indemnisation en cours",
  indemnified: "Indemnisé",
  closed: "Clôturé",
};
const iconForProduct: Record<InsuranceProduct, typeof Car> = {
  automobile: Car,
  moto: Bike,
  sante: HeartPulse,
  vie_capitalisation: HandCoins,
  voyage: Plane,
  habitation: Home,
  entreprise: Building2,
  caution: ShieldCheck,
};
const documentFolders = [
  { id: "informations_personnelles", label: "Informations personnelles", description: "CNI, passeport et justificatifs personnels", icon: UserRound },
  { id: "automobile", label: "Assurance automobile", description: "Permis, carte grise et justificatifs du véhicule", icon: Car },
  { id: "sante", label: "Assurance santé", description: "Formulaires et justificatifs liés à la santé", icon: HeartPulse },
  { id: "vie_capitalisation", label: "Vie et capitalisation", description: "Pièces liées à l’épargne et à l’assurance vie", icon: HandCoins },
  { id: "habitation", label: "Assurance habitation", description: "Logement, inventaires et justificatifs du risque", icon: Home },
  { id: "voyage", label: "Assurance voyage", description: "Passeport, réservation et justificatifs de voyage", icon: Plane },
  { id: "entreprise", label: "Assurance entreprise", description: "Documents administratifs et risques professionnels", icon: Building2 },
  { id: "caution", label: "Assurance caution", description: "Marchés, contrats et pièces de l’entreprise", icon: ShieldCheck },
  { id: "sinistres", label: "Sinistres", description: "Constats, photos, rapports et justificatifs de vos déclarations", icon: LifeBuoy },
] as const;
const getRequestVehicleKind = (request: InsuranceRequest) => request.vehicleKind ?? (request.motoRequest || request.product === "moto" ? "moto" : request.automobileRequest || request.product === "automobile" ? "car" : undefined);
const autoRequestTypeLabels: Record<AutoRequestType, string> = { new_vehicle: "Assurer un nouveau véhicule", renewal: "Renouveler mon assurance", switch_insurer: "Changer d’assureur", advice: "Obtenir un conseil", other: "Autre besoin" };
const autoEnergyLabels: Record<AutoVehicleEnergy, string> = { petrol: "Essence", diesel: "Diesel" };
const autoUsageLabels: Record<AutoVehicleUsage, string> = {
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
const autoGuaranteeLabels: Record<AutoGuarantee, string> = {
  civil_liability: "Responsabilité Civile",
  defense_and_recours: "Défense et Recours",
  glass_all_risk: "Bris de Glaces en cas de TOUT RISQUE",
  glass_outside_all_risk: "Bris de Glaces hors TR",
  glass_and_light_blocks: "Bris de Glaces et Blocs feux",
  third_party_collision: "Tierce Collision",
  all_accident_damage: "Dommages Tous Accidents",
  fire: "Incendie",
  fire_and_electrical_risks: "Incendie et Risques Électriques",
  robbery: "Vol Braquage",
  total_theft: "Vol Total",
  total_partial_theft: "Vol Total / Vol Partiel",
  repair_assistance: "Assistance à Réparation",
  advance_on_recours: "Avance sur Recours",
  ipt: "IPT",
};
const motoEnergyLabels: Record<MotoVehicleEnergy, string> = { petrol: "Essence", electric: "Électrique" };
const motoUsageLabels: Record<MotoVehicleUsage, string> = {
  cat5: "CAT5 (Véhicules motorisés à deux ou trois roues)",
  cat5_bis: "CAT5 BIS (Véhicules motorisés à deux ou trois roues pour le transport de passagers à titre payant)",
};
const motoGuaranteeLabels: Record<MotoGuarantee, string> = {
  civil_liability: "Responsabilité Civile",
  defense_and_recours: "Défense et Recours",
  third_party_collision: "Tierce Collision",
  all_accident_damage: "Dommages Tous Accidents",
  fire: "Incendie",
  robbery: "Vol Braquage",
  total_theft: "Vol Total",
  total_partial_theft: "Vol Total / Vol Partiel",
  repair_assistance: "Assistance à Réparation",
  advance_on_recours: "Avance sur Recours",
  ipt: "IPT",
};

export function DashboardPage() {
  const { store, navigate } = usePortal();
  const requests = store.requests.filter((request) => request.scope === "core");
  const claims = store.claims.filter((claim) => claim.scope === "core");
  const documents = store.documents.filter((document) => Boolean(document.slotId));
  const openRequests = requests.filter((request) => request.status !== "completed");
  const activeClaims = claims.filter((claim) => claim.status !== "closed");
  const correctionDocuments = documents.filter((document) => document.status === "correction_required");
  const currentRequest = [...openRequests].sort((a, b) => b.date.localeCompare(a.date))[0];
  const currentClaim = [...activeClaims].sort((a, b) => b.date.localeCompare(a.date))[0];
  const correctionDocument = correctionDocuments[0];
  const currentAdvisor = currentRequest?.advisor ?? currentClaim?.advisor ?? null;
  const requestSteps = currentRequest?.timeline.length ?? 0;
  const completedRequestSteps = currentRequest?.timeline.filter((item) => item.done).length ?? 0;
  const requestProgress = requestSteps ? Math.round((completedRequestSteps / requestSteps) * 100) : 0;
  const recentActivities = [
    ...requests.map((request) => ({
      id: `demande-${request.id}`,
      label: `${request.productLabel} · ${requestLabels[request.status]}`,
      date: request.date,
      route: `/espace/demandes/${request.reference}`,
      kind: "request",
    })),
    ...claims.map((claim) => ({
      id: `sinistre-${claim.id}`,
      label: `${claim.reference} · ${claimStatusLabels[claim.status] ?? "Sinistre en cours"}`,
      date: claim.date,
      route: `/espace/sinistres/${claim.reference}`,
      kind: "claim",
    })),
    ...documents.filter((document) => document.date).map((document) => ({
      id: `document-${document.id}`,
      label: `${document.title} · ${documentLabels[document.status]}`,
      date: document.date!,
      route: "/espace/documents",
      kind: "document",
    })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const today = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());

  const priority = correctionDocument
    ? {
        badge: "Action requise",
        title: `Remplacez le document « ${correctionDocument.title} »`,
        description: correctionDocument.correctionMessage || "Votre gestionnaire demande une nouvelle version de ce document.",
        button: "Ouvrir mes documents",
        route: "/espace/documents",
        reference: "Document à corriger",
        progress: 0,
      }
    : currentRequest
      ? {
          badge: "Demande en cours",
          title: `${currentRequest.productLabel} : ${requestLabels[currentRequest.status]}`,
          description: currentRequest.advisor
            ? `${currentRequest.advisor.name} suit actuellement votre demande.`
            : "Votre demande est dans la file commune et sera prochainement prise en charge.",
          button: "Suivre ma demande",
          route: `/espace/demandes/${currentRequest.reference}`,
          reference: currentRequest.reference,
          progress: requestProgress,
        }
      : currentClaim
        ? {
            badge: "Sinistre en cours",
            title: `${currentClaim.reference} : ${claimStatusLabels[currentClaim.status]}`,
            description: currentClaim.advisor
              ? `${currentClaim.advisor.name} suit actuellement votre déclaration.`
              : "Votre déclaration est enregistrée et son attribution est en cours.",
            button: "Suivre mon sinistre",
            route: `/espace/sinistres/${currentClaim.reference}`,
            reference: currentClaim.reference,
            progress: Math.round((currentClaim.timeline.filter((item) => item.done).length / Math.max(1, currentClaim.timeline.length)) * 100),
          }
        : {
            badge: "Espace à jour",
            title: "Aucune action n’est requise pour le moment.",
            description: "Vous pouvez créer une demande ou déclarer un sinistre depuis votre espace sécurisé.",
            button: "Faire une demande",
            route: "/espace/demandes/nouvelle",
            reference: "Aucun dossier en attente",
            progress: 100,
          };
  return (
    <div className="grid gap-6 lg:gap-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><span className="text-[11px] font-bold uppercase tracking-[.16em] text-brand-red">{today}</span><h1 className="mt-1 text-[clamp(2rem,4vw,3.25rem)] font-semibold tracking-[-.045em] text-slate-950">Bonjour {store.client.lastName} {store.client.firstName}</h1><p className="mt-2 text-[15px] text-slate-600">Retrouvez l’état réel de vos démarches et documents.</p></div>
        <LinkButton to="/espace/demandes/nouvelle"><Plus size={18} /> Nouvelle demande</LinkButton>
      </header>

      <section className="relative overflow-hidden rounded-2xl bg-[linear-gradient(120deg,#510811_0%,#86101a_60%,#ad151e_100%)] p-5 text-white shadow-[0_22px_60px_rgba(94,10,19,.2)] sm:p-7 lg:grid lg:grid-cols-[1.45fr_.75fr] lg:gap-10">
        <div className="relative z-10"><Badge className="border-white/10 bg-white/10 text-orange-100">{priority.badge}</Badge><h2 className="mt-5 max-w-xl text-2xl font-semibold leading-tight tracking-[-.03em] text-white sm:text-3xl">{priority.title}</h2><p className="mt-3 max-w-xl text-sm leading-6 text-red-50/75">{priority.description}</p><Button type="button" size="lg" className="mt-6 h-11 rounded-xl bg-white px-5 font-semibold text-brand-ink hover:bg-brand-soft" onClick={() => navigate(priority.route)}>{priority.button} <ChevronRight size={17} /></Button></div>
        <div className="relative z-10 mt-7 border-t border-white/10 pt-6 lg:mt-0 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-1"><span className="text-[11px] font-bold uppercase tracking-[.14em] text-red-100/60">{priority.reference}</span><div className="mt-4 flex items-end justify-between"><div><strong className="text-3xl font-semibold tabular-nums">{priority.progress} %</strong><p className="mt-1 text-xs text-red-100/60">progression actuelle</p></div></div><Progress value={priority.progress} className="mt-4 bg-white/10 [&>div]:bg-brand-orange" />{currentAdvisor?<div className="mt-5 flex items-center gap-3"><span className="grid size-9 place-items-center rounded-full bg-white/10 text-xs font-bold">{currentAdvisor.initials}</span><div><strong className="block text-xs">Suivi par {currentAdvisor.name}</strong><span className="text-[11px] text-red-100/60">Responsable du dossier</span></div></div>:<div className="mt-5 flex items-center gap-3"><span className="grid size-9 place-items-center rounded-full bg-white/10"><Clock3 size={16}/></span><div><strong className="block text-xs">Suivi de votre dossier</strong><span className="text-[11px] text-red-100/60">Attribution automatique après prise en charge</span></div></div>}</div>
        <span className="pointer-events-none absolute -right-16 -top-24 size-64 rounded-full bg-brand-orange/25 blur-3xl" />
      </section>

      <Card className="overflow-hidden rounded-2xl bg-white shadow-[0_10px_35px_rgba(15,35,65,.05)]" aria-label="Résumé de votre espace">
        <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 px-5 py-4"><div><CardTitle className="text-base">Mon espace</CardTitle><CardDescription className="mt-1">Données enregistrées dans votre compte</CardDescription></div><Badge variant="success">Données réelles</Badge></CardHeader>
        <CardContent className="grid p-0 sm:grid-cols-2 xl:grid-cols-4">
          <InfoCard icon={ClipboardList} label="Demandes" value={`${openRequests.length} dossier${openRequests.length > 1 ? "s" : ""} en cours`} onClick={() => navigate("/espace/demandes")} />
          <InfoCard icon={FolderOpen} label="Documents" value={`${documents.length} fichier${documents.length > 1 ? "s" : ""} transmis`} onClick={() => navigate("/espace/documents")} />
          <InfoCard icon={CircleAlert} label="À corriger" value={`${correctionDocuments.length} document${correctionDocuments.length > 1 ? "s" : ""}`} onClick={() => navigate("/espace/documents")} />
          <InfoCard icon={LifeBuoy} label="Sinistres" value={`${activeClaims.length} dossier${activeClaims.length > 1 ? "s" : ""} en cours`} onClick={() => navigate("/espace/sinistres")} />
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[1.15fr_.85fr]">
        <Card className="rounded-2xl bg-white shadow-[0_10px_35px_rgba(15,35,65,.04)]"><CardHeader><CardTitle className="text-lg">Actions rapides</CardTitle><CardDescription>Les démarches les plus fréquentes</CardDescription></CardHeader><CardContent className="grid gap-1">
          {[
            { label: "Demander une assurance", help: "Ouvrir un nouveau dossier", icon: Plus, route: "/espace/demandes/nouvelle" },
            { label: "Envoyer un document", help: "Compléter une demande en cours", icon: Upload, route: "/espace/documents" },
            { label: "Déclarer un sinistre", help: "Être accompagné rapidement", icon: LifeBuoy, route: "/espace/sinistres/nouveau" },
          ].map(({ label, help, icon: Icon, route }, index) => <div key={label}>{index > 0 && <Separator />}<button type="button" className="group flex w-full items-center gap-4 py-4 text-left" onClick={() => navigate(route)}><Icon size={19} className="text-slate-400 group-hover:text-brand-red" /><div className="min-w-0 flex-1"><strong className="block text-sm text-slate-900">{label}</strong><small className="mt-1 block text-xs text-slate-500">{help}</small></div><ChevronRight size={17} className="text-slate-300 group-hover:text-brand-orange" /></button></div>)}
        </CardContent></Card>
        <Card className="rounded-2xl bg-white shadow-[0_10px_35px_rgba(15,35,65,.04)]"><CardHeader><CardTitle className="text-lg">Activité récente</CardTitle><CardDescription>Les dernières évolutions de vos dossiers</CardDescription></CardHeader><CardContent className="grid gap-0">
          {recentActivities.length ? recentActivities.map((activity, index) => { const Icon = iconForKind[activity.kind] || Bell; return <div className="relative grid grid-cols-[32px_1fr] gap-3 pb-5 last:pb-0" key={activity.id}>{index < recentActivities.length - 1 && <span className="absolute left-[15px] top-8 h-[calc(100%-18px)] w-px bg-slate-200" />}<span className="relative z-10 grid size-8 place-items-center rounded-full border border-slate-200 bg-white text-slate-500"><Icon size={15} /></span><button type="button" className="pt-0.5 text-left" onClick={() => navigate(activity.route)}><strong className="block text-sm leading-5 text-slate-800 hover:text-brand-red">{activity.label}</strong><small className="mt-1 block text-xs text-slate-400">{formatDate(activity.date)}</small></button></div>; }):<div className="py-8 text-center text-sm text-slate-500">Votre activité apparaîtra ici après votre première démarche.</div>}
        </CardContent></Card>
      </div>

    </div>
  );
}

export function RequestsPage() {
  const { store, navigate } = usePortal();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const requests = store.requests.filter((request) => request.scope === "core");
  const visibleRequests = requests.filter((request) => {
    const needle = search.trim().toLocaleLowerCase("fr");
    const matchesSearch = !needle || `${request.reference} ${request.productLabel}`.toLocaleLowerCase("fr").includes(needle);
    return matchesSearch && (statusFilter === "all" || request.status === statusFilter);
  });
  return (
    <div className="page-stack">
      <PageHeader eyebrow="Mes dossiers" title="Mes demandes" description="Suivez l’avancement de chaque demande transmise à votre gestionnaire." action={<LinkButton to="/espace/demandes/nouvelle"><Plus size={18} /> Nouvelle demande</LinkButton>} />
      <div className="list-toolbar"><div className="search-box"><Search size={18} /><input aria-label="Rechercher une demande" placeholder="Rechercher par référence ou produit" value={search} onChange={(event) => setSearch(event.target.value)} /></div><label className="filter-select"><Filter size={17} /><span className="sr-only">Filtrer les demandes par statut</span><select aria-label="Filtrer les demandes par statut" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Tous les statuts</option><option value="proposals_available">Propositions disponibles</option><option value="payment_pending">Échange avec le gestionnaire</option><option value="under_review">En cours d’analyse</option><option value="completed">Terminée</option></select></label></div>
      {visibleRequests.length > 0 ? <div className="request-list">
        {visibleRequests.map((request) => { const ProductIcon = iconForProduct[request.product]; const vehicleKind = getRequestVehicleKind(request); return <button type="button" className="request-card" key={request.id} onClick={() => navigate(`/espace/demandes/${request.reference}`)}><span className="product-icon"><ProductIcon size={22} /></span><div className="request-main"><span className="reference">{request.reference}</span><strong>{request.productLabel}</strong>{vehicleKind && <em className="vehicle-kind-tag">{vehicleKind === "moto" ? "Moto / 2–3 roues" : "Voiture"}</em>}<small>Créée le {formatDate(request.date)}</small><small>{request.advisor?`Gérée par ${request.advisor.name}`:"En attente d’affectation"}</small></div><StatusBadge status={request.status} /><ChevronRight size={19} /></button>; })}
      </div> : <EmptyState title="Aucune demande trouvée" description="Modifiez votre recherche ou choisissez un autre statut." />}
    </div>
  );
}

export function RequestDetailPage({ reference }: { reference: string }) {
  const { store, navigate } = usePortal();
  const request = store.requests.find((item) => item.reference === reference);
  if (!request) return <NotFoundPage />;
  const vehicleKind = getRequestVehicleKind(request);
  const proposal = store.proposals.find((item) => item.id === request.proposalId
    || item.requestId === request.reference);
  const proposalOfferCount = proposal
    ? store.offers.filter((offer) => proposal.offerIds.includes(offer.id)).length
    : 0;
  const proposalAvailable = proposalOfferCount > 0;
  const selectedOffer = store.offers.find((offer) => offer.id === request.selectedOfferId
    || (offer.requestReference === request.reference && offer.selected));
  const confirmedPayment = store.payments.find((payment) => payment.requestId === request.reference && payment.status === "succeeded");
  const paymentSchedule = store.paymentSchedules?.find((schedule) => schedule.requestId === request.reference && schedule.offerId === selectedOffer?.id);
  const selectionLocked = isOfferChoiceLocked(request, store.payments);
  const discussionRequired = (request.status === "offer_selected" || request.status === "payment_pending" || request.status === "policy_issuing")
    && selectedOffer
    && !store.payments.some((payment) => payment.requestId === request.reference && payment.status === "succeeded");
  const automobileRequest = request.automobileRequest;
  const delegatedAutomobileRequest = automobileRequest?.completionMode === "broker_delegation" ? automobileRequest : null;
  const selfServiceAutomobileRequest = automobileRequest && automobileRequest.completionMode !== "broker_delegation"
    ? automobileRequest as SelfServiceAutomobileInsuranceRequestData
    : null;
  const selectedGuarantees: AutoGuarantee[] = selfServiceAutomobileRequest?.coverage.guarantees?.length ? Array.from(new Set(["civil_liability", "defense_and_recours", ...selfServiceAutomobileRequest.coverage.guarantees])) : ["civil_liability", "defense_and_recours"];
  const motoRequest = request.motoRequest;
  const delegatedMotoRequest = motoRequest?.completionMode === "broker_delegation" ? motoRequest : null;
  const selfServiceMotoRequest = motoRequest && motoRequest.completionMode !== "broker_delegation"
    ? motoRequest as SelfServiceMotoInsuranceRequestData
    : null;
  const selectedMotoGuarantees: MotoGuarantee[] = selfServiceMotoRequest?.coverage.guarantees?.length ? Array.from(new Set(["civil_liability", "defense_and_recours", ...selfServiceMotoRequest.coverage.guarantees])) : ["civil_liability", "defense_and_recours"];
  const healthRequest = request.healthRequest;
  const requestAdvisor = request.advisor;
  const advisorRole = requestAdvisor ? "Gestionnaire responsable" : "En attente d’affectation";
  const whatsappHref = requestAdvisor?.phone
    ? construireLienWhatsApp(
        requestAdvisor.phone,
        `Bonjour ${requestAdvisor.name}, je vous contacte au sujet de ma demande ${request.reference} – ${request.productLabel}.`,
      )
    : null;
  return (
    <div className="page-stack">
      <button className="back-link" type="button" onClick={() => navigate("/espace/demandes")}><ArrowLeft size={17} /> Retour aux demandes</button>
      <PageHeader eyebrow={request.reference} title={request.productLabel} description={`Demande transmise le ${formatDate(request.date)}`} action={<div className="request-header-tags">{vehicleKind && <em className="vehicle-kind-tag">{vehicleKind === "moto" ? "Moto / 2–3 roues" : "Voiture"}</em>}<StatusBadge status={request.status} /></div>} />
      {proposalAvailable && <section className="attention-card blue"><span><ClipboardList size={23} /></span><div><strong>{selectedOffer ? `Offre choisie : ${selectedOffer.reference}` : `${proposalOfferCount} offre${proposalOfferCount > 1 ? "s d’assurance sont disponibles" : " d’assurance est disponible"}`}</strong><p>{selectionLocked ? "Votre choix est confirmé. Les autres offres restent consultables dans votre historique." : selectedOffer ? "Vous pouvez consulter les autres offres et modifier votre choix avant confirmation du paiement." : `Votre gestionnaire a préparé ${proposalOfferCount > 1 ? "plusieurs solutions" : "une solution"} pour votre demande d’assurance.`}</p></div><LinkButton to={`/espace/demandes/${reference}/propositions`}>{selectionLocked ? "Consulter les offres" : selectedOffer ? "Voir ou modifier mon choix" : `Comparer ${proposalOfferCount > 1 ? "les offres" : "l’offre"}`}</LinkButton></section>}
      {paymentSchedule ? <AnnualPaymentSummary schedule={paymentSchedule} /> : confirmedPayment && <section className="attention-card success"><span><CheckCircle2 size={23} /></span><div><strong>Paiement confirmé : {formatFcfa(confirmedPayment.amount)}</strong><p>{paymentLabels[confirmedPayment.method]} · {formatDate(confirmedPayment.date)}{confirmedPayment.transactionReference ? ` · Référence : ${confirmedPayment.transactionReference}` : ""}</p></div><LinkButton to="/espace/paiements">Voir le paiement</LinkButton></section>}
      {discussionRequired && <section className="attention-card blue"><span><MessageCircle size={23} /></span><div><strong>{request.status !== "offer_selected" ? "Discussion en cours avec votre gestionnaire" : "Votre offre est sélectionnée"}</strong><p>{request.status !== "offer_selected" ? "Poursuivez vos échanges pour convenir des prochaines étapes." : "Échangez maintenant avec votre gestionnaire pour convenir des prochaines étapes."}</p></div><LinkButton to={`/espace/demandes/${reference}/discussion`}><MessageCircle size={17} /> {request.status !== "offer_selected" ? "Continuer la discussion" : "Discuter avec mon gestionnaire"}</LinkButton></section>}
      {request.status === "policy_issuing" && <section className="attention-card success"><span><CheckCircle2 size={23} /></span><div><strong>Votre contrat est en cours de préparation.</strong><p>Votre gestionnaire travaille à partir de l’offre actuellement choisie. Vous serez informé dès que la police sera disponible.</p></div></section>}
      <div className="detail-grid">
        <section className="panel"><div className="panel-heading"><div><span className="page-eyebrow">Progression</span><h2>Suivi du dossier</h2></div></div><Timeline items={request.timeline} /></section>
        <aside className="panel advisor-card"><span className="page-eyebrow">Gestionnaire du dossier</span>{requestAdvisor?<><span className="large-avatar">{requestAdvisor.initials}</span><h2>{requestAdvisor.name}</h2><p>{advisorRole}. Cette personne suit personnellement l’avancement de cette demande.</p>{requestAdvisor.phone&&<a href={`tel:${requestAdvisor.phone}`}><Phone size={17} /> {requestAdvisor.phone}</a>}{requestAdvisor.email&&<a href={`mailto:${requestAdvisor.email}`}><Mail size={17} /> {requestAdvisor.email}</a>}{whatsappHref&&<a className="button advisor-whatsapp-button" href={whatsappHref} target="_blank" rel="noopener noreferrer" aria-label={`Écrire à ${requestAdvisor.name} sur WhatsApp`}><WhatsAppIcon /> Envoyer un message WhatsApp</a>}</>:<><span className="large-avatar"><Clock3 size={20}/></span><h2>Aucun gestionnaire affecté</h2><p>Votre demande est encore dans la file commune. Les coordonnées du responsable apparaîtront ici dès sa prise en charge.</p></>}</aside>
      </div>
      {request.beneficiary && <section className="panel"><h2>Personnes concernées</h2><p>Assuré : <strong>{request.beneficiary.insured.lastName} {request.beneficiary.insured.firstName}</strong></p><p>{request.beneficiary.kind === "other" ? "Vous avez souscrit pour une autre personne." : "Vous êtes la personne assurée."}</p><button className="button button-secondary mt-3" type="button" onClick={() => navigate(`/espace/documents?demande=${encodeURIComponent(request.reference)}`)}>Documents de cette demande</button></section>}
      {delegatedAutomobileRequest && <section className="panel auto-request-delegated-detail"><div className="panel-heading"><div><span className="page-eyebrow">Demande déléguée</span><h2>Votre message au gestionnaire</h2></div></div><div className="request-comments"><span>Besoin exprimé librement</span><p>{delegatedAutomobileRequest.delegatedMessage}</p></div><p className="auto-request-detail-note"><CircleHelp size={17} /> Votre gestionnaire vous recontactera pour compléter les informations nécessaires et préparer votre dossier.</p></section>}
      {selfServiceAutomobileRequest && <section className="panel"><div className="panel-heading"><div><span className="page-eyebrow">Informations fournies</span><h2>Détails de votre demande automobile</h2></div></div><div className="auto-request-detail-groups">
        <section><h3>Votre besoin</h3><div className="details-grid"><Detail label="Demande" value={autoRequestTypeLabels[selfServiceAutomobileRequest.requestType]} />{selfServiceAutomobileRequest.otherNeed && <Detail label="Précision" value={selfServiceAutomobileRequest.otherNeed} />}</div></section>
        <section><h3>Personnes liées au contrat</h3><div className="details-grid"><Detail label="Souscripteur" value={selfServiceAutomobileRequest.subscriber ? `${selfServiceAutomobileRequest.subscriber.lastName} ${selfServiceAutomobileRequest.subscriber.firstName}` : `${store.client.lastName} ${store.client.firstName}`} /><Detail label="Assuré" value={selfServiceAutomobileRequest.insured ? `${selfServiceAutomobileRequest.insured.lastName} ${selfServiceAutomobileRequest.insured.firstName}` : `${store.client.lastName} ${store.client.firstName}`} /><Detail label="Conducteur habituel" value={!selfServiceAutomobileRequest.driver || selfServiceAutomobileRequest.driver.isSubscriber ? "Le souscripteur" : `${selfServiceAutomobileRequest.driver.lastName} ${selfServiceAutomobileRequest.driver.firstNames}`} />{selfServiceAutomobileRequest.driver && <>{!selfServiceAutomobileRequest.driver.isSubscriber && <Detail label="Téléphone du conducteur" value={selfServiceAutomobileRequest.driver.phone || "Non renseigné"} />}<Detail label="Date de naissance du conducteur" value={selfServiceAutomobileRequest.driver.birthDate ? formatDate(selfServiceAutomobileRequest.driver.birthDate) : "Non renseignée"} /><Detail label="Profession du conducteur" value={selfServiceAutomobileRequest.driver.occupation || "Non renseignée"} /><Detail label="Permis" value={`${selfServiceAutomobileRequest.driver.licenceNumber || "Non renseigné"} · catégorie ${selfServiceAutomobileRequest.driver.licenceCategory || "non renseignée"}`} /><Detail label="Permis obtenu le" value={selfServiceAutomobileRequest.driver.licenceIssuedOn ? formatDate(selfServiceAutomobileRequest.driver.licenceIssuedOn) : "Non renseigné"} /><Detail label="Permis valable jusqu’au" value={selfServiceAutomobileRequest.driver.licenceValidUntil ? formatDate(selfServiceAutomobileRequest.driver.licenceValidUntil) : "Non renseigné"} /></>}</div></section>
        <section><h3>Votre véhicule</h3><div className="details-grid"><Detail label="Véhicule" value={`${selfServiceAutomobileRequest.vehicle.brand} ${selfServiceAutomobileRequest.vehicle.model}`} /><Detail label={selfServiceAutomobileRequest.vehicle.firstRegistrationDate ? "Date de première mise en circulation" : "Année de mise en circulation"} value={selfServiceAutomobileRequest.vehicle.firstRegistrationDate ? formatDate(selfServiceAutomobileRequest.vehicle.firstRegistrationDate) : String(selfServiceAutomobileRequest.vehicle.year)} /><Detail label="Immatriculation" value={selfServiceAutomobileRequest.vehicle.registration} /><Detail label="Numéro de châssis" value={selfServiceAutomobileRequest.vehicle.chassisNumber || "Non renseigné"} /><Detail label="Nombre de places" value={selfServiceAutomobileRequest.vehicle.seatCount ? String(selfServiceAutomobileRequest.vehicle.seatCount) : "Non renseigné"} /><Detail label="Énergie" value={autoEnergyLabels[selfServiceAutomobileRequest.vehicle.energy]} /><Detail label="Puissance fiscale" value={`${selfServiceAutomobileRequest.vehicle.fiscalPower} CV`} /><Detail label="Usage" value={autoUsageLabels[selfServiceAutomobileRequest.vehicle.usage]} /><Detail label="Transport de matières inflammables" value={typeof selfServiceAutomobileRequest.vehicle.carriesFlammableMaterials === "boolean" ? (selfServiceAutomobileRequest.vehicle.carriesFlammableMaterials ? "Oui" : "Non") : "Non renseigné"} /><Detail label="Remorque" value={typeof selfServiceAutomobileRequest.vehicle.hasTrailer === "boolean" ? (selfServiceAutomobileRequest.vehicle.hasTrailer ? "Oui" : "Non") : "Non renseigné"} />{selfServiceAutomobileRequest.vehicle.estimatedValue !== null && <Detail label="Valeur estimée du véhicule" value={formatFcfa(selfServiceAutomobileRequest.vehicle.estimatedValue)} />}</div></section>
        <section><h3>Durée et prise d’effet</h3><div className="details-grid"><Detail label="Durée" value={`${selfServiceAutomobileRequest.coverage.durationMonths} mois`} /><Detail label="Prise d’effet" value={selfServiceAutomobileRequest.coverage.desiredStartDate ? formatDate(selfServiceAutomobileRequest.coverage.desiredStartDate) : "Date à confirmer"} /></div></section>
        <section><h3>Garanties choisies</h3><div className="details-grid"><Detail label="Garanties obligatoires" value={`${autoGuaranteeLabels.civil_liability} · ${autoGuaranteeLabels.defense_and_recours}`} /><Detail label="Garanties complémentaires" value={selectedGuarantees.filter((item) => item !== "civil_liability" && item !== "defense_and_recours").map((item) => autoGuaranteeLabels[item]).join(" · ") || "Aucune garantie complémentaire"} /></div></section>
        <section><h3>DTA</h3><div className="details-grid"><Detail label="DTA déjà acquittée" value={typeof selfServiceAutomobileRequest.hasVignette === "boolean" ? (selfServiceAutomobileRequest.hasVignette ? "Oui" : "Non") : "Non renseignée"} /></div></section>
      </div></section>}
      {delegatedMotoRequest && <section className="panel auto-request-delegated-detail"><div className="panel-heading"><div><span className="page-eyebrow">Demande déléguée</span><h2>Votre message au gestionnaire</h2></div></div><div className="request-comments"><span>Besoin moto exprimé librement</span><p>{delegatedMotoRequest.delegatedMessage}</p></div><p className="auto-request-detail-note"><CircleHelp size={17} /> Votre gestionnaire vous recontactera pour compléter les informations nécessaires et préparer votre dossier.</p></section>}
      {selfServiceMotoRequest && <section className="panel"><div className="panel-heading"><div><span className="page-eyebrow">Informations fournies</span><h2>Détails de votre demande moto</h2></div></div><div className="auto-request-detail-groups">
        <section><h3>Votre besoin</h3><div className="details-grid"><Detail label="Demande" value={autoRequestTypeLabels[selfServiceMotoRequest.requestType]} />{selfServiceMotoRequest.otherNeed && <Detail label="Précision" value={selfServiceMotoRequest.otherNeed} />}</div></section>
        <section><h3>Personnes liées au contrat</h3><div className="details-grid"><Detail label="Souscripteur" value={selfServiceMotoRequest.subscriber ? `${selfServiceMotoRequest.subscriber.lastName} ${selfServiceMotoRequest.subscriber.firstName}` : `${store.client.lastName} ${store.client.firstName}`} /><Detail label="Assuré" value={selfServiceMotoRequest.insured ? `${selfServiceMotoRequest.insured.lastName} ${selfServiceMotoRequest.insured.firstName}` : `${store.client.lastName} ${store.client.firstName}`} /><Detail label="Conducteur" value={!selfServiceMotoRequest.driver || selfServiceMotoRequest.driver.isSubscriber ? "Le souscripteur" : `${selfServiceMotoRequest.driver.lastName} ${selfServiceMotoRequest.driver.firstNames}`} />{selfServiceMotoRequest.driver && !selfServiceMotoRequest.driver.isSubscriber && <><Detail label="Téléphone du conducteur" value={selfServiceMotoRequest.driver.phone || "Non renseigné"} /><Detail label="Profession du conducteur" value={selfServiceMotoRequest.driver.occupation || "Non renseignée"} /><Detail label="Permis" value={`${selfServiceMotoRequest.driver.licenceNumber || "Non renseigné"} · catégorie ${selfServiceMotoRequest.driver.licenceCategory || "non renseignée"}`} /></>}</div></section>
        <section><h3>Votre moto</h3><div className="details-grid"><Detail label="Moto" value={`${selfServiceMotoRequest.vehicle.brand} ${selfServiceMotoRequest.vehicle.model}`} /><Detail label={selfServiceMotoRequest.vehicle.firstRegistrationDate ? "Date de première mise en circulation" : "Année de mise en circulation"} value={selfServiceMotoRequest.vehicle.firstRegistrationDate ? formatDate(selfServiceMotoRequest.vehicle.firstRegistrationDate) : String(selfServiceMotoRequest.vehicle.year)} /><Detail label="Immatriculation" value={selfServiceMotoRequest.vehicle.registration} /><Detail label="Numéro de châssis" value={selfServiceMotoRequest.vehicle.chassisNumber || "Non renseigné"} /><Detail label="Nombre de places" value={selfServiceMotoRequest.vehicle.seatCount ? String(selfServiceMotoRequest.vehicle.seatCount) : "Non renseigné"} /><Detail label="Énergie" value={motoEnergyLabels[selfServiceMotoRequest.vehicle.energy]} /><Detail label="Cylindrée" value={`${selfServiceMotoRequest.vehicle.cylinderCapacity} cm³`} /><Detail label="Usage" value={motoUsageLabels[selfServiceMotoRequest.vehicle.usage]} /><Detail label="Transport de matières inflammables" value={typeof selfServiceMotoRequest.vehicle.carriesFlammableMaterials === "boolean" ? (selfServiceMotoRequest.vehicle.carriesFlammableMaterials ? "Oui" : "Non") : "Non renseigné"} /><Detail label="Remorque" value={typeof selfServiceMotoRequest.vehicle.hasTrailer === "boolean" ? (selfServiceMotoRequest.vehicle.hasTrailer ? "Oui" : "Non") : "Non renseigné"} />{selfServiceMotoRequest.vehicle.estimatedValue !== null && <Detail label="Valeur estimée de la moto" value={formatFcfa(selfServiceMotoRequest.vehicle.estimatedValue)} />}</div></section>
        <section><h3>Durée et prise d’effet</h3><div className="details-grid"><Detail label="Durée" value={`${selfServiceMotoRequest.coverage.durationMonths} mois`} /><Detail label="Prise d’effet" value={selfServiceMotoRequest.coverage.desiredStartDate ? formatDate(selfServiceMotoRequest.coverage.desiredStartDate) : "Date à confirmer"} /></div></section>
        <section><h3>Garanties choisies</h3><div className="details-grid"><Detail label="Garanties obligatoires" value={`${motoGuaranteeLabels.civil_liability} · ${motoGuaranteeLabels.defense_and_recours}`} /><Detail label="Garanties complémentaires" value={selectedMotoGuarantees.filter((item) => item !== "civil_liability" && item !== "defense_and_recours").map((item) => motoGuaranteeLabels[item]).join(" · ") || "Aucune garantie complémentaire"} /></div></section>
        <section><h3>Vignette</h3><div className="details-grid"><Detail label="Le client possède une vignette" value={typeof selfServiceMotoRequest.hasVignette === "boolean" ? (selfServiceMotoRequest.hasVignette ? "Oui" : "Non") : "Non renseignée"} /></div></section>
      </div></section>}
      {!automobileRequest && !motoRequest && request.vehicle && <section className="panel"><div className="panel-heading"><div><span className="page-eyebrow">Informations fournies</span><h2>Véhicule et couverture</h2></div></div><div className="details-grid"><Detail label="Véhicule" value={`${request.vehicle.brand} ${request.vehicle.model}`} /><Detail label="Année" value={request.vehicle.year} /><Detail label="Immatriculation" value={request.vehicle.registration} /><Detail label="Usage" value={request.vehicle.usage} />{request.vehicle.value !== null && <Detail label="Valeur estimée" value={formatFcfa(request.vehicle.value)} />}<Detail label="Couverture" value={request.coverage || "Conseil demandé"} /></div></section>}
      {healthRequest && <section className="panel health-request-detail"><div className="panel-heading"><div><span className="page-eyebrow">Questionnaire Santé</span><h2>Résumé de la demande d’adhésion</h2></div><span className="health-confidential-tag"><ShieldCheck size={14} /> Confidentiel</span></div><div className="details-grid"><Detail label="Souscripteur" value={healthRequest.subscriberName} /><Detail label="Assuré principal" value={healthRequest.insuredName || healthRequest.subscriberName} /><Detail label="Bénéficiaires" value={`${healthRequest.insuredPeople.length} personne${healthRequest.insuredPeople.length > 1 ? "s" : ""}`} /><Detail label="Déclaration signée par" value={healthRequest.signedBy} /><Detail label="Lieu et date" value={`${healthRequest.signedIn}, le ${formatDate(healthRequest.signedAt)}`} /><Detail label="Date d’effet souhaitée" value={healthRequest.insuredPeople[0]?.desiredStartDate ? formatDate(healthRequest.insuredPeople[0].desiredStartDate) : "À confirmer"} /></div><p className="auto-request-detail-note"><ShieldCheck size={17} /> Les réponses médicales détaillées ne sont pas affichées dans ce résumé. Elles doivent rester accessibles uniquement aux personnes habilitées.</p></section>}
      {request.details && !healthRequest && <section className="panel"><div className="panel-heading"><div><span className="page-eyebrow">Informations fournies</span><h2>Détails de votre besoin</h2></div></div><div className="details-grid">{Object.entries(request.details).map(([label, value]) => <Detail key={label} label={label} value={value} />)}</div>{request.comments && <div className="request-comments"><span>Précisions complémentaires</span><p>{request.comments}</p></div>}</section>}
      {request.documents && request.documents.length > 0 && <section className="panel"><div className="panel-heading"><div><span className="page-eyebrow">Pièces transmises</span><h2>Documents rattachés à cette demande</h2><p>Seules les pièces personnelles et celles du produit concerné ont été ajoutées.</p></div><Badge variant="outline">{request.documents.length} document{request.documents.length > 1 ? "s" : ""}</Badge></div><div className="grid gap-2 sm:grid-cols-2">{request.documents.map((document) => <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3" key={document.id}><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white text-brand-red"><FileText size={17} /></span><div className="min-w-0 flex-1"><strong className="block truncate text-sm text-slate-900">{document.title}</strong><small className="mt-0.5 block truncate text-xs text-slate-500">{document.fileName ?? document.type}</small></div><StatusBadge status={document.status}>{documentLabels[document.status]}</StatusBadge></div>)}</div></section>}
    </div>
  );
}

export function ProposalsPage({ requestReference }: { requestReference: string }) {
  const { store, navigate } = usePortal();
  const request = store.requests.find((item) => item.reference === requestReference);
  const proposal = store.proposals.find((item) => item.id === request?.proposalId);
  if (!request || !proposal) return <NotFoundPage />;
  const offers = store.offers.filter((offer) => proposal.offerIds.includes(offer.id));
  const recommendedOffer = offers.find((offer) => offer.id === proposal.recommendedOfferId);
  const primaryOffer = recommendedOffer ?? offers[0];
  if (!primaryOffer) return <NotFoundPage />;
  const alternatives = offers.filter((offer) => offer.id !== primaryOffer.id);
  const selectionLocked = isOfferChoiceLocked(request, store.payments);
  return (
    <div className="grid gap-6 lg:gap-8">
      <Button variant="ghost" className="h-9 w-fit rounded-lg px-2 text-slate-600" type="button" onClick={() => navigate(`/espace/demandes/${requestReference}`)}><ArrowLeft size={17} /> Retour au dossier</Button>
      <PageHeader eyebrow={proposal.reference} title="Comparez vos offres" description={`${offers.length} offre${offers.length > 1 ? "s" : ""} préparée${offers.length > 1 ? "s" : ""} pour votre demande. Chaque offre possède sa propre référence.`} action={<Button type="button" className="rounded-xl" onClick={() => navigate(`/espace/demandes/${requestReference}/discussion`)}><MessageCircle size={17} /> Discuter avec mon gestionnaire</Button>} />
      <section className="flex items-start gap-3 rounded-2xl border border-orange-200 bg-brand-soft/80 p-4 sm:items-center sm:p-5"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-red text-xs font-bold text-white">{store.advisor.initials}</span><div className="min-w-0 flex-1"><span className="text-[10px] font-bold uppercase tracking-[.16em] text-brand-red-dark">L’avis de votre gestionnaire</span><p className="mt-1 text-sm leading-6 text-brand-ink">{proposal.advice}</p></div></section>

      <div className="grid gap-5 xl:grid-cols-[1.15fr_.85fr]">
        <Card className="relative overflow-hidden rounded-2xl border-brand-red bg-white shadow-[0_20px_55px_rgba(154,19,28,.13)]">
          <div className="h-1.5 bg-[linear-gradient(90deg,#cd131d,#e5691c)]" />
          <CardHeader className="gap-5 p-5 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-xl bg-brand-red font-bold text-white"><ShieldCheck size={22} /></span><div><div className="flex flex-wrap gap-2">{primaryOffer.selected&&<Badge variant="success"><CheckCircle2 size={13}/> Choix actuel</Badge>}<Badge variant="info">{recommendedOffer ? <><CheckCircle2 size={13} /> Recommandée</> : "Offre"}</Badge></div><CardTitle className="mt-2 text-xl">Offre {primaryOffer.reference}</CardTitle><CardDescription>{primaryOffer.product}</CardDescription></div></div><div className="text-left sm:text-right"><strong className="block whitespace-nowrap text-[clamp(1.8rem,4vw,2.55rem)] font-semibold tracking-[-.04em] tabular-nums text-slate-950">{formatFcfa(primaryOffer.premium)}</strong><span className="text-xs text-slate-500">par an</span></div></div></CardHeader>
          <CardContent className="grid gap-6 p-5 pt-0 sm:p-6 sm:pt-0"><div className="grid grid-cols-2 divide-x divide-slate-200 rounded-xl bg-slate-50 py-4"><div className="px-4"><span className="block text-[11px] text-slate-500">Franchise</span><strong className="mt-1 block text-sm tabular-nums text-slate-900">{formatFcfa(primaryOffer.deductible)}</strong></div><div className="px-4"><span className="block text-[11px] text-slate-500">Durée</span><strong className="mt-1 block text-sm text-slate-900">{primaryOffer.duration}</strong></div></div><div><span className="text-[11px] font-bold uppercase tracking-[.14em] text-slate-400">Garanties principales</span><ul className="mt-3 grid gap-2 sm:grid-cols-2">{primaryOffer.guarantees.map((guarantee) => <li className="flex items-center gap-2 text-sm text-slate-700" key={guarantee}><span className="grid size-5 place-items-center rounded-full bg-emerald-50 text-emerald-700"><Check size={12} strokeWidth={3} /></span>{guarantee}</li>)}</ul></div><div className="grid gap-2 sm:grid-cols-2"><Button variant="outline" size="lg" className="h-11 rounded-xl" type="button" onClick={() => navigate(`/espace/offres/${primaryOffer.id}`)}>Voir les détails</Button><Button size="lg" className="h-11 rounded-xl" type="button" disabled={primaryOffer.selected||selectionLocked} onClick={() => navigate(`/espace/offres/${primaryOffer.id}?choisir=1`)}>{primaryOffer.selected?"Offre sélectionnée":selectionLocked?"Choix finalisé":"Choisir cette offre"}</Button></div></CardContent>
        </Card>

        <div className="grid gap-4">{alternatives.map((offer) => <Card className={`rounded-2xl bg-white shadow-[0_8px_30px_rgba(15,35,65,.04)] ${offer.selected?"border-emerald-400":""}`} key={offer.id}><CardContent className="grid gap-5 p-5"><div className="flex items-start justify-between gap-4"><div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-xl bg-slate-100 text-sm font-bold text-slate-600"><ShieldCheck size={18} /></span><div>{offer.selected&&<Badge variant="success" className="mb-2"><CheckCircle2 size={13}/> Choix actuel</Badge>}<strong className="block text-sm text-slate-900">Offre {offer.reference}</strong><span className="text-xs text-slate-500">{offer.product}</span></div></div><div className="text-right"><strong className="block whitespace-nowrap text-xl font-semibold tracking-[-.03em] tabular-nums text-slate-950">{formatFcfa(offer.premium)}</strong><span className="text-[11px] text-slate-500">par an</span></div></div><Separator /><div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600"><span>Franchise <strong className="ml-1 text-slate-900">{formatFcfa(offer.deductible)}</strong></span><span>{offer.guarantees.length} garanties incluses</span></div><ul className="grid gap-1.5">{offer.guarantees.slice(0, 3).map((guarantee) => <li className="flex items-center gap-2 text-xs text-slate-600" key={guarantee}><Check size={13} className="text-emerald-600" />{guarantee}</li>)}</ul><div className="grid grid-cols-2 gap-2"><Button variant="outline" className="rounded-xl" type="button" onClick={() => navigate(`/espace/offres/${offer.id}`)}>Détails</Button><Button variant="secondary" className="rounded-xl" type="button" disabled={offer.selected||selectionLocked} onClick={() => navigate(`/espace/offres/${offer.id}?choisir=1`)}>{offer.selected?"Sélectionnée":selectionLocked?"Choix finalisé":"Choisir"}</Button></div></CardContent></Card>)}</div>
      </div>
      <p className="flex items-center gap-2 text-xs text-slate-500"><ShieldCheck size={15} /> Les montants et garanties affichés proviennent des barèmes et offres enregistrés pour votre dossier.</p>
    </div>
  );
}

export function DocumentsPage() {
  const { store, updateStore, query, navigate } = usePortal();
  const dossierDemande = query.get("dossier") as DocumentFolderId | null;
  const dossierInitial = documentFolders.some((item) => item.id === dossierDemande) ? dossierDemande : null;
  const [folderId, setFolderId] = useState<DocumentFolderId | null>(dossierInitial);
  const [previewDocument, setPreviewDocument] = useState<ClientDocument | null>(null);
  const [operationEnCours, setOperationEnCours] = useState<string | null>(null);
  const [documentError, setDocumentError] = useState("");
  const folder = documentFolders.find((item) => item.id === folderId);
  const requestReference = query.get("demande") ?? "";
  const selectedRequest = store.requests.find(request => request.reference === requestReference);
  const invalidScope = Boolean(requestReference && !selectedRequest);
  const scopeControl = <section className="panel form-stack"><label>Documents pour<select value={requestReference} onChange={event => { setFolderId(null); setPreviewDocument(null); navigate(event.target.value ? `/espace/documents?demande=${encodeURIComponent(event.target.value)}` : "/espace/documents"); }}><option value="">Mon profil personnel</option>{store.requests.filter(request => request.beneficiary).map(request => <option value={request.reference} key={request.id}>{request.reference} · {request.beneficiary!.insured.lastName} {request.beneficiary!.insured.firstName}</option>)}{invalidScope && <option value={requestReference}>Dossier indisponible</option>}</select></label>{selectedRequest?.beneficiary && <p>Personne assurée : <strong>{selectedRequest.beneficiary.insured.lastName} {selectedRequest.beneficiary.insured.firstName}</strong>. Ces pièces seront rattachées uniquement au dossier {selectedRequest.reference}.</p>}{invalidScope && <div role="alert" className="form-alert error">Ce dossier n’est pas disponible dans votre espace. Sélectionnez votre profil ou une de vos demandes.</div>}</section>;
  const libraryDocuments = store.documents.filter((document) => !document.downloadUrl && (document.requestReference ?? "") === requestReference);
  const availableFolders = documentFolders.filter(item => !selectedRequest || item.id === "informations_personnelles" || item.id === (selectedRequest.product === "moto" ? "automobile" : selectedRequest.product));
  const slots = folderId ? documentSlotsByFolder[folderId] : [];
  const documentForSlot = (slotId: string) => libraryDocuments.find((document) => document.slotId === slotId);
  const handleFile = async (slot: DocumentSlotDefinition, file?: File) => {
    if (!file || !folderId || invalidScope) return;
    setOperationEnCours(slot.id);
    setDocumentError("");
    try {
      const document = await televerserDocument(slot.id, file, store.client.id, requestReference || undefined);
      updateStore((current) => ({
        ...current,
        documents: [document, ...current.documents.filter((item) => item.id !== document.id)],
      }));
    } catch (caught) {
      setDocumentError(caught instanceof Error ? caught.message : "Le document n’a pas pu être envoyé.");
    } finally {
      setOperationEnCours(null);
    }
  };
  const deleteDocument = async (documentId: string) => {
    setOperationEnCours(documentId);
    setDocumentError("");
    try {
      await supprimerDocumentServeur(documentId);
      updateStore((current) => removeDocument(current, documentId));
      if (previewDocument?.id === documentId) setPreviewDocument(null);
    } catch (caught) {
      setDocumentError(caught instanceof Error ? caught.message : "Le document n’a pas pu être supprimé.");
    } finally {
      setOperationEnCours(null);
    }
  };
  const preview = async (document: ClientDocument) => {
    setDocumentError("");
    try {
      const lien = await obtenirLienConsultation(document.id);
      setPreviewDocument({ ...document, contentUrl: lien.url });
    } catch (caught) {
      setDocumentError(caught instanceof Error ? caught.message : "Le document ne peut pas être affiché.");
    }
  };

  if (!folder) return (
    <div className="page-stack">
      <PageHeader eyebrow="Pièces justificatives" title="Mes documents" description="Classez chaque pièce dans la rubrique prévue afin qu’elle soit utilisée dans les bonnes démarches." />
      {scopeControl}
      <div className="document-folders-grid">
        {availableFolders.map((item) => {
          const itemSlots = documentSlotsByFolder[item.id];
          const count = itemSlots.filter((slot) => Boolean(documentForSlot(slot.id)?.fileName)).length;
          return <button className="document-folder-card" type="button" onClick={() => setFolderId(item.id)} key={item.id}><span className="document-folder-icon"><item.icon size={25} /></span><div><h2>{item.label}</h2><p>{item.description}</p><small>{count} sur {itemSlots.length} pièce{itemSlots.length > 1 ? "s" : ""} ajoutée{count > 1 ? "s" : ""}</small></div><ChevronRight size={20} /></button>;
        })}
      </div>
    </div>
  );

  return (
    <div className="page-stack">
      <button className="back-link" type="button" onClick={() => setFolderId(null)}><ArrowLeft size={17} /> Retour aux dossiers</button>
      <PageHeader eyebrow="Dossier documentaire" title={folder.label} description={folder.description} />
      {scopeControl}
      {documentError && <div className="form-alert error" role="alert"><CircleAlert size={17} /> {documentError}</div>}
      <div className="document-guidance"><ShieldCheck size={20} /><div><strong>Ajoutez uniquement les pièces indiquées ci-dessous.</strong><span>Chaque fichier sera automatiquement classé et proposé dans les démarches concernées.</span></div></div>
      <div className="documents-grid">{slots.map((slot) => {
        const document = documentForSlot(slot.id);
        const hasFile = Boolean(document?.fileName);
        const disabled = invalidScope || operationEnCours === slot.id || operationEnCours === document?.id;
        return <article className={`document-card ${document?.status ?? "required"}`} key={slot.id}><div className="document-top"><span className="document-icon"><FileText size={22} /></span><StatusBadge status={document?.status ?? "required"}>{document ? documentLabels[document.status] : "À fournir"}</StatusBadge></div><h3>{slot.title}</h3><p>{document?.fileName || "Aucun fichier transmis"}</p>{document?.correctionMessage && <div className="correction-message"><CircleAlert size={17} /><span>{document.correctionMessage}</span></div>}<div className="document-footer">{hasFile && document ? <button className="button button-secondary" type="button" disabled={disabled} onClick={() => { void preview(document); }}><Eye size={17} /> Voir</button> : null}<label className={`button ${hasFile ? "button-secondary" : "button-primary"} upload-label ${disabled ? "is-disabled" : ""}`}><Upload size={17} /> {disabled ? "Traitement…" : hasFile ? "Remplacer" : "Ajouter le document"}<input type="file" disabled={disabled} accept=".pdf,.jpg,.jpeg,.png" onChange={(event) => { void handleFile(slot, event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>{hasFile && document && <AlertDialog><AlertDialogTrigger asChild><Button type="button" variant="ghost" disabled={disabled} className="document-delete-button"><Trash2 size={16} /> Supprimer</Button></AlertDialogTrigger><AlertDialogContent className="portal-dialog"><AlertDialogHeader><AlertDialogTitle>Supprimer ce fichier ?</AlertDialogTitle><AlertDialogDescription>« {document.fileName} » sera retiré. La rubrique « {slot.title} » restera disponible pour un nouvel envoi.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Annuler</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={() => { void deleteDocument(document.id); }}>Supprimer le fichier</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>}</div></article>;
      })}</div>
      <p className="simulation-note"><CircleAlert size={16} /> Formats acceptés : PDF, JPG et PNG. Les fichiers restent classés dans la rubrique choisie.</p>
      <Dialog open={Boolean(previewDocument)} onOpenChange={(open) => { if (!open) setPreviewDocument(null); }}>
        <DialogContent className="portal-dialog document-preview-dialog">
          <DialogHeader><DialogTitle>{previewDocument?.title}</DialogTitle><DialogDescription>{previewDocument?.fileName}</DialogDescription></DialogHeader>
          <div className="document-preview-frame">{previewDocument?.contentUrl?.startsWith("data:image/") ? <img src={previewDocument.contentUrl} alt={previewDocument.title} /> : previewDocument?.contentUrl ? <iframe src={previewDocument.contentUrl} title={previewDocument.title} /> : null}</div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AnnualPaymentSummary({ schedule }: { schedule: PaymentSchedule }) {
  return <section className="panel" aria-label={`Versements annuels de l’offre ${schedule.offerReference}`}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><span className="page-eyebrow">{schedule.requestId}</span><h2 className="mt-2">Suivi des versements</h2><p className="mt-1 text-sm text-slate-500">Offre {schedule.offerReference} · du {formatDate(schedule.annualStart)} au {formatDate(schedule.annualEnd)}</p></div>
      <StatusBadge status={schedule.completed ? "succeeded" : "pending"}>{schedule.completed ? "Année réglée" : schedule.paidTotal > 0 ? "Règlement partiel" : "Aucun versement"}</StatusBadge>
    </div>
    <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div><dt className="text-sm text-slate-500">Prime annuelle TTC</dt><dd className="mt-1 font-semibold tabular-nums">{formatFcfa(schedule.annualPremium)}</dd></div>
      <div><dt className="text-sm text-slate-500">Versements confirmés</dt><dd className="mt-1 font-semibold tabular-nums">{formatFcfa(schedule.paidTotal)}</dd></div>
      <div><dt className="text-sm text-slate-500">Plafond maximal de 105 %</dt><dd className="mt-1 font-semibold tabular-nums">{formatFcfa(schedule.cap)}</dd></div>
      <div><dt className="text-sm text-slate-500">Marge sous le plafond</dt><dd className="mt-1 font-semibold tabular-nums">{formatFcfa(schedule.capAvailable)}</dd></div>
    </dl>
    {schedule.extraCost > 0 && <p className="mt-4 text-sm text-slate-600">Surcoût du fractionnement déjà perçu : <strong>{formatFcfa(schedule.extraCost)}</strong></p>}
  </section>;
}

function PaymentPeriod({ payment }: { payment: Payment }) {
  if (!payment.fraction) return null;
  return <span>Fraction de {payment.fraction.durationMonths} mois{payment.fraction.periodStart && payment.fraction.periodEnd ? ` · du ${formatDate(payment.fraction.periodStart)} au ${formatDate(payment.fraction.periodEnd)}` : ""}</span>;
}

export function PaymentsPage() {
  const { store, updateStore, navigate } = usePortal();
  const updateStoreRef = useRef(updateStore);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => { updateStoreRef.current = updateStore; }, [updateStore]);
  useEffect(() => {
    if (!store.client.id) return;
    let active = true;
    setLoading(true);
    setError("");
    obtenirPaiements().then(payments => {
      if (active) updateStoreRef.current(current => ({ ...current, payments }));
    }).catch(cause => {
      if (active) setError(cause instanceof Error ? cause.message : "Vos paiements n’ont pas pu être chargés.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt, store.client.id]);

  const payments = [...store.payments].filter(payment => payment.status === "succeeded")
    .sort((a, b) => b.date.localeCompare(a.date) || (b.confirmedAt ?? "").localeCompare(a.confirmedAt ?? ""));
  const total = payments.reduce((sum, payment) => sum + payment.amount, 0);
  const openRequest = (reference: string) => navigate(`/espace/demandes/${encodeURIComponent(reference)}`);
  return (
    <div className="page-stack payments-page">
      <PageHeader eyebrow="Vos règlements" title="Mes paiements" description="Consultez les paiements confirmés et enregistrés pour vos dossiers par votre gestionnaire." action={<Button variant="outline" disabled={loading} onClick={() => setAttempt(value => value + 1)}><RefreshCcw size={16} className={loading ? "animate-spin" : undefined} aria-hidden="true" />Actualiser</Button>} />
      {error && <div className="payments-error" role="alert"><CircleAlert size={19} aria-hidden="true" /><div><strong>Impossible d’actualiser vos paiements</strong><p>{error}</p></div><button type="button" className="link-inline" disabled={loading} onClick={() => setAttempt(value => value + 1)}>Réessayer</button></div>}
      {loading && !payments.length ? <div className="payments-loading" role="status"><RefreshCcw className="animate-spin" size={20} aria-hidden="true" />Chargement de vos paiements…</div>
        : payments.length ? <>
          <section className="payments-summary" aria-label="Résumé de vos paiements">
            <span className="payments-summary-icon"><WalletCards size={27} strokeWidth={1.7} aria-hidden="true" /></span>
            <div><span>Total réglé</span><strong>{formatFcfa(total)}</strong></div>
            <div className="payments-summary-count"><strong>{payments.length}</strong><span>paiement{payments.length > 1 ? "s" : ""} confirmé{payments.length > 1 ? "s" : ""}</span></div>
          </section>
          <section className="payments-history" aria-labelledby="payments-history-title">
            <div className="payments-history-heading"><div><h2 id="payments-history-title">Historique des paiements</h2><p>Les règlements les plus récents apparaissent en premier.</p></div><span><CheckCircle2 size={15} aria-hidden="true" />Confirmés</span></div>
            <div className="payments-table-scroll"><table><thead><tr><th>Date du règlement</th><th>Référence</th><th>Dossier concerné</th><th>Moyen de paiement</th><th className="payments-amount">Montant</th></tr></thead>
              <tbody>{payments.map(payment => <tr key={payment.id}>
                <td>{formatDate(payment.date)}</td>
                <td><strong>{payment.reference}</strong><small>{payment.transactionReference ? `Transaction / reçu : ${payment.transactionReference}` : "Référence de transaction non renseignée"}</small></td>
                <td>{payment.requestId ? <button type="button" className="payments-request-link" onClick={() => openRequest(payment.requestId!)}>{payment.requestId}<ChevronRight size={14} aria-hidden="true" /></button> : <span>—</span>}{payment.contractId && <small>Contrat {payment.contractId}</small>}{payment.fraction && <small><PaymentPeriod payment={payment} /></small>}</td>
                <td><span className="payments-method">{paymentLabels[payment.method]}</span></td>
                <td className="payments-amount"><strong>{formatFcfa(payment.amount)}</strong></td>
              </tr>)}</tbody></table></div>
            <div className="payments-mobile-list">{payments.map(payment => <PaymentHistoryCard key={payment.id} payment={payment} />)}</div>
          </section>
          {store.paymentSchedulesError && <p className="form-alert error" role="status"><CircleAlert size={17} />{store.paymentSchedulesError} Vos règlements restent consultables ci-dessus.</p>}
          {store.paymentSchedules?.filter(schedule => schedule.paidTotal > 0).map(schedule => <AnnualPaymentSummary key={schedule.offerId} schedule={schedule} />)}
        </> : !error && <section className="payments-empty"><span><WalletCards size={30} strokeWidth={1.5} aria-hidden="true" /></span><h2>Aucun paiement enregistré</h2><p>Dès que votre gestionnaire confirme un règlement, vous le retrouvez ici avec sa date, son montant et sa référence.</p><button className="button button-outline" type="button" onClick={() => navigate("/espace/demandes")}>Voir mes demandes <ChevronRight size={16} aria-hidden="true" /></button></section>}
    </div>
  );
}

function PaymentHistoryCard({ payment }: { payment: Payment }) {
  const { navigate } = usePortal();
  return <article className="payments-mobile-card">
    <div className="payments-mobile-header"><div><small>{formatDate(payment.date)}</small><strong>{payment.reference}</strong></div><span><CheckCircle2 size={14} aria-hidden="true" />Confirmé</span></div>
    <strong className="payments-mobile-amount">{formatFcfa(payment.amount)}</strong>
    <dl><div><dt>Moyen de paiement</dt><dd>{paymentLabels[payment.method]}</dd></div>
      {payment.transactionReference && <div><dt>Référence de transaction ou du reçu</dt><dd>{payment.transactionReference}</dd></div>}
      {payment.contractId && <div><dt>Contrat</dt><dd>{payment.contractId}</dd></div>}
      {payment.fraction && <div><dt>Période réglée</dt><dd><PaymentPeriod payment={payment} /></dd></div>}
    </dl>
    {payment.requestId && <button className="payments-mobile-dossier" type="button" onClick={() => navigate(`/espace/demandes/${encodeURIComponent(payment.requestId!)}`)}><span><small>Dossier concerné</small><strong>{payment.requestId}</strong></span><ChevronRight size={18} aria-hidden="true" /></button>}
  </article>;
}

export function ContractsPage() {
  const { store, navigate } = usePortal();
  return <div className="page-stack contracts-page">
    <PageHeader eyebrow="Vos protections" title="Mes assurances" description="Retrouvez vos contrats et suivez leur préparation." />
    {store.contracts.length ? <section className="insurance-contracts" aria-label="Vos contrats d’assurance">
      {store.contracts.map((contract) => { const insured = store.requests.find(request => request.reference === contract.requestId || request.id === contract.requestId)?.beneficiary?.insured; return <article className="insurance-contract" key={contract.id}>
        <header className="insurance-contract-heading">
          <span className="insurance-contract-icon" aria-hidden="true">{contract.product === "automobile" ? <Car size={23} /> : <ShieldCheck size={23} />}</span>
          <div className="insurance-contract-title">
            <span className="reference">{contract.policyNumber}</span>
            <h2>{contract.productLabel}</h2>{insured && <p className="mt-1 text-sm text-slate-600">Assuré : {insured.lastName} {insured.firstName}</p>}
            <StatusBadge status={contract.status}>{contract.status === "active" ? "Actif" : contract.status === "expired" ? "Expiré" : "En préparation"}</StatusBadge>
          </div>
        </header>
        <dl className="insurance-contract-meta">
          <div><dt>Date d’effet</dt><dd>{formatDate(contract.effectiveDate)}</dd></div>
          <div><dt>{contract.status === "preparing" ? "Échéance prévue" : "Échéance"}</dt><dd>{formatDate(contract.expirationDate)}</dd></div>
          <div><dt>Prime du contrat</dt><dd>{formatFcfa(contract.premium)}</dd></div>
        </dl>
        <div className="insurance-contract-actions">
          <button className="button button-secondary" type="button" onClick={() => navigate(`/espace/contrats/${contract.policyNumber}`)}>
            {contract.status === "preparing" ? "Suivre la préparation" : "Consulter le contrat"}<ChevronRight size={16} />
          </button>
          {contract.offerReference && <small>Offre {contract.offerReference}</small>}
        </div>
      </article>; })}
    </section> : <EmptyState title="Aucun contrat pour le moment" description="Vos contrats apparaîtront ici dès que votre gestionnaire commencera leur préparation." />}
  </div>;
}

export function ContractDetailPage({ policyNumber }: { policyNumber: string }) {
  const { store, navigate } = usePortal();
  const [policyError, setPolicyError] = useState("");
  const [openingPolicy, setOpeningPolicy] = useState(false);
  const contract = store.contracts.find((item) => item.policyNumber === policyNumber);
  if (!contract) return <NotFoundPage />;
  const documents = store.documents.filter((document) => contract.documentIds.includes(document.id));
  const payments = store.payments.filter((payment) => contract.paymentIds.includes(payment.id));
  const paymentSchedule = store.paymentSchedules?.find((schedule) => schedule.requestId === contract.requestId && schedule.offerReference === contract.offerReference);
  const claims = store.claims.filter((claim) => contract.claimIds.includes(claim.id));
  const openOfficialPolicy = async () => {
    const preview = window.open("", "_blank");
    setOpeningPolicy(true);
    setPolicyError("");
    try {
      const link = await obtenirLienPolice(contract.id);
      if (preview) preview.location.href = link.url;
      else window.location.assign(link.url);
    } catch (cause) {
      preview?.close();
      setPolicyError(cause instanceof Error ? cause.message : "La police n’a pas pu être ouverte.");
    } finally {
      setOpeningPolicy(false);
    }
  };
  return <div className="page-stack"><button className="back-link" type="button" onClick={() => navigate("/espace/contrats")}><ArrowLeft size={17} /> Retour aux contrats</button><PageHeader eyebrow={contract.policyNumber} title={contract.productLabel} description="Accompagnement Follow-Up Insurance" action={<StatusBadge status={contract.status}>{contract.status === "active" ? "Actif" : contract.status === "expired" ? "Expiré" : "En préparation"}</StatusBadge>} />
    <section className="policy-hero"><div><span className="policy-icon"><ShieldCheck size={28} /></span><div><small>{contract.status === "active" ? "Votre police d’assurance est disponible." : `Votre gestionnaire prépare le contrat lié à l’offre ${contract.offerReference || "sélectionnée"}.`}</small><h2>{contract.policyNumber}</h2></div></div><div className="policy-downloads">{contract.status === "active" && contract.policyAvailable && <button className="button button-primary" type="button" disabled={openingPolicy} onClick={() => void openOfficialPolicy()}><Download size={17} />{openingPolicy ? "Ouverture…" : "Voir la police officielle"}</button>}{documents.slice(0, 3).map((document) => <a className="button button-secondary" href={assetUrl(document.downloadUrl || "")} download key={document.id}><Download size={17} /> {document.type}</a>)}</div></section>
    {policyError && <div className="form-alert error" role="alert"><CircleAlert size={17} />{policyError}</div>}
    <Tabs defaultValue="resume" className="contract-tabs"><TabsList className="contract-tabs-list"><TabsTrigger value="resume">Résumé</TabsTrigger><TabsTrigger value="garanties">Garanties</TabsTrigger><TabsTrigger value="documents">Documents</TabsTrigger><TabsTrigger value="paiements">Paiements</TabsTrigger><TabsTrigger value="sinistres">Sinistres</TabsTrigger></TabsList>
      <TabsContent value="resume"><section className="panel"><div className="details-grid"><Detail label="Numéro de police" value={contract.policyNumber} />{contract.offerReference&&<Detail label="Référence de l’offre" value={contract.offerReference}/>}<Detail label="Produit" value={contract.productLabel} /><Detail label="Date d’effet" value={formatDate(contract.effectiveDate)} /><Detail label="Expiration" value={formatDate(contract.expirationDate)} /><Detail label="Prime du contrat" value={formatFcfa(contract.premium)} /></div></section></TabsContent>
      <TabsContent value="garanties"><section className="panel"><h2>Garanties incluses</h2><ul className="guarantee-list large">{contract.guarantees.map((item) => <li key={item}><Check size={17} /> {item}</li>)}</ul></section></TabsContent>
      <TabsContent value="documents"><section className="panel mini-list">{contract.status === "active" && contract.policyAvailable && <button type="button" onClick={() => void openOfficialPolicy()} disabled={openingPolicy}><FileText size={20} /><div><strong>Police d’assurance officielle</strong><small>{contract.policyFileName || contract.policyNumber}</small></div><Download size={18} /></button>}{documents.map((document) => <a href={assetUrl(document.downloadUrl || "")} download key={document.id}><FileText size={20} /><div><strong>{document.title}</strong><small>{document.fileName || document.type}</small></div><Download size={18} /></a>)}{!contract.policyAvailable && documents.length === 0 && <p>La police sera disponible ici après sa finalisation.</p>}</section></TabsContent>
      <TabsContent value="paiements">{paymentSchedule && <AnnualPaymentSummary schedule={paymentSchedule} />}<section className="panel mini-list">{payments.map((payment) => <div key={payment.id}><WalletCards size={20} /><div><strong>{payment.reference}</strong><small>{formatDate(payment.date)}</small>{payment.fraction && <small><PaymentPeriod payment={payment} /></small>}</div><strong>{formatFcfa(payment.amount)}</strong></div>)}</section></TabsContent>
      <TabsContent value="sinistres"><section className="panel mini-list">{claims.map((claim) => <button type="button" onClick={() => navigate(`/espace/sinistres/${claim.reference}`)} key={claim.id}><LifeBuoy size={20} /><div><strong>{claim.reference}</strong><small>{claim.type}</small></div><ChevronRight size={18} /></button>)}</section></TabsContent>
    </Tabs>
  </div>;
}

export function ClaimsPage() {
  const { store, navigate } = usePortal();
  const claims = store.claims.filter((claim) => claim.scope === "core");
  const activeClaims = claims.filter((claim) => claim.status !== "closed").length;
  const closedClaims = claims.length - activeClaims;
  const claimDocuments = store.documents.filter((document) => documentFolderId(document) === "sinistres" && Boolean(document.fileName || document.downloadUrl)).length;

  return <div className="grid gap-6 lg:gap-8">
    <PageHeader eyebrow="Assistance et suivi" title="Mes sinistres" description="Déclarez un événement, retrouvez vos pièces et suivez chaque étape du traitement." />

    <aside className="grid gap-4 rounded-2xl border border-amber-200 bg-amber-50/80 p-5 shadow-[0_8px_28px_rgba(120,53,15,.05)] sm:grid-cols-[auto_1fr] sm:items-center sm:p-6" role="note" aria-label="Conseil en cas d’accident">
      <span className="grid size-12 place-items-center rounded-2xl bg-white text-amber-700 shadow-sm"><HeartHandshake size={23} aria-hidden="true" /></span>
      <div><span className="text-[11px] font-bold uppercase tracking-[.14em] text-amber-700">Sensibilisation</span><h2 className="mt-1 text-lg font-semibold text-slate-950">En cas d’accident, gardez votre calme</h2><p className="mt-1 text-sm leading-6 text-slate-700">Un accident n’est pas un acte prémédité. N’agressez pas l’autre personne impliquée, quelle que soit sa responsabilité.</p></div>
    </aside>

    <section className="grid gap-4 xl:grid-cols-[1.35fr_.65fr]">
      <Card className="relative overflow-hidden border-0 bg-[linear-gradient(120deg,#6f0912_0%,#b8141e_64%,#e5691c_135%)] text-white shadow-[0_22px_55px_rgba(108,12,20,.18)]">
        <CardContent className="relative z-10 grid gap-5 p-6 sm:grid-cols-[1fr_auto] sm:items-end sm:p-8">
          <div className="max-w-2xl"><span className="text-[11px] font-bold uppercase tracking-[.16em] text-orange-100/80">Assistance immédiate</span><h2 className="mt-2 text-2xl font-semibold tracking-[-.03em] text-white sm:text-3xl">Un incident vient de se produire ?</h2><p className="mt-3 max-w-xl text-sm leading-6 text-red-50/80">Décrivez la situation et transmettez les premiers justificatifs. Votre gestionnaire suit ensuite le dossier avec vous.</p></div>
          <LinkButton to="/espace/sinistres/nouveau" className="border-0 bg-white text-brand-red shadow-sm hover:bg-orange-50"><Plus size={18} /> Déclarer un sinistre</LinkButton>
        </CardContent>
        <span className="pointer-events-none absolute -right-12 -top-20 size-64 rounded-full border-[42px] border-white/5" />
      </Card>

      <Card className="rounded-2xl bg-white shadow-[0_10px_35px_rgba(15,35,65,.04)]">
        <CardContent className="grid divide-y divide-slate-100 p-0 sm:grid-cols-3 sm:divide-x sm:divide-y-0 xl:grid-cols-1 xl:divide-x-0 xl:divide-y">
          {[{ label: "En cours", value: activeClaims, icon: Clock3 }, { label: "Pièces classées", value: claimDocuments, icon: FolderOpen }, { label: "Clôturés", value: closedClaims, icon: CheckCircle2 }].map(({ label, value, icon: Icon }) => <div className="flex min-h-[92px] min-w-0 items-center gap-3 px-4 py-4 xl:min-h-0" key={label}><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-red"><Icon size={18} /></span><div className="min-w-0"><strong className="block text-xl font-semibold tabular-nums text-slate-950">{value}</strong><span className="block truncate text-xs text-slate-500">{label}</span></div></div>)}
        </CardContent>
      </Card>
    </section>

    <section className="grid gap-4">
      <div className="flex items-end justify-between gap-4"><div><span className="text-[11px] font-bold uppercase tracking-[.15em] text-brand-red">Vos dossiers</span><h2 className="mt-1 text-xl font-semibold tracking-[-.025em] text-slate-950">Suivi des déclarations</h2></div><Badge variant="outline">{claims.length} dossier{claims.length > 1 ? "s" : ""}</Badge></div>
      {claims.length > 0 ? <div className="grid gap-3">{claims.map((claim) => {
        const completedSteps = claim.timeline.filter((step) => step.done).length;
        const progress = claim.status === "closed" ? 100 : Math.round((completedSteps / Math.max(claim.timeline.length, 1)) * 100);
        const currentStep = claim.timeline.find((step) => step.active)?.label ?? (claim.status === "closed" ? "Dossier clôturé" : "Déclaration reçue");
        return <button type="button" onClick={() => navigate(`/espace/sinistres/${claim.reference}`)} className="group grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-[0_8px_28px_rgba(15,35,65,.035)] transition hover:border-red-200 hover:shadow-[0_14px_34px_rgba(94,10,19,.08)] sm:grid-cols-[52px_minmax(0,1fr)_auto] sm:items-center" key={claim.id}>
          <span className="grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand-red"><LifeBuoy size={22} /></span>
          <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="text-[11px] font-bold uppercase tracking-[.08em] text-slate-500">{claim.reference}</span><StatusBadge status={claim.status}>{claimStatusLabels[claim.status] ?? claim.status}</StatusBadge></div><strong className="mt-2 block text-[15px] font-semibold text-slate-950 group-hover:text-brand-red">{claim.productLabel} · {claim.type}</strong><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500"><span><CalendarDays size={13} className="mr-1 inline" />{formatDate(claim.date)}</span><span><MapPin size={13} className="mr-1 inline" />{claim.location}</span><span>{claim.advisor ? `Suivi par ${claim.advisor.name}` : "Attribution en cours"}</span></div><div className="mt-4 flex items-center gap-3"><Progress value={progress} className="h-1.5 max-w-sm bg-slate-100 [&>div]:bg-brand-orange" /><span className="shrink-0 text-[11px] font-semibold text-slate-500">{currentStep}</span></div></div>
          <span className="hidden size-9 place-items-center rounded-full border border-slate-200 text-slate-400 transition group-hover:border-brand-red group-hover:text-brand-red sm:grid"><ChevronRight size={17} /></span>
        </button>;
      })}</div> : <Card className="overflow-hidden rounded-2xl border-dashed bg-white/80"><CardContent className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[auto_1fr] lg:items-start"><span className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand-red"><LifeBuoy size={25} /></span><div><h3 className="text-lg font-semibold text-slate-950">Aucun dossier pour le moment</h3><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Lorsqu’un sinistre sera déclaré, vous retrouverez ici son statut, votre interlocuteur et l’avancement du traitement.</p><div className="mt-6 grid gap-3 sm:grid-cols-3">{[["01", "Déclarez", "Renseignez l’événement"], ["02", "Transmettez", "Ajoutez les justificatifs"], ["03", "Suivez", "Consultez chaque évolution"]].map(([number, title, help]) => <div className="rounded-xl border border-slate-100 bg-slate-50 p-4" key={number}><span className="text-xs font-bold text-brand-red">{number}</span><strong className="mt-2 block text-sm text-slate-900">{title}</strong><small className="mt-1 block text-xs text-slate-500">{help}</small></div>)}</div></div></CardContent></Card>}
    </section>
  </div>;
}

export function ClaimDetailPage({ reference }: { reference: string }) {
  const { store, navigate } = usePortal();
  const claim = store.claims.find((item) => item.reference === reference);
  if (!claim) return <NotFoundPage />;
  const declaration = claim.autoDeclaration;
  const injuredPeople = declaration ? [...declaration.injuriesInVehicle, ...declaration.otherInjuries] : [];
  const circumstancesA = declaration?.circumstances.filter((item) => item.vehicleA).map((item) => item.label).filter(Boolean) ?? [];
  const circumstancesB = declaration?.circumstances.filter((item) => item.vehicleB).map((item) => item.label).filter(Boolean) ?? [];
  const documents = store.documents.filter((document) => documentFolderId(document) === "sinistres" && Boolean(document.fileName || document.downloadUrl));

  return <div className="page-stack">
    <button className="back-link" type="button" onClick={() => navigate("/espace/sinistres")}><ArrowLeft size={17} /> Retour aux sinistres</button>
    <PageHeader eyebrow={claim.reference} title={`${claim.type} — ${claim.productLabel}`} description={`Déclaré le ${formatDate(claim.date)}`} action={<StatusBadge status={claim.status}>{claim.status === "closed" ? "Clôturé" : "En traitement"}</StatusBadge>} />
    <div className="detail-grid">
      <section className="panel"><div className="panel-heading"><div><span className="page-eyebrow">Progression</span><h2>Suivi du sinistre</h2></div></div><Timeline items={claim.timeline} /></section>
      <aside className="panel"><span className="page-eyebrow">Détails</span><div className="stack-details"><Detail label="Contrat" value={claim.contractId} /><Detail label="Lieu" value={claim.location} /><Detail label="Description" value={claim.description} /><Detail label="Interlocuteur" value={claim.advisor?.name ?? "En attente de prise en charge"} />{claim.advisor && <><Detail label="Téléphone" value={claim.advisor.phone} /><Detail label="Email" value={claim.advisor.email} /></>}</div></aside>
    </div>

    {declaration && <>
      <section className="panel">
        <div className="panel-heading"><div><span className="page-eyebrow">Déclaration automobile</span><h2>Événement et contrat</h2></div></div>
        <div className="details-grid">
          <Detail label="Date de l’accident" value={formatDate(claim.date)} />
          <Detail label="Heure" value={declaration.accidentTime || "Non renseignée"} />
          <Detail label="Lieu" value={claim.location || "Non renseigné"} />
          <Detail label="Numéro client" value={declaration.clientNumber || "Non renseigné"} />
          <Detail label="Point de vente" value={declaration.pointOfSale || "Non renseigné"} />
          <Detail label="Période du contrat" value={`${formatAutoClaimDate(declaration.policyEffectiveDate)} — ${formatAutoClaimDate(declaration.policyExpiryDate)}`} />
        </div>
      </section>

      <section className="panel">
        <div className="panel-heading"><div><span className="page-eyebrow">Personnes concernées</span><h2>Assuré, conducteur et tiers</h2></div></div>
        <div className="details-grid">
          <Detail label="Assuré" value={formatAutoClaimPerson(declaration.insured)} />
          <Detail label="Conducteur assuré" value={formatAutoClaimPerson(declaration.insuredDriver)} />
          <Detail label="Permis du conducteur" value={[declaration.insuredDriver.licenceNumber, declaration.insuredDriver.licenceCategory].filter(Boolean).join(" · ") || "Non renseigné"} />
          <Detail label="Tiers impliqué" value={declaration.adversePartyInvolved ? "Oui" : "Non"} />
          <Detail label="Tiers" value={formatAutoClaimPerson(declaration.adversary)} />
          <Detail label="Conducteur du tiers" value={formatAutoClaimPerson(declaration.adversaryDriver)} />
        </div>
      </section>

      <section className="panel">
        <div className="panel-heading"><div><span className="page-eyebrow">Constat</span><h2>Véhicules et circonstances</h2></div></div>
        <div className="details-grid">
          <Detail label="Véhicule A" value={formatAutoClaimVehicle(declaration.insuredVehicle)} />
          <Detail label="Véhicule B" value={formatAutoClaimVehicle(declaration.adverseVehicle)} />
          <Detail label="Circonstances A" value={circumstancesA.join(", ") || "Aucune sélection"} />
          <Detail label="Circonstances B" value={circumstancesB.join(", ") || "Aucune sélection"} />
          <Detail label="Point de choc A" value={declaration.impactPointA || "Non renseigné"} />
          <Detail label="Point de choc B" value={declaration.impactPointB || "Non renseigné"} />
        </div>
      </section>

      <section className="panel">
        <div className="panel-heading"><div><span className="page-eyebrow">Conséquences</span><h2>Dommages, blessés et témoins</h2></div></div>
        <div className="details-grid">
          <Detail label="Dommages véhicule A" value={declaration.damageDescriptionA || "Non renseignés"} />
          <Detail label="Dommages véhicule B" value={declaration.damageDescriptionB || "Non renseignés"} />
          <Detail label="Blessés" value={injuredPeople.length ? `${injuredPeople.length} — ${injuredPeople.map((person) => person.name).filter(Boolean).join(", ")}` : "Aucun blessé déclaré"} />
          <Detail label="Témoins" value={declaration.witnesses.length ? `${declaration.witnesses.length} — ${declaration.witnesses.map((witness) => witness.name).filter(Boolean).join(", ")}` : "Aucun témoin déclaré"} />
          <Detail label="Attestation" value={formatAutoClaimDate(declaration.attestedAt)} />
        </div>
        {declaration.narrative && <div className="request-comments"><span>Déroulement de l’accident</span><p>{declaration.narrative}</p></div>}
      </section>
    </>}

    <section className="panel">
      <div className="panel-heading"><div><span className="page-eyebrow">Dossier documentaire</span><h2>Justificatifs du sinistre</h2></div><button className="button button-secondary" type="button" onClick={() => navigate("/espace/documents?dossier=sinistres")}>{documents.length ? "Gérer les documents" : "Ajouter des documents"}</button></div>
      {documents.length > 0 ? <ul className="plain-list">{documents.map((document) => <li key={document.id}><FileText size={16} /><span>{document.title}{document.fileName ? ` · ${document.fileName}` : ""}</span></li>)}</ul> : <p className="text-sm text-slate-500">Aucun justificatif n’a encore été déposé dans le dossier « Sinistres ».</p>}
    </section>
  </div>;
}

export function NotificationsPage() {
  const { store, updateStore, navigate } = usePortal();
  const open = (id: string, route: string) => { updateStore(markNotificationRead(store, id)); void marquerNotificationLue(id); navigate(route); };
  const toutMarquerCommeLu = () => { updateStore({ ...store, notifications: store.notifications.map((item) => ({ ...item, read: true })) }); void marquerToutesNotificationsLues(); };
  return <div className="page-stack"><PageHeader eyebrow="Centre de notifications" title="Mes notifications" description="Retrouvez en temps réel les mises à jour importantes de vos demandes, documents et sinistres." action={store.notifications.some((item)=>!item.read)?<button type="button" className="button button-secondary" onClick={toutMarquerCommeLu}>Tout marquer comme lu</button>:undefined} />{store.notifications.length?<div className="notifications-list">{store.notifications.map((notification) => { const Icon = iconForKind[notification.kind] || Bell; return <button type="button" className={notification.read ? "read" : "unread"} key={notification.id} onClick={() => open(notification.id, notification.route)}><span className={`notification-icon ${notification.kind}`}><Icon size={20} /></span><div><strong>{notification.title}</strong><p>{notification.body}</p><small>{new Date(notification.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}</small></div>{!notification.read && <em>Nouveau</em>}<ChevronRight size={18} /></button>; })}</div>:<EmptyState title="Aucune notification" description="Les mises à jour de vos dossiers apparaîtront ici."/>}</div>;
}

export function ProfilePage() {
  const { store, updateStore, navigate } = usePortal();
  const [draft, setDraft] = useState(store.client);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fullName = `${store.client.lastName} ${store.client.firstName}`.trim();
  const initials = `${store.client.lastName[0] || ""}${store.client.firstName[0] || ""}`.toUpperCase() || "CL";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setSaved(false);
    setSaving(true);
    try {
      const compte = await mettreAJourMonCompte({
        nomComplet: `${draft.lastName} ${draft.firstName}`.trim(),
        nom: draft.lastName,
        prenoms: draft.firstName,
        numeroTelephone: draft.phone,
        adresse: draft.address,
        ville: draft.city,
        preferences: draft.preferences,
      });
      const storeAuthentifie = appliquerCompteAuthentifie(store, compte);
      updateStore(updateProfile(storeAuthentifie, {
        ...draft,
        firstName: storeAuthentifie.client.firstName,
        lastName: storeAuthentifie.client.lastName,
        email: compte.adresse_email,
        phone: compte.numero_telephone,
      }));
      setDraft((current) => ({
        ...current,
        firstName: storeAuthentifie.client.firstName,
        lastName: storeAuthentifie.client.lastName,
        email: compte.adresse_email,
        phone: compte.numero_telephone,
      }));
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "La mise à jour du profil a échoué.");
    } finally {
      setSaving(false);
    }
  };

  const logout = async () => {
    try {
      await deconnecter();
    } finally {
      updateStore(signOut(store));
      if (import.meta.env.PROD) window.location.assign("/login/");
      else navigate("/");
    }
  };

  return (
    <div className="page-stack">
      <PageHeader eyebrow="Informations personnelles" title="Mon profil" description="Tenez vos coordonnées et vos préférences de notification à jour." />
      <form className="profile-layout" onSubmit={submit}>
        <section className="panel">
          <div className="profile-identity">
            <span className="profile-avatar">{initials}</span>
            <div><h2>{fullName}</h2><p>Compte client · {store.client.id}</p></div>
          </div>
          {saved && <div className="form-alert success" role="status"><CheckCircle2 size={17} /> Vos modifications ont été enregistrées.</div>}
          {error && <div className="form-alert error" role="alert">{error}</div>}
          <div className="form-grid">
            <label>Nom<input value={draft.lastName} onChange={(event) => setDraft({ ...draft, lastName: event.target.value })} required /></label>
            <label>Prénoms<input value={draft.firstName} onChange={(event) => setDraft({ ...draft, firstName: event.target.value })} required /></label>
            <label>Téléphone<input value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} type="tel" autoComplete="tel" required /></label>
            <label>Email<input type="email" value={draft.email} readOnly aria-readonly="true" /><small className="field-hint">L’adresse liée à votre mode de connexion ne peut pas être modifiée ici.</small></label>
            <label>Adresse<input value={draft.address} onChange={(event) => setDraft({ ...draft, address: event.target.value })} /></label>
            <label>Ville<input value={draft.city} onChange={(event) => setDraft({ ...draft, city: event.target.value })} /></label>
          </div>
        </section>
        <aside className="panel preferences">
          <span className="page-eyebrow">Préférences</span>
          <h2>Notifications</h2>
          <p>Choisissez comment vous souhaitez être informé.</p>
          <p className="text-sm text-slate-600">Les notifications par email sont activées par défaut. Vous pouvez les désactiver ici, puis enregistrer vos modifications. Les codes de sécurité restent envoyés indépendamment de ce choix.</p>
          <label className="switch-row"><span>Email</span><input type="checkbox" checked={draft.preferences.email} onChange={(event) => setDraft({ ...draft, preferences: { ...draft.preferences, email: event.target.checked } })} /></label>
          <label className="switch-row"><span>Notifications dans l’application <small className="block text-sm text-slate-500">Toujours actives</small></span><input type="checkbox" checked disabled /></label>
          <button className="button button-primary full" type="submit" disabled={saving}>{saving ? "Enregistrement…" : "Enregistrer les modifications"}</button>
          <Button className="mt-3 w-full rounded-xl" variant="outline" type="button" onClick={logout}><LogOut size={16} /> Se déconnecter</Button>
        </aside>
      </form>
    </div>
  );
}

export function NotFoundPage() {
  return <div className="not-found"><span>404</span><h1>Cette page n’est pas disponible.</h1><p>Le contenu demandé n’existe pas ou n’est plus accessible.</p><LinkButton to="/espace">Retour à l’accueil</LinkButton></div>;
}

function formatAutoClaimDate(value?: string | null) {
  const normalized = value?.trim();
  if (!normalized) return "Non renseigné";

  const parsed = new Date(/^\d{4}-\d{2}-\d{2}$/.test(normalized) ? `${normalized}T12:00:00` : normalized);
  if (Number.isNaN(parsed.getTime())) return normalized;

  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parsed);
}

function formatAutoClaimPerson(person?: Partial<AutoClaimPerson> | null) {
  if (!person) return "Non renseigné";

  const identity = [person.lastName,person.firstNames]
    .map((value) => value?.trim())
    .filter(Boolean)
    .join(" ");
  const details = [person.profession, person.phone, person.email, person.address]
    .map((value) => value?.trim())
    .filter(Boolean);

  return [identity, ...details].filter(Boolean).join(" · ") || "Non renseigné";
}

function formatAutoClaimVehicle(vehicle?: Partial<AutoClaimVehicle> | null) {
  if (!vehicle) return "Non renseigné";

  const identity = [vehicle.brand, vehicle.type]
    .map((value) => value?.trim())
    .filter(Boolean)
    .join(" ");
  const details = [
    vehicle.registration?.trim() ? `Immatriculation ${vehicle.registration.trim()}` : "",
    vehicle.usage?.trim() ? `Usage ${vehicle.usage.trim()}` : "",
  ].filter(Boolean);

  return [identity, ...details].filter(Boolean).join(" · ") || "Non renseigné";
}

function Detail({ label, value }: { label: string; value: string }) { return <div className="detail-item"><small>{label}</small><strong>{value}</strong></div>; }
