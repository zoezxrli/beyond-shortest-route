"use client";

import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Ban,
  Check,
  CircleAlert,
  Clock3,
  Inbox,
  Landmark,
  Lock,
  Package,
  Sparkles,
  Store,
  Upload,
  UserPlus,
  Users,
  Warehouse,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LayerGroup as LeafletLayerGroup, Map as LeafletMap } from "leaflet";

type Language = "es" | "en";
type Step = "briefing" | "caretaker" | "routes" | "plan" | "departed";
type RouteChoice = "A" | "B";
type SourceKind = "usual" | "city" | "community" | "ai" | "confirmed";
type Helper = "none" | "luis" | "association";

/*
  One simulated Tuesday in Los Mártires.
  Stop letters map onto the existing OSM-snapped demo points (public/data/points.geojson)
  so every street path on the map comes from public/data/pairwise_paths.json:
    S home · A restaurant · C shops near Calle 19 · D residential complex
    B office building · E bodega (paper buyer) · T ECA La Amistad (UAESP 2023 record)
  Times assume a handcart pace of about 65 m per minute, the same proxy used in route_options.json.
*/
const ROUTES: Record<"usual" | RouteChoice, string[]> = {
  usual: ["S", "A", "C", "D", "T"],
  A: ["S", "C", "D", "T"],
  B: ["S", "C", "D", "B", "E"],
};

const ROUTE_STYLE = {
  usual: { color: "#8a98ad", dash: "6 7" },
  A: { color: "#2563eb", dash: undefined },
  B: { color: "#d9480f", dash: undefined },
} as const;

const CART_CAPACITY_KG = 120;
const LOAD = { routeA: 50, routeB: 135, sharedCardboard: 40 };

const stopLabels: Record<Language, Record<string, { code: string; name: string }>> = {
  en: {
    S: { code: "H", name: "Home" },
    A: { code: "R", name: "Restaurant (closed today)" },
    C: { code: "C", name: "Shops near Calle 19" },
    D: { code: "V", name: "Residential complex" },
    B: { code: "O", name: "Office building" },
    E: { code: "B", name: "Bodega La 22 (buyer)" },
    T: { code: "E", name: "ECA La Amistad" },
  },
  es: {
    S: { code: "H", name: "Casa" },
    A: { code: "R", name: "Restaurante (cerrado hoy)" },
    C: { code: "C", name: "Tiendas cerca de la Calle 19" },
    D: { code: "V", name: "Conjunto residencial" },
    B: { code: "O", name: "Edificio de oficinas" },
    E: { code: "B", name: "Bodega La 22 (compradora)" },
    T: { code: "E", name: "ECA La Amistad" },
  },
};

