/**
 * Vocabolario semplice (italiano per principianti) usato da InfoTip e dalla modale Guida.
 * Ogni voce spiega un concetto in 1-2 frasi chiare senza gergo tecnico.
 */
export const GLOSSARY = {
  lista_materiali:
    "È l'elenco di tutti i pezzi che servono per costruire un prodotto finito (es. 1 orologio base + 1 scatola + 1 card + 1 etichetta). Quando avvii un ordine, RetroAvia OS li scala da solo dal magazzino.",
  pezzi_pronti:
    "Quanti ordini di quel prodotto puoi preparare oggi con i materiali che hai già in casa, senza comprare nulla. Ti evidenzia subito il pezzo che sta finendo per primo.",
  codice_articolo:
    "Una sigla breve che inventi tu per riconoscere velocemente un prodotto o un pezzo (es. CAS-F91W oppure KIT-CARD). Puoi lasciarla vuota se preferisci.",
  salvadanai:
    "Il metodo automatico per dividere il guadagno netto del mese in 3 parti: soldi da tenere per ricomprare materiali, soldi per nuove idee/prove e soldi che restano a te.",
  dac7:
    "È una regola europea sulle piattaforme di vendita tra privati (eBay, Wallapop, Subito, ecc.). Se in un anno solare superi 30 cessioni oppure 2.000 € su UNA singola piattaforma, quella piattaforma invia il riepilogo all'Agenzia delle Entrate. È un controllo informativo, non significa automaticamente che devi aprire P.IVA, ma ti aiuta a restare trasparente.",
  soglia_annua:
    "Riferimento prudenziale di 5.000 € lordi all'anno per attività puramente occasionale tra privati in Italia. Nota bene: ciò che conta davvero per la legge non è solo la cifra ma la non-abitualità (niente organizzazione da negozio, niente pubblicità a pagamento). In caso di dubbi vicino alla soglia, chiedi sempre un parere a un commercialista.",
  cessione_occasionale:
    "Scambio o vendita saltuaria tra privati senza Partita IVA: non è un'attività commerciale abituale, quindi non si emette fattura con IVA ma una semplice ricevuta privata tra le parti.",
  margine_netto:
    "Quello che ti resta davvero in tasca dopo aver tolto costo dei materiali, scatola/stampa 3D, spedizione pagata da te e commissioni della piattaforma.",
  hook:
    "Sono i primi 3 secondi di un video: la frase, il suono o l'inquadratura che blocca lo scroll e fa venire voglia di guardare fino in fondo.",
  watch_time:
    "Il tempo medio in cui le persone restano a guardare il tuo video. Più si avvicina alla durata totale (o la supera grazie al loop), più Instagram e TikTok lo mostrano a nuove persone.",
  save_share:
    "Salvataggi e condivisioni valgono molto più dei semplici 'mi piace': indicano all'algoritmo che il contenuto è utile o sorprendente e merita di essere spinto.",
  cta:
    "L'invito finale che fai a chi guarda (es. 'Scrivi quale preferisci nei commenti', 'Salva per rivederlo', oppure 'Scrivimi in DM').",
  punteggio_video:
    "Un voto da 0 a 100 calcolato in automatico sui tuoi numeri (primi 3 secondi, durata vista, condivisioni, salvataggi, commenti e messaggi ricevuti) per capire subito cosa replicare.",
  traffico_sito:
    "Quante pagine sono state aperte sul tuo sito pubblico RetroAvia e da quante visite diverse provengono (statistiche anonime senza cookie).",
  provenienze:
    "Da quale app o sito arrivano i visitatori (es. Instagram, Pinterest, ricerca Google o apertura diretta del link).",
  click_link:
    "Quante volte i visitatori del sito hanno cliccato verso i tuoi canali ufficiali, il configuratore o il gioco.",
  cestino:
    "Nulla viene cancellato per sempre al primo clic: tutto finisce qui e puoi ripristinarlo in qualsiasi momento.",
  annulla:
    "Dopo ogni azione importante compare il pulsante 'Annulla' (anche nello Storico Modifiche) per tornare indietro in 1 clic senza perdere nulla.",
  bridge_gemini:
    "Un ponte veloce con il tuo abbonamento Gemini Pro: clicchi 'Copia', l'app prepara un testo con tutti i tuoi dati reali aggiornati, lo incolli su Gemini Pro e poi puoi reimportare la risposta qui dentro.",
  tracking:
    "Il codice di tracciamento del pacco. Incollandolo qui RetroAvia OS riconosce da solo il corriere (Poste, InPost, BRT, GLS, DHL, UPS, AliExpress) e crea il link diretto per controllarlo.",
  commissione:
    "La percentuale o quota fissa che trattiene la piattaforma (es. eBay o Ko-fi) su ogni cessione conclusa.",
  stima_mese:
    "Una previsione semplice di quanto potresti chiudere a fine mese mantenendo il ritmo registrato finora.",
  stampa_3d:
    "Calcola automaticamente quanto costa una stampa sulla tua Bambu Lab A1 sommando elettricità (watt × tempo) e grammi di filamento PLA.",
  follow_up:
    "Un promemoria che compare 5 giorni dopo la consegna di un ordine per ricordare di chiedere una recensione gentile o una foto del pezzo.",
  banco_live:
    "Il riquadro pubblico 'Sul banco ora' visibile su retroavia.github.io/RetroAvia/. Puoi aggiornarlo con 1 clic quando lavori a un ordine.",
  anti_qr:
    "Regola pratica verificata su TikTok: non mostrare in primo piano il QR code della card o dell'etichetta nei video TikTok, altrimenti l'algoritmo può bloccarne la diffusione.",
  ctrl_k:
    "Scorciatoia rapida da tastiera: premi Ctrl+K (o ⌘+K su Mac) ovunque ti trovi per registrare in 2 secondi una vendita, una spesa, un'idea video o cercare una pagina.",
} as const

