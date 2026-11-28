/**
 * Sequential Live Studio Recitation: Inderes Market Review for Koodimylly Plc (KOODI)
 *
 * Koodimylly, its merger partner Datapaja, its product Mylly EAM and its peers are all made up,
 * as are every figure below; the review is not about any real company.
 *
 * Recites all 10 chapters of the Inderes equity research & IT services market review
 * for the made-up Koodimylly Plc sequentially with:
 *  - Full English (EN) and Finnish (FI) scripts automatically matched to active language
 *  - Synchronized presenter facial expressions & subtle studio gestures
 *  - Live chapter progress updates for the Inderes Broadcast HUD & chat transcript
 */
import { EXPRESSION_CUE_MAP } from "./strata_client.js?v=cues4";

function cue(tag) {
  const hit = EXPRESSION_CUE_MAP[tag];
  return hit ? { tag, ...hit } : null;
}

function makeChapter(id, titleEn, titleFi, tickerTag, lingerMood, postGesture, beatsEn, beatsFi) {
  const toBeats = (arr) => arr.map(([text, tags = []]) => ({
    text,
    cues: tags.map(cue).filter(Boolean),
  }));
  return {
    id,
    titleEn,
    titleFi,
    tickerTag,
    lingerMood,
    postGesture: postGesture || null,
    en: toBeats(beatsEn),
    fi: toBeats(beatsFi),
  };
}