const text = {
  en: {
    tuesday: "Tuesday · morning plan",
    greeting: "Good morning, Ana",
    timePrepared: "Plan prepared 7:00",
    timeUpdated: "Updated 7:04",
    timeLeave: "Leave 7:15",
    timeHold: "Office holds until 10:00",
    timeWaiting: "Office: not confirmed",
    usualTitle: "Your usual Tuesday",
    usualMeta: "4 stops · 5.9 km · ECA about 9:08",
    usualConflict: "Today this route reaches Calle 19 at 8:16, after the truck.",
    changedTitle: "What changed overnight",
    changedHint: "Each update shows who it comes from and how much to trust it.",
    sources: {
      usual: "Your usual route",
      city: "City · collection operator",
      community: "Community decision",
      ai: "AI estimate",
      confirmed: "Confirmed by caretaker · only you",
    },
    restaurantTitle: "Restaurant on your route",
    restaurantBody: "The building record still lists an active restaurant, which usually means about 15 kg of bottles on Tuesdays. A city renovation permit says it is closed until 20 Dec.",
    restaurantEffect: "Skip this stop",
    restaurantBasis: "Based on: building-use record + renovation permit",
    truckTitle: "Non-recyclable truck near Calle 19",
    truckBody: "May arrive 20 minutes early, around 8:10 instead of 8:30.",
    truckEffect: "Reach the Calle 19 shops before 8:10",
    truckIssued: "Issued by the collection service · applies today",
    residentialTitle: "Residential complex",
    residentialBody: "Residents agreed to leave separated recyclables at the service entrance between 8:00 and 9:00.",
    residentialEffect: "Arrive between 8:00 and 9:00",
    residentialIssued: "Shared by the building administrator with its regular collector",
    officeTitle: "Office building",
    officeEstimate: "Office move today. Extra paper and cardboard expected, roughly 40 to 80 kg.",
    officeBasis: "Based on: building-use record (office) + your past Tuesdays (about 5 kg) + a notice that one floor is being cleared",
    officePending: "Not confirmed yet. Not used for routing.",
    officeConfirmed: "“Three sacks of dry paper and two bundles of cardboard are ready at the side entrance. I can hold them for you until 10.”",
    officeConfirmedBy: "Don Jorge, caretaker · 7:04",
    officeEffect: "Held for you until 10:00",
    demoCaretaker: "Demo: open the caretaker’s link",
    twoMessages: "The AI estimate helps you prepare. The caretaker’s message is what makes the trip worth it.",
    compare: "Compare today’s routes",
    reportIssue: "Report a route issue",
    demoData: "Demo data: stops, messages, quantities and prices are simulated for one Tuesday. Street paths: OSM pedestrian network. ECA: UAESP 2023 public inventory.",

    caretakerEyebrow: "Caretaker link · Edificio de oficinas",
    caretakerTitle: "Material for Ana",
    caretakerRecipient: "Goes only to Ana, your regular collector. Other workers do not see it.",
    caretakerMaterial: "What is ready?",
    caretakerPaper: "Dry paper",
    caretakerPaperQty: "3 sacks",
    caretakerCardboard: "Flattened cardboard",
    caretakerCardboardQty: "2 bundles",
    caretakerWhere: "Where",
    caretakerWhereValue: "Side entrance",
    caretakerHold: "Hold until",
    caretakerHoldValue: "10:00",
    caretakerDeadline: "Confirm before 7:00 to be part of Ana’s plan. Later updates still reach her before she leaves.",
    caretakerSend: "Mark as ready for Ana",
    back: "Back",

    routesEyebrow: "Two routes that both make sense",
    routesTitle: "Choose today’s route",
    legendUsual: "Usual",
    routeA: "Route A · Quick and solo",
    routeAStops: "Calle 19 shops → Residential → ECA",
    routeATimes: "C 8:00 · V 8:33 · ECA 8:52",
    routeATrade: "Done early and alone. The office paper stays unclaimed.",
    routeB: "Route B · Keep both handovers",
    routeBStops: "Calle 19 shops → Residential → Office → Bodega",
    routeBTimes: "C 8:00 · V 8:33 · O 9:06 · Bodega 9:31",
    routeBTrade: "Honours the residents and the caretaker and sells the paper, but the load is bigger than one cart.",
    routeBLocked: "Appears once the caretaker confirms the office load.",
    distance: "km",
    cart: "Cart",
    overCapacity: "over",
    choose: "Choose",
    chosen: "Chosen",
    planThis: "Plan this route",

    planEyebrow: "Before you leave",
    planTitle: "Pack and hand off",
    cartLoad: "Cart load",
    shareTitle: "The office load is too big for one cart",
    shareBody: "Choose who hears about this pickup. The caretaker’s message and your other stops stay private.",
    shareLuis: "Invite Luis for the 2 cardboard bundles",
    shareLuisMeta: "You have shared loads before · works near Calle 22",
    shareAssociation: "Ask Comunidad Circular for a second pickup",
    shareAssociationMeta: "Your association coordinates a cart for 9:30",
    shareLuisDone: "Luis accepted · cardboard at the side entrance 9:10",
    shareAssociationDone: "Comunidad Circular will collect the cardboard at 9:30",
    shareUndo: "Change",
    sharedOnly: "Shared with one person: office side entrance · 2 cardboard bundles · 9:00 to 10:00",
    packTitle: "What to bring",
    packB: "2 empty sacks for the residential complex. The office paper comes already bagged, so leave about a third of the cart free for 3 sacks.",
    packA: "2 empty sacks. The cart stays less than half full.",
    destTitle: "Where the load goes",
    bodegaName: "Bodega La 22",
    bodegaAccepts: "Buys dry office paper, cardboard and PET",
    bodegaHours: "Open 7:00 to 12:00 · you arrive about 9:31",
    bodegaPrice: "COP 650 per kg of dry office paper",
    bodegaPriceSource: "Quoted by the buyer on Monday · demo figure",
    ecaName: "ECA La Amistad",
    ecaRecord: "Calle 24 #18-61 · UAESP 2023 public inventory",
    ecaStatus: "Operating hours not field-verified",
    ecaArrive: "You arrive about 8:52",
    officeLeft: "Office paper is unclaimed today",
    officeLeftBody: "Only if you agree: pass this pickup to a colleague you trust.",
    officeOffer: "Offer it to Luis",
    officeOffered: "Offered to Luis · the caretaker is told who is coming",
    summaryTitle: "Your morning in three lines",
    summaryFirst: "First stop",
    summaryFirstValue: "Calle 19 shops, by 8:00",
    summarySpace: "Cart space",
    summaryTo: "Load goes to",
    summarySpaceB: "Leave room for 3 sacks of paper",
    summarySpaceA: "Plenty of room",
    summaryToBLuis: "Bodega La 22 (paper) · Luis (cardboard)",
    summaryToBAssociation: "Bodega La 22 (paper) · Comunidad Circular (cardboard)",
    summaryToBPending: "Bodega La 22 · cardboard still needs a second cart",
    summaryToA: "ECA La Amistad",
    leave: "Leave at 7:15",
    needHelper: "Choose who takes the cardboard first",

    departedTitle: "Have a good route, Ana",
    departedBody: "Your plan is saved. New pickup offers will wait quietly in your inbox. The app only alerts you if a stop you chose changes, for example if the side entrance closes.",
    departedInbox: "Inbox: 0 new offers",
    departedAgain: "Back to the morning briefing",
  },
  es: {
    tuesday: "Martes · plan de la mañana",
    greeting: "Buenos días, Ana",
    timePrepared: "Plan listo 7:00",
    timeUpdated: "Actualizado 7:04",
    timeLeave: "Salida 7:15",
    timeHold: "Oficina guarda hasta 10:00",
    timeWaiting: "Oficina: sin confirmar",
    usualTitle: "Tu martes de siempre",
    usualMeta: "4 paradas · 5,9 km · ECA hacia las 9:08",
    usualConflict: "Hoy esta ruta llega a la Calle 19 a las 8:16, después del camión.",
    changedTitle: "Qué cambió desde anoche",
    changedHint: "Cada aviso muestra de dónde viene y cuánto confiar en él.",
    sources: {
      usual: "Tu ruta de siempre",
      city: "Ciudad · operador de recolección",
      community: "Decisión comunitaria",
      ai: "Estimación de la IA",
      confirmed: "Confirmado por el portero · solo tú",
    },
    restaurantTitle: "Restaurante en tu ruta",
    restaurantBody: "El registro del predio sigue diciendo restaurante activo, lo que suele significar unos 15 kg de botellas los martes. Un permiso de obra de la ciudad dice que está cerrado hasta el 20 de diciembre.",
    restaurantEffect: "Saltar esta parada",
    restaurantBasis: "Basado en: registro de uso del predio + permiso de obra",
    truckTitle: "Camión de no aprovechables cerca de la Calle 19",
    truckBody: "Puede llegar 20 minutos antes, hacia las 8:10 en vez de las 8:30.",
    truckEffect: "Llegar a las tiendas de la Calle 19 antes de las 8:10",
    truckIssued: "Emitido por el servicio de recolección · aplica hoy",
    residentialTitle: "Conjunto residencial",
    residentialBody: "Los residentes acordaron dejar el material separado en la entrada de servicio entre las 8:00 y las 9:00.",
    residentialEffect: "Llegar entre 8:00 y 9:00",
    residentialIssued: "Compartido por la administración con su recicladora habitual",
    officeTitle: "Edificio de oficinas",
    officeEstimate: "Hoy hay trasteo. Se espera papel y cartón extra, entre 40 y 80 kg aprox.",
    officeBasis: "Basado en: registro de uso (oficina) + tus martes anteriores (unos 5 kg) + aviso de que se desocupa un piso",
    officePending: "Aún sin confirmar. No se usa para la ruta.",
    officeConfirmed: "“Hay tres bultos de papel seco y dos pacas de cartón listos en la entrada lateral. Te los guardo hasta las 10.”",
    officeConfirmedBy: "Don Jorge, portero · 7:04",
    officeEffect: "Guardado para ti hasta las 10:00",
    demoCaretaker: "Demo: abrir el enlace del portero",
    twoMessages: "La estimación de la IA te ayuda a prepararte. El mensaje del portero es lo que hace que valga la pena ir.",
    compare: "Comparar las rutas de hoy",
    reportIssue: "Reportar un problema en la ruta",
    demoData: "Datos de demostración: paradas, mensajes, cantidades y precios simulados para un martes. Calles: red peatonal de OSM. ECA: inventario público UAESP 2023.",

    caretakerEyebrow: "Enlace del portero · Edificio de oficinas",
    caretakerTitle: "Material para Ana",
    caretakerRecipient: "Le llega solo a Ana, su recicladora habitual. Otros recicladores no lo ven.",
    caretakerMaterial: "¿Qué está listo?",
    caretakerPaper: "Papel seco",
    caretakerPaperQty: "3 bultos",
    caretakerCardboard: "Cartón aplanado",
    caretakerCardboardQty: "2 pacas",
    caretakerWhere: "Dónde",
    caretakerWhereValue: "Entrada lateral",
    caretakerHold: "Guardar hasta",
    caretakerHoldValue: "10:00",
    caretakerDeadline: "Confirme antes de las 7:00 para entrar en el plan de Ana. Los avisos posteriores igual le llegan antes de salir.",
    caretakerSend: "Marcar como listo para Ana",
    back: "Volver",

    routesEyebrow: "Dos rutas que tienen sentido",
    routesTitle: "Elige la ruta de hoy",
    legendUsual: "Habitual",
    routeA: "Ruta A · Rápida y sola",
    routeAStops: "Tiendas Calle 19 → Conjunto → ECA",
    routeATimes: "C 8:00 · V 8:33 · ECA 8:52",
    routeATrade: "Terminas temprano y sola. El papel de la oficina se queda sin recoger.",
    routeB: "Ruta B · Cumplir ambas entregas",
    routeBStops: "Tiendas Calle 19 → Conjunto → Oficina → Bodega",
    routeBTimes: "C 8:00 · V 8:33 · O 9:06 · Bodega 9:31",
    routeBTrade: "Cumples con los residentes y el portero y vendes el papel, pero la carga no cabe en una carreta.",
    routeBLocked: "Aparece cuando el portero confirme la carga de la oficina.",
    distance: "km",
    cart: "Carreta",
    overCapacity: "de más",
    choose: "Elegir",
    chosen: "Elegida",
    planThis: "Planear esta ruta",

    planEyebrow: "Antes de salir",
    planTitle: "Empacar y repartir",
    cartLoad: "Carga de la carreta",
    shareTitle: "La carga de la oficina no cabe en una carreta",
    shareBody: "Tú eliges quién se entera de esta recogida. El mensaje del portero y tus otras paradas siguen siendo privados.",
    shareLuis: "Invitar a Luis por las 2 pacas de cartón",
    shareLuisMeta: "Ya han compartido cargas · trabaja cerca de la Calle 22",
    shareAssociation: "Pedir a Comunidad Circular una segunda recogida",
    shareAssociationMeta: "Tu asociación coordina una carreta para las 9:30",
    shareLuisDone: "Luis aceptó · cartón en la entrada lateral a las 9:10",
    shareAssociationDone: "Comunidad Circular recoge el cartón a las 9:30",
    shareUndo: "Cambiar",
    sharedOnly: "Compartido con una persona: entrada lateral · 2 pacas de cartón · de 9:00 a 10:00",
    packTitle: "Qué llevar",
    packB: "2 lonas vacías para el conjunto. El papel de la oficina ya viene embolsado, así que deja libre un tercio de la carreta para 3 bultos.",
    packA: "2 lonas vacías. La carreta va a menos de la mitad.",
    destTitle: "A dónde va la carga",
    bodegaName: "Bodega La 22",
    bodegaAccepts: "Compra papel de oficina seco, cartón y PET",
    bodegaHours: "Abre de 7:00 a 12:00 · llegas hacia las 9:31",
    bodegaPrice: "COP 650 por kg de papel de oficina seco",
    bodegaPriceSource: "Precio dado por la bodega el lunes · cifra de demostración",
    ecaName: "ECA La Amistad",
    ecaRecord: "Calle 24 #18-61 · inventario público UAESP 2023",
    ecaStatus: "Horario no verificado en campo",
    ecaArrive: "Llegas hacia las 8:52",
    officeLeft: "El papel de la oficina queda sin recoger",
    officeLeftBody: "Solo si estás de acuerdo: pasa esta recogida a un compañero de confianza.",
    officeOffer: "Ofrecérsela a Luis",
    officeOffered: "Ofrecida a Luis · el portero sabe quién va",
    summaryTitle: "Tu mañana en tres líneas",
    summaryFirst: "Primera parada",
    summaryFirstValue: "Tiendas de la Calle 19, a las 8:00",
    summarySpace: "Espacio en la carreta",
    summaryTo: "La carga va a",
    summarySpaceB: "Deja espacio para 3 bultos de papel",
    summarySpaceA: "Sobra espacio",
    summaryToBLuis: "Bodega La 22 (papel) · Luis (cartón)",
    summaryToBAssociation: "Bodega La 22 (papel) · Comunidad Circular (cartón)",
    summaryToBPending: "Bodega La 22 · el cartón aún necesita otra carreta",
    summaryToA: "ECA La Amistad",
    leave: "Salir a las 7:15",
    needHelper: "Primero elige quién lleva el cartón",

    departedTitle: "Buena ruta, Ana",
    departedBody: "Tu plan quedó guardado. Las nuevas ofertas esperan en tu bandeja sin avisar. La app solo te alerta si cambia una parada que elegiste, por ejemplo si cierran la entrada lateral.",
    departedInbox: "Bandeja: 0 ofertas nuevas",
    departedAgain: "Volver al plan de la mañana",
  },
} as const;