export type GlossaryKey = keyof typeof GLOSSARY

export interface GlossaryEntry {
  key: GlossaryKey
  title: string
  category: "Base" | "Legale (Zero P.IVA)" | "Magazzino & Soldi" | "Video & Sito"
  text: string
}

export const GLOSSARY_LIST: GlossaryEntry[] = [
  { key: "ctrl_k", title: "Ricerca & Azioni Rapide (Ctrl+K)", category: "Base", text: GLOSSARY.ctrl_k },
  { key: "cestino", title: "Cestino di sicurezza", category: "Base", text: GLOSSARY.cestino },
  { key: "annulla", title: "Annulla in 1 clic", category: "Base", text: GLOSSARY.annulla },
  { key: "bridge_gemini", title: "Ponte con Gemini Pro", category: "Base", text: GLOSSARY.bridge_gemini },
  { key: "banco_live", title: "Banco Live pubblico", category: "Base", text: GLOSSARY.banco_live },

  { key: "cessione_occasionale", title: "Cessione occasionale tra privati", category: "Legale (Zero P.IVA)", text: GLOSSARY.cessione_occasionale },
  { key: "dac7", title: "Soglie DAC7 (30 cessioni / 2.000 €)", category: "Legale (Zero P.IVA)", text: GLOSSARY.dac7 },
  { key: "soglia_annua", title: "Soglia prudenziale annua (5.000 €)", category: "Legale (Zero P.IVA)", text: GLOSSARY.soglia_annua },

  { key: "lista_materiali", title: "Lista Materiali (ex BOM)", category: "Magazzino & Soldi", text: GLOSSARY.lista_materiali },
  { key: "pezzi_pronti", title: "Pezzi pronti da assemblare", category: "Magazzino & Soldi", text: GLOSSARY.pezzi_pronti },
  { key: "codice_articolo", title: "Codice articolo (ex SKU)", category: "Magazzino & Soldi", text: GLOSSARY.codice_articolo },
  { key: "stampa_3d", title: "Costo stampa 3D (Bambu A1)", category: "Magazzino & Soldi", text: GLOSSARY.stampa_3d },
  { key: "commissione", title: "Commissione piattaforma", category: "Magazzino & Soldi", text: GLOSSARY.commissione },
  { key: "margine_netto", title: "Guadagno netto reale", category: "Magazzino & Soldi", text: GLOSSARY.margine_netto },
  { key: "salvadanai", title: "I 3 Salvadanai automatici", category: "Magazzino & Soldi", text: GLOSSARY.salvadanai },
  { key: "stima_mese", title: "Previsione fine mese", category: "Magazzino & Soldi", text: GLOSSARY.stima_mese },
  { key: "tracking", title: "Codice pacco (Tracking)", category: "Magazzino & Soldi", text: GLOSSARY.tracking },
  { key: "follow_up", title: "Promemoria dopo consegna", category: "Magazzino & Soldi", text: GLOSSARY.follow_up },

  { key: "hook", title: "Primi 3 secondi (Hook)", category: "Video & Sito", text: GLOSSARY.hook },
  { key: "watch_time", title: "Tempo medio guardato", category: "Video & Sito", text: GLOSSARY.watch_time },
  { key: "save_share", title: "Salvataggi e condivisioni", category: "Video & Sito", text: GLOSSARY.save_share },
  { key: "cta", title: "Invito finale (CTA)", category: "Video & Sito", text: GLOSSARY.cta },
  { key: "punteggio_video", title: "Punteggio Video (0–100)", category: "Video & Sito", text: GLOSSARY.punteggio_video },
  { key: "anti_qr", title: "Avviso QR su TikTok", category: "Video & Sito", text: GLOSSARY.anti_qr },
  { key: "traffico_sito", title: "Visite del sito", category: "Video & Sito", text: GLOSSARY.traffico_sito },
  { key: "provenienze", title: "Da dove arrivano i visitatori", category: "Video & Sito", text: GLOSSARY.provenienze },
  { key: "click_link", title: "Click sui tuoi link", category: "Video & Sito", text: GLOSSARY.click_link },
]