export const MARKET_REVIEW_CHAPTERS = [
  makeChapter(
    "summary",
    "1/10 · Executive Summary & Stance",
    "1/10 · Yhteenveto & Suositus",
    "KOODI €1.20 · REDUCE · TP €1.05",
    "focus",
    "nodYes",
    [
      ["Welcome to the Inderes Market Review for Koodimylly Plc, listed on Nasdaq First North Growth Market Finland.", ["soft_smile", "nod"]],
      ["Inderes currently views Koodimylly primarily as a multi-year turnaround case, maintaining a cautious Reduce recommendation with a target price of one point zero five euros against a share price around one point two zero euros.", ["focus", "ahem"]],
      ["The company is executing a deep strategic transformation away from traditional custom software coding amid persistent Nordic IT services headwinds and structural AI disruption.", ["thinking"]],
    ],
    [
      ["Tervetuloa Inderesin markkinakatsaukseen Koodimylly Oyj:stä, joka on listattu Nasdaq First North Growth Market Finland -markkinapaikalle.", ["soft_smile", "nod"]],
      ["Inderes näkee Koodimyllyn tällä hetkellä ensisijaisesti monivuotisena käänneyhtiönä ja säilyttää varovaisen vähennä-suosituksen yksi pilkku nolla viisi euron tavoitehinnalla osakekurssin liikkuessa noin yhdessä pilkku kahdessakymmenessä eurossa.", ["focus", "ahem"]],
      ["Yhtiö toteuttaa syvää strategista transformaatiota pois perinteisestä räätälöidystä ohjelmistokehityksestä haastavassa pohjoismaisessa IT-palvelumarkkinassa ja tekoälymurroksessa.", ["thinking"]],
    ]
  ),
  makeChapter(
    "heritage",
    "2/10 · Business Model & Datapaja Merger",
    "2/10 · Liiketoimintamalli & Datapaja-fuusio",
    "KOODI · SAP · DATA & AI · EAM",
    "neutral",
    "nodYes",
    [
      ["Koodimylly's current operational foundation was shaped by its merger with Datapaja, which expanded the company beyond pure software engineering into SAP enterprise systems, integrations, and data platforms.", ["focus", "nod"]],
      ["Its offering spans digital design, custom software, SAP consulting, data and artificial intelligence solutions, and proprietary software products such as Mylly EAM.", ["curious"]],
      ["Geographically, management has refocused squarely on the Nordics — with Finland as the core market — while winding down a loss-making unit in Germany to sharpen focus and curb losses.", ["nod"]],
    ],
    [
      ["Koodimyllyn nykyinen rakenne pohjautuu Datapaja-fuusioon, joka laajensi yhtiön tarjoomaa perinteisestä ohjelmistokehityksestä kohti SAP-toiminnanohjausjärjestelmiä, integraatioita ja dataratkaisuja.", ["focus", "nod"]],
      ["Palvelutarjooma kattaa digitaalisen muotoilun, räätälöidyn ohjelmistokehityksen, SAP-konsultoinnin, data- ja tekoälyratkaisut sekä oman Mylly EAM -tuoteliiketoiminnan.", ["curious"]],
      ["Maantieteellisesti johto on keskittänyt fokuksen selkeästi Pohjoismaihin ja erityisesti Suomeen ajaen samalla alas tappiollisen Saksan-yksikön kannattavuuden turvaamiseksi.", ["nod"]],
    ]
  ),
  makeChapter(
    "market",
    "3/10 · Finnish IT Services Market",
    "3/10 · Kotimainen IT-palvelumarkkina",
    "IT SERVICES · CHOPPY DEMAND",
    "thinking",
    "sigh",
    [
      ["Turning to the broader IT services market, Inderes characterizes domestic demand as persistently sluggish and increasingly bifurcated.", ["thinking"]],
      ["Private-sector industrial customers have continued to tighten IT budgets and postpone large digital and ERP investment decisions amid macroeconomic uncertainty.", ["skeptical", "sigh"]],
      ["Procurement processes have grown highly competitive, creating sustained hourly-rate pricing pressure across fragmented consulting segments.", ["focus"]],
    ],
    [
      ["Katsottaessa laajempaa IT-palvelumarkkinaa Inderes luonnehtii kotimaista kysyntää edelleen vaisuksi ja voimakkaasti kahtiajakautuneeksi.", ["thinking"]],
      ["Yksityisen sektorin teollisuusasiakkaat ovat jatkaneet IT-budjettien kiristämistä ja lykänneet suuria digitalisaatio- ja ERP-investointipäätöksiä makrotalouden epävarmuuden vuoksi.", ["skeptical", "sigh"]],
      ["Hankkeiden kilpailutus on kiristynyt merkittävästi, mikä ylläpitää tuntuvaa tuntihintapainetta pirstaleisella konsulttimarkkinalla.", ["focus"]],
    ]
  ),
  makeChapter(
    "ai_shift",
    "4/10 · AI Disruption in Software Coding",
    "4/10 · Tekoälymurros Koodauksessa",
    "GEN-AI · SHIFT TO DATA & SAP",
    "curious",
    "nodYes",
    [
      ["Beyond cyclical weakness, generative AI is structurally reshaping traditional time-and-materials software development.", ["curious"]],
      ["Automated coding tools are compressing billable hours in standard software builds, forcing Nordic IT consultancies to move rapidly up the value chain.", ["thinking", "nod"]],
      ["Inderes notes that while Koodimylly has credible roots in SAP and design, it must keep investing and winning commercially in Data, AI solutions, and Microsoft ecosystems to rebuild durable differentiation.", ["focus"]],
    ],
    [
      ["Suhdanneheikkouden lisäksi generatiivinen tekoäly murtaa rakenteellisesti perinteistä tuntiveloitteista ohjelmistokehitystä.", ["curious"]],
      ["Koodauksen automatisoituminen painaa perustekemisen laskutettavia tunteja, mikä pakottaa pohjoismaiset IT-talot siirtymään nopeasti arvoketjussa ylöspäin.", ["thinking", "nod"]],
      ["Inderes korostaa, että vaikka Koodimyllyllä on vahvaa osaamista SAP:issa ja muotoilussa, sen on jatkettava investointeja ja kaupallista läpimurtoa data-, tekoäly- ja Microsoft-ekosysteemeissä.", ["focus"]],
    ]
  ),
  makeChapter(
    "peers",
    "5/10 · Competitive Landscape & Peers",
    "5/10 · Kilpailukenttä & Verrokit",
    "PEERS · PILVITALO · BITTIPAJA · KOODIRANTA",
    "focus",
    "throatClear",
    [
      ["Inderes divides Koodimylly's competitive landscape into two primary tiers: large global IT generalists, and domestic digital peers including Pilvitalo, Bittipaja, Koodiranta, Datakallio, and Verkkoverstas.", ["focus", "ahem"]],
      ["Performance across listed peers has diverged sharply. Pilvitalo generated one hundred eighty million euros in twenty twenty-five with resilient recurring contracts, while Bittipaja reached one hundred fifty-five million euros and is projected near one hundred seventy million in twenty twenty-six.", ["nod"]],
      ["By contrast, consulting-heavy peers like Koodiranta and Koodimylly have faced steeper top-line contractions, underlining how critical recurring services and public or defense exposure have been during this downturn.", ["skeptical"]],
    ],
    [
      ["Inderes jakaa Koodimyllyn kilpailukentän kahteen pääryhmään: suuriin kansainvälisiin IT-generalisteihin sekä kotimaisiin digitalisaatiotaloihin, kuten Pilvitalo, Bittipaja, Koodiranta, Datakallio ja Verkkoverstas.", ["focus", "ahem"]],
      ["Pörssiverrokkien kehitys on eriytynyt jyrkästi. Pilvitalo ylsi vuonna 2025 sataankahdeksaankymmeneen miljoonaan euroon vahvojen jatkuvien palveluiden ansiosta, ja Bittipaja saavutti sadan viidenkymmenenviiden miljoonan liikevaihdon ennusteiden noustessa kohti sataaseitsemääkymmentä miljoonaa.", ["nod"]],
      ["Sen sijaan konsultointipainotteisemmat Koodiranta ja Koodimylly ovat kärsineet jyrkemmästä liikevaihdon laskusta, mikä korostaa jatkuvien sopimusten ja julkisen sektorin painoarvoa laskusuhdanteessa.", ["skeptical"]],
    ]
  ),
  makeChapter(
    "revenue",
    "6/10 · Revenue Trajectory & Pipeline",
    "6/10 · Liikevaihto & Kysyntäputki",
    "FY25 €58.4M (-16%) · 26E ~€52M",
    "skeptical",
    "shakeNo",
    [
      ["Looking closely at top-line figures, Koodimylly's full-year twenty twenty-five revenue totaled fifty-eight point four million euros, representing an organic decline of roughly sixteen point two percent.", ["skeptical"]],
      ["Downward pressure continued into twenty twenty-six, with nine-month revenue falling twelve point eight percent year-on-year to thirty-eight point seven million euros, pointing toward roughly fifty-two million euros for the full year.", ["shake"]],
      ["While management has pointed to occasional green shoots in sales activity, Inderes stresses that pipeline wins have been slow to translate into actual revenue stabilization.", ["thinking"]],
    ],
    [
      ["Tarkasteltaessa liikevaihtoa Koodimyllyn vuoden 2025 liikevaihto oli viisikymmentäkahdeksan pilkku neljä miljoonaa euroa, mikä merkitsi noin kuudentoista pilkku kahden prosentin orgaanista laskua.", ["skeptical"]],
      ["Laskupaine jatkui vuonna 2026: tammi–syyskuun liikevaihto supistui kaksitoista pilkku kahdeksan prosenttia kolmeenkymmeneenkahdeksaan pilkku seitsemään miljoonaan euroon, ja koko vuoden ennuste liikkuu noin viidenkymmenenkahden miljoonan euron tuntumassa.", ["shake"]],
      ["Vaikka myyntiputkessa on ajoittain näkynyt yksittäisiä valopilkkuja, Inderes muistuttaa, että myyntionnistumiset ovat kääntyneet varsinaiseksi liikevaihdon vakautumiseksi tuskallisen hitaasti.", ["thinking"]],
    ]
  ),
  makeChapter(
    "profitability",
    "7/10 · Profitability & Cost Efficiency",
    "7/10 · Kannattavuus & Tehostaminen",
    "9M26 ADJ. EBITA -€0.3M",
    "skeptical",
    "sigh",
    [
      ["Inderes describes Koodimylly's profitability turnaround as painfully slow.", ["skeptical", "sigh"]],
      ["Despite repeated cost-efficiency programs, headcount reductions, and change negotiations, savings have struggled to keep pace with rapid revenue contraction and utilization gaps in SAP and software units.", ["thinking"]],
      ["As a result, adjusted EBITA hovered close to breakeven at minus zero point three million euros across the first nine months of twenty twenty-six, leaving earnings momentum fragile until billable utilization recovers.", ["focus"]],
    ],
    [
      ["Inderes kuvaa Koodimyllyn kannattavuuskäännettä tuskallisen hitaaksi.", ["skeptical", "sigh"]],
      ["Toistuvista tehostamisohjelmista, henkilöstön sopeutuksista ja muutosneuvotteluista huolimatta kustannussäästöt ovat jääneet nopean liikevaihdon laskun ja SAP- sekä ohjelmistoyksiköiden käyttöastevajeiden jalkoihin.", ["thinking"]],
      ["Tämän seurauksena oikaistu EBITA pyöri lähellä nollaa miinus nolla pilkku kolmessa miljoonassa eurossa vuoden 2026 ensimmäisen yhdeksän kuukauden aikana, ja tuloskäänne vaatii laskutusasteiden selvää elpymistä.", ["focus"]],
    ]
  ),
  makeChapter(
    "balance_sheet",
    "8/10 · Balance Sheet & Solvency",
    "8/10 · Tase & Rahoitusasema",
    "BALANCE SHEET · SOUND RUNWAY",
    "soft_smile",
    "nodYes",
    [
      ["On a more constructive note, Inderes highlights that Koodimylly's balance sheet remains relatively sound despite weak operating earnings.", ["soft_smile", "nod"]],
      ["A healthy equity ratio and manageable net debt excluding IFRS sixteen lease liabilities give management financial breathing room to execute its multi-year restructuring without acute solvency stress.", ["nod"]],
      ["The main balance sheet watchpoint remains historical goodwill, which could face non-cash impairment risk if profitability recovery slips further into the future.", ["thinking"]],
    ],
    [
      ["Positiivisempana puolena Inderes nostaa esiin, että Koodimyllyn tase on säilynyt suhteellisen vahvana heikosta operatiivisesta tuloksesta huolimatta.", ["soft_smile", "nod"]],
      ["Vakaa omavaraisuusaste ja hallittavissa oleva nettovelka ilman IFRS 16 -vuokrasopimusvelkoja antavat johdolle työrauhaa käännestrategian läpivientiin ilman välitöntä rahoituskriisiriskiä.", ["nod"]],
      ["Taseen keskeisin tarkkailukohde on aiemmista yritysostoista kertynyt liikearvo, johon liittyy kirjanpidollinen alaskirjausriski, mikäli tuloskäänne pitkittyy edelleen.", ["thinking"]],
    ]
  ),
  makeChapter(
    "targets",
    "9/10 · 2026–2027 Strategy Targets & Risks",
    "9/10 · Strategiatavoitteet & Riskit",
    "2027 TARGETS · 10% GROWTH / 10% MARGIN",
    "thinking",
    "throatClear",
    [
      ["Under its refreshed strategy period, Koodimylly targets a return to ten percent organic revenue growth and a ten percent adjusted margin by the end of twenty twenty-seven.", ["curious", "ahem"]],
      ["Inderes views these targets as ambitious, noting they depend heavily on both a cyclical recovery in Nordic IT demand and tangible commercial proof in AI, data, and SAP services.", ["skeptical"]],
      ["Key downside risks include prolonged customer hesitation, further consultant attrition, pricing erosion from AI-assisted coding, and additional delays in restoring operating leverage.", ["focus"]],
    ],
    [
      ["Päivitetyllä strategiakaudellaan Koodimylly tavoittelee paluuta kymmenen prosentin orgaaniseen kasvuun ja kymmenen prosentin oikaistuun kannattavuusmarginaaliin vuoden 2027 loppuun mennessä.", ["curious", "ahem"]],
      ["Inderes pitää tavoitteita kunnianhimoisina, sillä niiden saavuttaminen edellyttää sekä pohjoismaisen IT-kysynnän elpymistä että konkreettisia kaupallisia näyttöjä tekoäly-, data- ja SAP-palveluissa.", ["skeptical"]],
      ["Keskeisimmät riskit liittyvät asiakkaiden investointihaluttomuuden pitkittymiseen, avainosaajien vaihtuvuuteen, tekoälyavusteisen koodauksen hintapaineeseen sekä tuloskäänteen edelleen viivästymiseen.", ["focus"]],
    ]
  ),
  makeChapter(
    "conclusion",
    "10/10 · Valuation & Analyst Conclusion",
    "10/10 · Arvostus & Yhteenveto",
    "KOODI · REDUCE · TP €1.05",
    "soft_smile",
    "nodYes",
    [
      ["To wrap up valuation and Inderes' investment verdict: near-term earnings multiples remain elevated and offer little support while profitability hovers near zero.", ["focus"]],
      ["Consequently, Inderes maintains a cautious Reduce stance with a one point zero five euro target price, awaiting clear evidence of stabilizing revenue and sustainable margin expansion.", ["nod"]],
      ["Still, the sharp share-price decline reflects heavy market skepticism — meaning that if Koodimylly delivers a credible operational turnaround, the upside asymmetry could eventually become compelling. Thank you for listening to the Inderes Koodimylly Plc market review.", ["soft_smile", "nod"]],
    ],
    [
      ["Lopuksi arvostus ja Inderesin sijoitusnäkemys: lyhyen aikavälin tulospohjaiset arvostuskertoimet pysyvät korkeina eivätkä tarjoa tukea osakkeelle tuloksen liikkuessa nollan tuntumassa.", ["focus"]],
      ["Tästä syystä Inderes pysyy varovaisella vähennä-suosituksella yksi pilkku nolla viisi euron tavoitehinnalla odottaen konkreettisia todisteita liikevaihdon vakautumisesta ja kestävästä tuloskäänteestä.", ["nod"]],
      ["Voimakas kurssilasku heijastaa kuitenkin jo suurta epäluuloa markkinalla — joten onnistuessaan aidossa operatiivisessa käänteessä osakkeen tuotto-riskisuhde voi myöhemmin kääntyä houkuttelevaksi. Kiitos kun kuuntelit Inderesin Koodimylly Oyj -markkinakatsauksen.", ["soft_smile", "nod"]],
    ]
  ),
];