type Copy = (typeof text)["en"] | (typeof text)["es"];

function SourceChip({ kind, copy }: { kind: SourceKind; copy: Copy }) {
  const Icon = kind === "city" ? Landmark : kind === "community" ? Users : kind === "ai" ? Sparkles : kind === "confirmed" ? BadgeCheck : Clock3;
  return <span className={"source-chip " + kind}><Icon size={11} /> {copy.sources[kind]}</span>;
}

export function MorningContext({ language }: { language: Language }) {
  const copy = text[language];
  return (
    <>
      <span className="eyebrow">One Tuesday in Los Mártires</span>
      <h1>The same streets, a different route today.</h1>
      <p>Before Ana leaves with her cart, the city, her community and the people she already works with tell her what has changed. AI estimates what might be waiting. A person she knows confirms it. Ana decides.</p>
      <div className="context-flow">
        <div><span>1</span><p><strong>Morning briefing</strong><small>Usual route plus overnight changes, each labelled by source</small></p></div>
        <div><span>2</span><p><strong>Two plausible routes</strong><small>Real OSM street paths with times, load and trade-offs</small></p></div>
        <div><span>3</span><p><strong>Pack and hand off</strong><small>Cart space, who shares the load, and where it is sold</small></p></div>
      </div>
      <div className="source-legend">
        <SourceChip kind="city" copy={copy} />
        <SourceChip kind="community" copy={copy} />
        <SourceChip kind="ai" copy={copy} />
        <SourceChip kind="confirmed" copy={copy} />
      </div>
    </>
  );
}

export function MorningPlan({ language, onReport, onClock }: { language: Language; onReport: () => void; onClock: (clock: string) => void }) {
  const copy = text[language];
  const [step, setStep] = useState<Step>("briefing");
  const [confirmed, setConfirmed] = useState(false);
  const [route, setRoute] = useState<RouteChoice>("B");
  const [helper, setHelper] = useState<Helper>("none");
  const [offered, setOffered] = useState(false);
  const viewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    viewRef.current?.scrollTo({ top: 0 });
    onClock(step === "caretaker" ? "7:03" : step === "departed" ? "7:15" : confirmed ? "7:05" : "7:01");
  }, [step, confirmed, onClock]);

  const effectiveRoute: RouteChoice = confirmed ? route : "A";
  const load = effectiveRoute === "A" ? LOAD.routeA : LOAD.routeB - (helper === "none" ? 0 : LOAD.sharedCardboard);
  const canLeave = effectiveRoute === "A" || helper !== "none";

  if (step === "caretaker") {
    return (
      <div className="phone-view caretaker-view" ref={viewRef}>
        <div className="mobile-header compact caretaker-header">
          <button className="icon-button" type="button" onClick={() => setStep("briefing")} aria-label={copy.back}><ArrowLeft size={18} /></button>
          <div><span>{copy.caretakerEyebrow}</span><h2>{copy.caretakerTitle}</h2></div>
        </div>
        <div className="mobile-content">
          <div className="private-note"><Lock size={14} /><span>{copy.caretakerRecipient}</span></div>
          <h3 className="section-label">{copy.caretakerMaterial}</h3>
          <div className="caretaker-items">
            <div><span className="check-box"><Check size={13} /></span><strong>{copy.caretakerPaper}</strong><b>{copy.caretakerPaperQty}</b></div>
            <div><span className="check-box"><Check size={13} /></span><strong>{copy.caretakerCardboard}</strong><b>{copy.caretakerCardboardQty}</b></div>
          </div>
          <div className="caretaker-fields">
            <div><small>{copy.caretakerWhere}</small><strong>{copy.caretakerWhereValue}</strong></div>
            <div><small>{copy.caretakerHold}</small><strong>{copy.caretakerHoldValue}</strong></div>
          </div>
          <div className="deadline-note"><Clock3 size={14} /><span>{copy.caretakerDeadline}</span></div>
          <button className="primary-button full caretaker-send" type="button" onClick={() => { setConfirmed(true); setRoute("B"); setStep("briefing"); }}><BadgeCheck size={17} /> {copy.caretakerSend}</button>
        </div>
      </div>
    );
  }

  if (step === "routes") {
    return (
      <div className="phone-view" ref={viewRef}>
        <div className="mobile-header compact">
          <button className="icon-button" type="button" onClick={() => setStep("briefing")} aria-label={copy.back}><ArrowLeft size={18} /></button>
          <div><span>{copy.routesEyebrow}</span><h2>{copy.routesTitle}</h2></div>
        </div>
        <div className="mobile-content route-compare">
          <PhoneRouteMap language={language} selected={effectiveRoute} showB={confirmed} />
          <div className="phone-map-legend">
            <span><i className="legend-usual" />{copy.legendUsual}</span>
            <span><i className="legend-a" />A</span>
            {confirmed && <span><i className="legend-b" />B</span>}
          </div>
          <div className="stop-key">{Object.entries(stopLabels[language]).map(([id, stop]) => <span key={id}><b>{stop.code}</b>{stop.name}</span>)}</div>

          <RouteOption
            id="A" copy={copy} active={effectiveRoute === "A"} onSelect={() => setRoute("A")}
            title={copy.routeA} stops={copy.routeAStops} times={copy.routeATimes} trade={copy.routeATrade}
            km="5.1" load={LOAD.routeA}
          />
          {confirmed ? (
            <RouteOption
              id="B" copy={copy} active={effectiveRoute === "B"} onSelect={() => setRoute("B")}
              title={copy.routeB} stops={copy.routeBStops} times={copy.routeBTimes} trade={copy.routeBTrade}
              km="6.9" load={LOAD.routeB}
            />
          ) : (
            <div className="route-option locked"><Lock size={14} /><span><strong>{copy.routeB}</strong><small>{copy.routeBLocked}</small></span></div>
          )}
          <button className="primary-button full" type="button" onClick={() => setStep("plan")}>{copy.planThis} <ArrowRight size={16} /></button>
        </div>
      </div>
    );
  }

  if (step === "plan") {
    return (
      <div className="phone-view" ref={viewRef}>
        <div className="mobile-header compact">
          <button className="icon-button" type="button" onClick={() => setStep("routes")} aria-label={copy.back}><ArrowLeft size={18} /></button>
          <div><span>{copy.planEyebrow} · {effectiveRoute === "A" ? copy.routeA : copy.routeB}</span><h2>{copy.planTitle}</h2></div>
        </div>
        <div className="mobile-content plan-content">
          <LoadBar label={copy.cartLoad} load={load} copy={copy} />

          {effectiveRoute === "B" ? (
            <article className="plan-card share-card">
              <h3><UserPlus size={15} /> {copy.shareTitle}</h3>
              {helper === "none" ? (
                <>
                  <p>{copy.shareBody}</p>
                  <button type="button" className="share-option" onClick={() => setHelper("luis")}><span className="avatar">L</span><span><strong>{copy.shareLuis}</strong><small>{copy.shareLuisMeta}</small></span></button>
                  <button type="button" className="share-option" onClick={() => setHelper("association")}><span className="avatar org"><Users size={13} /></span><span><strong>{copy.shareAssociation}</strong><small>{copy.shareAssociationMeta}</small></span></button>
                </>
              ) : (
                <>
                  <div className="share-done"><Check size={14} /><span>{helper === "luis" ? copy.shareLuisDone : copy.shareAssociationDone}</span><button type="button" onClick={() => setHelper("none")}>{copy.shareUndo}</button></div>
                  <div className="private-note small"><Lock size={12} /><span>{copy.sharedOnly}</span></div>
                </>
              )}
            </article>
          ) : (
            <article className="plan-card">
              <h3><Inbox size={15} /> {copy.officeLeft}</h3>
              {confirmed ? (
                offered
                  ? <div className="share-done"><Check size={14} /><span>{copy.officeOffered}</span></div>
                  : <><p>{copy.officeLeftBody}</p><button type="button" className="secondary-button full" onClick={() => setOffered(true)}><UserPlus size={15} /> {copy.officeOffer}</button></>
              ) : <p>{copy.officePending}</p>}
            </article>
          )}

          <article className="plan-card">
            <h3><Package size={15} /> {copy.packTitle}</h3>
            <p>{effectiveRoute === "B" ? copy.packB : copy.packA}</p>
          </article>

          <article className="plan-card destination-card">
            <h3>{effectiveRoute === "B" ? <Store size={15} /> : <Warehouse size={15} />} {copy.destTitle}</h3>
            {effectiveRoute === "B" ? (
              <ul>
                <li><strong>{copy.bodegaName}</strong></li>
                <li><Check size={12} /> {copy.bodegaAccepts}</li>
                <li><Check size={12} /> {copy.bodegaHours}</li>
                <li><Check size={12} /> {copy.bodegaPrice}<small>{copy.bodegaPriceSource}</small></li>
              </ul>
            ) : (
              <ul>
                <li><strong>{copy.ecaName}</strong></li>
                <li><Check size={12} /> {copy.ecaRecord}</li>
                <li><Check size={12} /> {copy.ecaArrive}</li>
                <li className="caution"><CircleAlert size={12} /> {copy.ecaStatus}</li>
              </ul>
            )}
          </article>

          <article className="plan-summary">
            <h3>{copy.summaryTitle}</h3>
            <div><small>{copy.summaryFirst}</small><strong>{copy.summaryFirstValue}</strong></div>
            <div><small>{copy.summarySpace}</small><strong>{effectiveRoute === "B" ? copy.summarySpaceB : copy.summarySpaceA}</strong></div>
            <div><small>{copy.summaryTo}</small><strong>{effectiveRoute === "A" ? copy.summaryToA : helper === "none" ? copy.summaryToBPending : helper === "luis" ? copy.summaryToBLuis : copy.summaryToBAssociation}</strong></div>
          </article>

          <button className="primary-button full" type="button" disabled={!canLeave} onClick={() => setStep("departed")}>{canLeave ? copy.leave : copy.needHelper} {canLeave && <ArrowRight size={16} />}</button>
        </div>
      </div>
    );
  }

  if (step === "departed") {
    return (
      <div className="phone-view" ref={viewRef}>
        <div className="mobile-header"><div><span>{copy.tuesday}</span><h2>{copy.departedTitle}</h2></div><span className="status-pill success">7:15</span></div>
        <div className="mobile-content submitted-content">
          <div className="success-mark"><Check size={26} /></div>
          <p>{copy.departedBody}</p>
          <div className="empty-update"><Inbox size={17} /><span>{copy.departedInbox}</span></div>
          <button className="text-button full" type="button" onClick={() => setStep("briefing")}>{copy.departedAgain}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="phone-view" ref={viewRef}>
      <div className="mobile-header"><div><span>{copy.tuesday}</span><h2>{copy.greeting}</h2></div></div>
      <div className="time-bar">
        <span>{confirmed ? copy.timeUpdated : copy.timePrepared}</span>
        <span>{copy.timeLeave}</span>
        <span className={confirmed ? "ok" : "wait"}>{confirmed ? copy.timeHold : copy.timeWaiting}</span>
      </div>
      <div className="mobile-content briefing-content">
        <article className="usual-card">
          <SourceChip kind="usual" copy={copy} />
          <div className="card-heading"><div><h3>{copy.usualTitle}</h3><span>{copy.usualMeta}</span></div></div>
          <div className="mini-route">
            <span>H</span><i></i><span className="struck">R</span><i></i><span className="warn">C</span><i></i><span>V</span><i></i><span className="eca-node">E</span>
          </div>
          <p className="conflict"><CircleAlert size={13} /> {copy.usualConflict}</p>
        </article>

        <h3 className="section-label">{copy.changedTitle}</h3>
        <p className="section-hint">{copy.changedHint}</p>

        <article className="change-card">
          <SourceChip kind="ai" copy={copy} />
          <h4>{copy.restaurantTitle} <b>R</b></h4>
          <p>{copy.restaurantBody}</p>
          <small>{copy.restaurantBasis}</small>
          <div className="effect skip"><Ban size={13} /> {copy.restaurantEffect}</div>
        </article>

        <article className="change-card">
          <SourceChip kind="city" copy={copy} />
          <h4>{copy.truckTitle} <b>C</b></h4>
          <p>{copy.truckBody}</p>
          <small>{copy.truckIssued}</small>
          <div className="effect time"><Clock3 size={13} /> {copy.truckEffect}</div>
        </article>

        <article className="change-card">
          <SourceChip kind="community" copy={copy} />
          <h4>{copy.residentialTitle} <b>V</b></h4>
          <p>{copy.residentialBody}</p>
          <small>{copy.residentialIssued}</small>
          <div className="effect time"><Clock3 size={13} /> {copy.residentialEffect}</div>
        </article>

        <article className={"change-card office" + (confirmed ? " is-confirmed" : "")}>
          <SourceChip kind="ai" copy={copy} />
          <h4>{copy.officeTitle} <b>O</b></h4>
          <p>{copy.officeEstimate}</p>
          <small>{copy.officeBasis}</small>
          {confirmed ? (
            <div className="confirmed-message">
              <SourceChip kind="confirmed" copy={copy} />
              <p>{copy.officeConfirmed}</p>
              <small>{copy.officeConfirmedBy}</small>
              <div className="effect ok"><BadgeCheck size={13} /> {copy.officeEffect}</div>
            </div>
          ) : (
            <>
              <div className="effect pending"><Clock3 size={13} /> {copy.officePending}</div>
              <button className="demo-link" type="button" onClick={() => setStep("caretaker")}>{copy.demoCaretaker} <ArrowRight size={12} /></button>
            </>
          )}
        </article>
        {confirmed && <p className="two-messages">{copy.twoMessages}</p>}

        <button className="primary-button full" type="button" onClick={() => setStep("routes")}>{copy.compare} <ArrowRight size={16} /></button>
        <button className="text-button full" type="button" onClick={onReport}><Upload size={15} /> {copy.reportIssue}</button>
        <p className="demo-data-note">{copy.demoData}</p>
      </div>
    </div>
  );
}