export class MarketReviewController {
  constructor({
    avatar,
    speech,
    getLang,
    onAppendBubble,
    onStatus,
    onChapterChange,
    onStateChange,
  }) {
    this.avatar = avatar;
    this.speech = speech;
    this.getLang = getLang || (() => "en-US");
    this.onAppendBubble = onAppendBubble || (() => null);
    this.onStatus = onStatus || (() => {});
    this.onChapterChange = onChapterChange || (() => {});
    this.onStateChange = onStateChange || (() => {});

    this.active = false;
    this._runId = 0;
    this._chapterIdx = 0;
    this._awaitingSpeechEnd = false;
    this._pauseTimer = null;
    this._fallbackTimer = null;
    this._currentPostGesture = null;
    this._currentLingerMood = "focus";
  }

  start() {
    if (this.active) return;
    this.active = true;
    this._runId += 1;
    this._chapterIdx = 0;
    this._awaitingSpeechEnd = false;
    this._clearTimers();

    this.onStateChange(true);
    this.avatar.setMood("focus");
    const runId = this._runId;
    this._pauseTimer = setTimeout(() => {
      if (this.active && this._runId === runId) {
        this._playNextChapter(runId);
      }
    }, 320);
  }

  stop({ silent = false } = {}) {
    if (!this.active) return;
    this.active = false;
    this._runId += 1;
    this._awaitingSpeechEnd = false;
    this._clearTimers();
    this.onStateChange(false);
    if (!silent) {
      this.avatar.setMood("neutral");
      this.onStatus("Idle · Ready to chat");
    }
  }