function RouteOption({ id, copy, active, onSelect, title, stops, times, trade, km, load }: { id: RouteChoice; copy: Copy; active: boolean; onSelect: () => void; title: string; stops: string; times: string; trade: string; km: string; load: number }) {
  const over = load > CART_CAPACITY_KG;
  return (
    <button type="button" className={"route-option route-" + id + (active ? " active" : "")} onClick={onSelect} aria-pressed={active}>
      <div className="route-option-head"><strong>{title}</strong><span className="pick">{active ? <><Check size={12} /> {copy.chosen}</> : copy.choose}</span></div>
      <small>{stops}</small>
      <div className="route-metrics">
        <span><Clock3 size={11} /> {times}</span>
        <span>{km} {copy.distance}</span>
        <span className={over ? "over" : ""}>{copy.cart} {load}/{CART_CAPACITY_KG} kg{over ? ` · +${load - CART_CAPACITY_KG} ${copy.overCapacity}` : ""}</span>
      </div>
      <p>{trade}</p>
    </button>
  );
}

function LoadBar({ label, load, copy }: { label: string; load: number; copy: Copy }) {
  const over = load > CART_CAPACITY_KG;
  const width = Math.min(100, (load / CART_CAPACITY_KG) * 100);
  return (
    <div className={"load-bar" + (over ? " over" : "")}>
      <div><small>{label}</small><strong>{load} / {CART_CAPACITY_KG} kg{over ? ` · +${load - CART_CAPACITY_KG} ${copy.overCapacity}` : ""}</strong></div>
      <span><i style={{ width: width + "%" }} /></span>
    </div>
  );
}