  handleSpeechEnd() {
    if (!this.active || !this._awaitingSpeechEnd) return false;
    this._awaitingSpeechEnd = false;
    if (this._fallbackTimer) {
      clearTimeout(this._fallbackTimer);
      this._fallbackTimer = null;
    }
    this._advanceAfterPause(this._runId);
    return true;
  }

  _clearTimers() {
    if (this._pauseTimer) { clearTimeout(this._pauseTimer); this._pauseTimer = null; }
    if (this._fallbackTimer) { clearTimeout(this._fallbackTimer); this._fallbackTimer = null; }
  }

  _playNextChapter(runId) {
    if (!this.active || this._runId !== runId) return;
    if (this._chapterIdx >= MARKET_REVIEW_CHAPTERS.length) {
      this.stop({ silent: true });
      const isFi = (this.getLang() || "en-US").toLowerCase().startsWith("fi");
      this.avatar.setMood("soft_smile");
      this.onStatus(isFi ? "📊 Koodimylly-markkinakatsaus valmis (10/10)" : "📊 Koodimylly Plc Market Review complete (10/10)");
      return;
    }

    const ch = MARKET_REVIEW_CHAPTERS[this._chapterIdx];
    this._chapterIdx += 1;

    const isFi = (this.getLang() || "en-US").toLowerCase().startsWith("fi");
    const title = isFi ? ch.titleFi : ch.titleEn;
    const beats = isFi ? ch.fi : ch.en;
    const fullText = beats.map((b) => b.text).join(" ");

    this._currentLingerMood = ch.lingerMood || "focus";
    this._currentPostGesture = ch.postGesture || null;

    this.onChapterChange({ chapter: ch, index: this._chapterIdx, total: MARKET_REVIEW_CHAPTERS.length, title, tickerTag: ch.tickerTag });
    this.onStatus(`📊 Koodimylly Review · ${title}`);
    this.onAppendBubble(`📊 ${title}\n${fullText}`, { chapterId: ch.id, title });

    this._awaitingSpeechEnd = true;
    let totalChars = 0;
    for (const beat of beats) {
      totalChars += beat.text.length;
      this.speech.enqueueSpeech(beat.text, { cues: beat.cues, mumble: true });
    }

    const ttsActive = this.speech.isSpeaking || this.speech.ttsQueue.length > 0;
    if (!ttsActive) {
      if (beats[0]?.cues?.length) {
        this.avatar.applyExpressionCues(beats[0].cues, { duringSpeech: true });
      } else {
        this.avatar.setMood(this._currentLingerMood);
      }
      this.avatar.isSpeaking = true;
      this.avatar.speakSentenceFallback(fullText, this.speech.rate || 1.0);
      const estMs = Math.max(3200, Math.min(11500, totalChars * 58));
      this._fallbackTimer = setTimeout(() => {
        if (!this.active || this._runId !== runId) return;
        this.avatar.stopSpeaking();
        this.handleSpeechEnd();
      }, estMs);
    } else {
      const watchdogMs = Math.max(14000, totalChars * 190 + 6000);
      this._fallbackTimer = setTimeout(() => {
        if (this.active && this._runId === runId && this._awaitingSpeechEnd) {
          this.speech.cancelSpeech();
          this.handleSpeechEnd();
        }
      }, watchdogMs);
    }
  }

  _advanceAfterPause(runId) {
    if (!this.active || this._runId !== runId) return;
    this.avatar.setMood(this._currentLingerMood || "focus");
    if (this._currentPostGesture) {
      const g = this._currentPostGesture;
      setTimeout(() => {
        if (this.active && this._runId === runId && !this.speech.isSpeaking) {
          this.avatar.triggerGesture(g, { withSound: false });
        }
      }, 320);
    }
    this._pauseTimer = setTimeout(() => {
      if (this.active && this._runId === runId) {
        this._playNextChapter(runId);
      }
    }, 1250);
  }
}