type PointsData = { features: Array<{ properties: { id: string }; geometry: { coordinates: [number, number] } }> };
type PathsData = Record<string, { coordinates: [number, number][] }>;

function PhoneRouteMap({ language, selected, showB }: { language: Language; selected: RouteChoice; showB: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LeafletLayerGroup | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const [data, setData] = useState<{ points: PointsData; paths: PathsData } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/data/points.geojson").then((response) => response.json()),
      fetch("/data/pairwise_paths.json").then((response) => response.json()),
    ]).then(([points, paths]) => setData({ points: points as PointsData, paths: paths as PathsData })).catch(() => setData(null));
  }, []);

  const pointIndex = useMemo(() => {
    const index = new Map<string, [number, number]>();
    data?.points.features.forEach((feature) => index.set(feature.properties.id, [feature.geometry.coordinates[1], feature.geometry.coordinates[0]]));
    return index;
  }, [data]);

  useEffect(() => {
    if (!data || !containerRef.current) return;
    let cancelled = false;
    let map: LeafletMap | null = null;
    (async () => {
      const leaflet = await import("leaflet");
      if (cancelled || !containerRef.current) return;
      leafletRef.current = leaflet;
      map = leaflet.map(containerRef.current, { zoomControl: false, attributionControl: true, center: [4.61, -74.087], zoom: 14 });
      mapRef.current = map;
      leaflet.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(map);
      layerRef.current = leaflet.layerGroup().addTo(map);
      const all = Array.from(pointIndex.values());
      map.fitBounds(leaflet.latLngBounds(all), { padding: [18, 18], animate: false });
      window.requestAnimationFrame(() => map?.invalidateSize(false));
      setReady(true);
    })();
    return () => {
      cancelled = true;
      setReady(false);
      map?.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, [data, pointIndex]);

  useEffect(() => {
    const leaflet = leafletRef.current;
    const layer = layerRef.current;
    if (!ready || !leaflet || !layer || !data) return;
    layer.clearLayers();

    const path = (order: string[]) => {
      const result: [number, number][] = [];
      order.slice(0, -1).forEach((from, index) => {
        const segment = data.paths[from + ">" + order[index + 1]]?.coordinates ?? [];
        result.push(...(index === 0 ? segment : segment.slice(1)).map(([lon, lat]) => [lat, lon] as [number, number]));
      });
      return result;
    };

    leaflet.polyline(path(ROUTES.usual), { color: ROUTE_STYLE.usual.color, weight: 3, opacity: 0.85, dashArray: ROUTE_STYLE.usual.dash, interactive: false }).addTo(layer);
    // The chosen route is drawn thick underneath; the other one sits on top as a thin dashed line,
    // so shared streets stay readable for both options.
    const draw = (id: RouteChoice) => {
      const isActive = selected === id;
      const coords = path(ROUTES[id]);
      if (isActive) leaflet.polyline(coords, { color: "#ffffff", weight: 9, opacity: 0.9, interactive: false }).addTo(layer);
      leaflet.polyline(coords, { color: ROUTE_STYLE[id].color, weight: isActive ? 6 : 2.5, opacity: 1, dashArray: isActive ? undefined : "5 5", interactive: false }).addTo(layer);
    };
    const order: RouteChoice[] = showB ? (selected === "A" ? ["A", "B"] : ["B", "A"]) : ["A"];
    order.forEach(draw);

    const visible = new Set([...ROUTES.usual, ...ROUTES.A, ...(showB ? ROUTES.B : [])]);
    visible.forEach((id) => {
      const position = pointIndex.get(id);
      if (!position) return;
      const stop = stopLabels[language][id];
      const kind = id === "A" ? "closed" : id === "T" || id === "E" ? "destination" : id === "S" ? "home" : "stop";
      const icon = leaflet.divIcon({ className: "route-stop-icon", html: `<span class="phone-stop ${kind}">${stop.code}</span>`, iconSize: [20, 20], iconAnchor: [10, 10] });
      leaflet.marker(position, { icon, title: stop.name }).bindTooltip(stop.name, { direction: "top", offset: [0, -9] }).addTo(layer);
    });
  }, [ready, data, selected, showB, language, pointIndex]);

  return <div className="phone-map" ref={containerRef} aria-label="Route comparison map" />;
}
