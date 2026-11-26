/**
 * Endless Disgruntled-Wife Finnish Mumble Mode ("Nalkutus-tila")
 *
 * Streams endless, expressive Finnish mutterings woven from everyday domestic worries,
 * simmering exasperation/anger, and dry deadpan punchlines—with synchronized 3D facial
 * expressions & physical gestures (sighs, eye rolls, head shakes, throat clears).
 *
 * - When Strata is online: improvises fresh Finnish remarks on the fly with rolling
 *   topic seeds and anti-repetition memory, parsed for inline [expression]/[gesture] cues.
 * - When Strata is offline (or times out): seamlessly draws from a large, curated
 *   non-repeating spoken-Finnish shuffle-bag corpus.
 */
import { extractExpressionCues, EXPRESSION_CUE_MAP } from "./strata_client.js?v=cues3";

const EXTREME_REACTIONS = new Set(["scare", "rage", "doom", "manic", "meltdown"]);

function cue(tag) {
  const hit = EXPRESSION_CUE_MAP[tag];
  return hit ? { tag, ...hit } : null;
}

function makeItem(category, lingerMood, postGesture, beats, extremeGesture = null) {
  return {
    category,
    lingerMood,
    postGesture: postGesture || null,
    extremeGesture: extremeGesture || null,
    beats: beats.map(([text, tags = []]) => ({
      text,
      cues: tags.map(cue).filter(Boolean),
    })),
  };
}

// ---------------------------------------------------------------------------
// Curated Finnish Disgruntled-Wife Corpus (Worries · Anger · Dry Punchlines)
// ---------------------------------------------------------------------------
export const FINNISH_MUMBLE_BANK = [
  // === WORRIES (Huolet & arjen stressi) ===
  makeItem("worry", "sad", "sigh", [
    ["Taas se sähkölasku nousi, ja täällä palaa joka ikisessä huoneessa valot kuin jossain tivolin portilla...", ["sad", "sigh"]],
  ]),
  makeItem("worry", "thinking", "sigh", [
    ["Jätinköhän minä kahvinkeittimen päälle, vai sammutinko sen jo kolme kertaa?", ["thinking"]],
    ["Kohta koko keittiö haisee palaneelta pannulta ja minä saan taas syyt niskoilleni.", ["sad", "shake"]],
  ]),
  makeItem("worry", "sad", "shakeNo", [
    ["Kuulitko tuon jääkaapin hurinan? Se kuulostaa siltä, että se vetää viimeisiään juuri ennen viikonloppua.", ["curious"]],
    ["Ja arvaapa kuka joutuu sulattamaan pakastimen keskiyöllä.", ["sad", "sigh"]],
  ]),
  makeItem("worry", "thinking", "sigh", [
    ["Pyykit on olleet koneessa jo aamusta asti, kohta ne haisee märältä kellarilta.", ["sad"]],
    ["Mutta ei, kukaan muu ei tietenkään kuule kun kone piippaa kymmenen kertaa.", ["skeptical", "eyeroll"]],
  ]),
  makeItem("worry", "sad", "sigh", [
    ["Auton katsastus on ensi viikolla ja siitä kuuluu sellainen ihmeellinen kolina oikealta edestä...", ["thinking"]],
    ["Ei varmasti mene läpi ilman tonnin laskua.", ["sad", "shake"]],
  ]),
  makeItem("worry", "thinking", "sigh", [
    ["Taas sataa räntää poikittain ja ne pihalaatat on ihan liukkaat.", ["sad"]],
    ["Joku katkaisee vielä lonkkansa ennen kuin tänne saadaan hiekkaa.", ["angry", "sigh"]],
  ]),
  makeItem("worry", "sad", null, [
    ["Mihin ne varavaimet oikein hävisi? Juuri eilen ne oli siinä eteisessä lipaston päällä.", ["surprised"]],
    ["Tässä talossa tavarat kävelee pois omilla jaloillaan.", ["skeptical", "shake"]],
  ]),
  makeItem("worry", "thinking", "sigh", [
    ["Sulkikohan joku ulko-oven kunnolla, kun eteisestä vetää niin että nilkat jäätyy?", ["skeptical"]],
    ["Lämmitetään varmaan koko naapurustoa samalla rahalla.", ["sad", "sigh"]],
  ]),
  makeItem("worry", "sad", "sigh", [
    ["Kohta on taas joulu, eikä yhtään lahjaa ole edes mietitty.", ["sad", "sigh"]],
    ["Ja silti kaikki odottaa että pöytä notkuu seitsemästä laatikosta.", ["skeptical"]],
  ]),
  makeItem("worry", "thinking", "shakeNo", [
    ["Miksi ruokakaupassa kaksi pussia maksaa nykyään satasen, eikä niissä ole edes kunnon ruokaa?", ["surprised"]],
    ["Pelkkää maitoa, leipää ja joku ihmeen kallis juusto.", ["sad", "shake"]],
  ]),
  makeItem("worry", "sad", "sigh", [
    ["Pitäisi varata hammaslääkäri, viedä matot pesulaan ja soittaa isännöitsijälle...", ["thinking"]],
    ["Päivässä ei yksinkertaisesti ole tarpeeksi tunteja.", ["sad", "sigh"]],
  ]),
  makeItem("worry", "thinking", "sigh", [
    ["Vuotaakohan tuo katon nurkka taas keväällä kun lumet sulaa?", ["curious"]],
    ["Viime vuonnakin sanoin että katsotaan se ajoissa, mutta ei tietenkään.", ["skeptical", "eyeroll"]],
  ]),
  makeItem("worry", "sad", null, [
    ["Niska on taas niin jumissa, ettei pää käänny kuin neljäsosakierroksen.", ["sad"]],
    ["Varmaan tästä jatkuvasta pään pyörittelystä.", ["smirk", "sigh"]],
  ]),
  makeItem("worry", "thinking", "sigh", [
    ["Laitettiinkohan ne ikkunat kiinni yläkerrassa ennen kuin tuuli alkoi?", ["surprised"]],
    ["Ei uskalla edes mennä katsomaan.", ["sad", "sigh"]],
  ]),
  makeItem("worry", "sad", "shakeNo", [
    ["Miten tämä pöly aina kerääntyy takaisin kymmenen minuuttia imuroinnin jälkeen?", ["skeptical"]],
    ["Ihan kuin tämä asunto tuottaisi pölyä pelkästä ilkeydestään.", ["sad", "shake"]],
  ]),
  makeItem("worry", "thinking", "sigh", [
    ["Kukahan ne laskut taas maksaa ajallaan jos minä unohdan kerran katsoa verkkopankin?", ["skeptical"]],
    ["Sitten tulee muistutuslasku ja hirveä selittely.", ["sad", "sigh"]],
  ]),
  makeItem("worry", "sad", "sigh", [
    ["Kaikki kukatkin näyttää nuupahtaneilta, vaikka juuri toissapäivänä kastelin ne.", ["sad"]],
    ["Edes huonekasvit ei jaksa tätä ilmapiiriä.", ["smirk", "sigh"]],
  ]),
  makeItem("worry", "thinking", null, [
    ["Jos tuo pesukone hajoaa tänä iltana, minä muutan mökille ilman sähköä.", ["angry"]],
    ["No okei, ainakin viikonlopuksi.", ["sad", "sigh"]],
  ], "doom"),
  makeItem("worry", "sad", "sigh", [
    ["HETKINEN! Unohtuiko se uuni päälle?! Minä näen jo savun sieluni silmin!", ["surprised", "gasp"]],
    ["Koko kortteli palaa ja vakuutus ei korvaa kuitenkaan!", ["sad"]],
  ], "doom"),
  makeItem("worry", "sad", "sigh", [
    ["Vesimittari pyörii taas kuin helikopterin roottori, kohta meillä on sisäuima-allas kellarissa!", ["surprised"]],
    ["Tämä talo vie minut ennenaikaiseen hautaan.", ["sad"]],
  ], "doom"),

  // === ANGER & EXASPERATION (Ärtymys & kiukku) ===
  makeItem("anger", "angry", "eyeRoll", [
    ["Miten ihmeessä likaiset sukat voi päätyä viiden sentin päähän pyykkikorista, muttei ikinä sen sisään?", ["angry", "shake"]],
    ["Onko siinä korissa joku näkymätön voimakenttä?", ["skeptical", "eyeroll"]],
  ], "rage"),
  makeItem("anger", "angry", "sigh", [
    ["'Kohta' ei ole ajanmääre! 'Kohta' tarkoittaa tässä talossa aikaisintaan ensi tiistaita.", ["angry"]],
    ["Ja silloinkin siitä pitää muistuttaa kuudesti.", ["puff", "eyeroll"]],
  ], "meltdown"),
  makeItem("anger", "angry", "shakeNo", [
    ["Kuka ihme laittoi tyhjän maitopurkin takaisin jääkaappiin?!", ["angry", "gasp"]],
    ["Siellä on pohjalla kaksi tippaa! Kuka siitä muka saa kahvimaitoa?", ["angry", "shake"]],
  ], "rage"),
  makeItem("anger", "cheekPuff", "eyeRoll", [
    ["'Ne tiskit on liottamassa.' Kolmatta päivää?!", ["skeptical"]],
    ["Tuo kattila on kohta liottanut itsensä takaisin rautamalmiksi.", ["angry", "eyeroll"]],
  ]),
  makeItem("anger", "angry", "sigh", [
    ["Vessapaperirulla oli taas tyhjänä telineessä, ja uusi rulla oli aseteltu nätisti sen päälle.", ["skeptical"]],
    ["Se rullan vaihtaminen vie tasan kolme sekuntia!", ["angry", "shake"]],
  ]),
  makeItem("anger", "angry", "throatClear", [
    ["Minähän sanoin tästä jo lokakuussa! Mutta eihän minua kukaan koskaan kuuntele.", ["angry"]],
    ["Sitten ollaan ihan yllättyneitä kun käy juuri niin kuin sanoin.", ["skeptical", "eyeroll"]],
  ]),
  makeItem("anger", "cheekPuff", "sigh", [
    ["Miksi roskapussi painetaan aina väkisin täyteen kuin harmonikka sen sijaan että sen veisi ulos?", ["angry"]],
    ["Se on jo kaksi kerrosta yli reunan!", ["puff", "shake"]],
  ]),
  makeItem("anger", "angry", "eyeRoll", [
    ["Kengät keskellä eteistä poikittain — taas! Meinasi henki lähteä kun tulin kauppakassien kanssa.", ["angry"]],
    ["Se kenkäteline on kirjaimellisesti puolen metrin päässä!", ["angry", "eyeroll"]],
  ]),
  makeItem("anger", "skeptical", "shakeNo", [
    ["Tiskikone on tyhjennetty... paitsi kaikki isot kattilat ja muovipurkit, jotka on jätetty pöydälle odottamaan ihmettä.", ["skeptical"]],
    ["Kiitos vain tästä puolikkaasta uroteosta.", ["angry", "eyeroll"]],
  ]),
  makeItem("anger", "angry", "sigh", [
    ["Kuka on taas koskenut termostaattiin? Täällä on joko trooppinen sademetsä tai Siperia.", ["angry"]],
    ["Ei voi olla niin vaikeaa jättää yhtä nuppia rauhaan.", ["puff", "sigh"]],
  ]),
  makeItem("anger", "angry", "shakeNo", [
    ["Ai että 'et huomannut' sitä pyykkivuorta tuolilla?", ["skeptical"]],
    ["Se on korkeampi kuin naapurin pensasaita!", ["angry", "shake"]],
  ]),
  makeItem("anger", "angry", "eyeRoll", [
    ["Puhelimen laturi vietiin taas olohuoneesta eikä kukaan tietenkään myönnä mitään.", ["angry"]],
    ["Varmaan joku salaperäinen murtovaras kävi hakemassa pelkän kolmen metrin johdon.", ["skeptical", "eyeroll"]],
  ]),
  makeItem("anger", "cheekPuff", "sigh", [
    ["Joka ikinen kaapinovi keittiössä on jäänyt raolleen. Joka ikinen!", ["angry"]],
    ["Tämä näyttää siltä kuin täällä olisi käynyt poltergeist tekemässä voileipää.", ["puff", "sigh"]],
  ]),
  makeItem("anger", "angry", "shakeNo", [
    ["'Kysyitkö sinä jotain?' Joo, kymmenen minuuttia sitten, kahteen kertaan!", ["angry"]],
    ["Seuraavaksi laitan viestin kirjattuna kirjeenä.", ["skeptical", "shake"]],
  ]),
  makeItem("anger", "angry", "sigh", [
    ["Märkä pyyhe sängyn päällä. Märkä. Pyyhe. Päiväpeitolla.", ["angry"]],
    ["Henkäisen nyt syvään etten sano mitään peruuttamatonta.", ["puff", "sigh"]],
  ], "meltdown"),
  makeItem("anger", "angry", "sigh", [
    ["MINÄ SANOIN KAKSITOISTA KERTAA ETTÄ NE ROSKAT VIEDÄÄN ENNEN KUUTTA!", ["angry"]],
    ["Jos näen vielä yhden kahvinporon tiskipöydällä, en vastaa seurauksista!", ["angry"]],
  ], "scare"),
  makeItem("anger", "angry", "sigh", [
    ["Nyt keittää yli ja lujaa! Kuka käytti minun parhaita kangassaksiani pahvilaatikon leikkaamiseen?!", ["angry"]],
    ["Pahvilaatikon! KANGASSAKSILLA!", ["angry"]],
  ], "rage"),
  makeItem("anger", "angry", "shakeNo", [
    ["Ai anteeksi, häiritsinkö sinun erittäin vaativaa sohvalla makaamista kysymällä kuka vie roskat?!", ["skeptical"]],
    ["Jatka toki lepäämistä, eihän minulla ole muuta tekemistä kuin pyörittää tätä koko sirkusta!", ["angry"]],
  ], "rage"),
  makeItem("anger", "angry", "eyeRoll", [
    ["Kylläpä on taas kiireistä! Kolme tuntia tuijotettu puhelinta, mutta yhden lautasen nostaminen koneeseen ylittää ihmiskyvyn rajat!", ["angry"]],
    ["Pitäisikö soittaa ambulanssi vai nosturi?!", ["angry"]],
  ], "rage"),
  makeItem("anger", "angry", "sigh", [
    ["Jos kuulen vielä KERRANKIN sanan 'huomenna', minä myyn tuon sohvan torilla kahdella eurolla!", ["angry"]],
    ["Ja kaupan päälle annan kaikki ne lojuvat sukat!", ["angry"]],
  ], "rage"),
  makeItem("anger", "cheekPuff", "shakeNo", [
    ["Miten aikuinen ihminen voi jättää juustohöylän pöydälle, leivänmurut lattialle ja kysyä silti vakavalla naamalla: 'Mitä täällä nyt muka on sotkettu?'", ["skeptical"]],
    ["Avaapa silmät kerran elämässäsi!", ["angry"]],
  ], "rage"),
  makeItem("anger", "angry", "eyeRoll", [
    ["Ei, älä suotta pyydä anteeksi — selitä mieluummin taas kaksikymmentä minuuttia miksi se oli oikeastaan minun vikani!", ["skeptical"]],
    ["Rakastan näitä satuhetkiä!", ["angry"]],
  ], "rage"),
  makeItem("anger", "angry", "sigh", [
    ["Kuka ihmeen nero söi viimeisen jogurtin, jätti lusikan altaaseen ja purkin pöydälle ihan kuin taideteokseksi?!", ["angry"]],
    ["Laitetaanko sille nimikyltti ja pääsymaksu?!", ["angry"]],
  ], "meltdown"),
  makeItem("anger", "angry", "shakeNo", [
    ["Aina sama virsi: 'Olisit sanonut!' Minä olen sanonut siitä kuusi kertaa tällä viikolla!", ["angry"]],
    ["Pitääkö minun tatuoida kauppalista sinun otsaasi?!", ["angry"]],
  ], "rage"),
  makeItem("anger", "angry", "eyeRoll", [
    ["Ihan uskomatonta! Kun pyydän yhtä pientä palvelusta, alkaa sellainen huokailu ja voivottelu kuin olisin pyytänyt kaivamaan ojan käsin!", ["angry"]],
    ["Unohda koko juttu, teen itse nopeammin ja paremmin!", ["angry"]],
  ], "rage"),
  makeItem("anger", "angry", "sigh", [
    ["Älä nyt vain vahingossa sulje yhtään kaapinovea tai sammuta valoa perässäsi — ettei kulu arvokasta energiaa!", ["skeptical"]],
    ["Meillähän kasvaa näköjään raha pihakoivussa!", ["angry"]],
  ], "rage"),
  makeItem("anger", "skeptical", "eyeRoll", [
    ["Tietenkin voi jättää kahvikupin tietokoneen viereen kasvamaan omaa ekosysteemiä.", ["skeptical"]],
    ["Kohta se alkaa maksaa vuokraa.", ["angry", "eyeroll"]],
  ]),
  makeItem("anger", "angry", "shakeNo", [
    ["Kun minä pyydän että lähdetään viideltä, se ei tarkoita että viideltä aletaan etsiä sukkia!", ["angry"]],
    ["Aina sama kiire ja aina sama selitys.", ["puff", "shake"]],
  ]),
  makeItem("anger", "angry", "sigh", [
    ["Ei mitään hätää, minä kyllä korjaan tämänkin. Ja tämän. Ja tuonkin vielä.", ["angry"]],
    ["Harrastan näköjään kotitöitä ihan ammattiurheilutasolla.", ["skeptical", "sigh"]],
  ]),

  // === DRY PUNCHLINES & DEADPAN SNARK (Kuiva sarkasmi & loppukaneetit) ===
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Minä en ole vihainen. Minä olen vain syvästi pettynyt...", ["sad"]],
    ["...ja rehellisesti sanottuna myös aika vihainen.", ["smirk", "eyeroll"]],
  ], "manic"),
  makeItem("punchline", "smirk", "sigh", [
    ["Jos tässä talossa joku joskus löytäisi imurin ilman karttaa ja kompassia, soittaisin paikallislehteen.", ["smirk"]],
    ["Etusivun juttu, ihan varmasti.", ["laugh", "eyeroll"]],
  ], "manic"),
  makeItem("punchline", "skeptical", "eyeRoll", [
    ["Ei tietenkään, enhän minä tässä mitään tee — paitsi näköjään kaiken.", ["skeptical"]],
    ["Mutta kiva kun muut sentään ehtivät levätä.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "sigh", [
    ["Ai että 'unohdit'? Jännä juttu, ettet ikinä unohda mihin aikaan lätkämatsi alkaa.", ["skeptical"]],
    ["Muisti toimii näköjään valikoivalla taajuudella.", ["smirk", "nod"]],
  ]),
  makeItem("punchline", "smirk", null, [
    ["Onneksi minulla on hermot terästä.", ["serious"]],
    ["Vähän ruostunutta ja natisevaa terästä, mutta terästä silti.", ["smirk", "sigh"]],
  ]),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Kiva kun kysyit miten minun päiväni meni.", ["soft_smile"]],
    ["Et kyllä kysynyt, mutta ajatus oli kaunis.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "skeptical", "sigh", [
    ["'Missä se mun paita on?' — No arvaapa. Samassa kaapissa missä se on asunut viimeiset neljä vuotta.", ["skeptical"]],
    ["Pitäisiköhän siihen oveen laittaa neonkyltti.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "sigh", [
    ["Sanoin että tee ihan miten itse haluat.", ["soft_smile"]],
    ["Ja jokainen järkevä ihminen tietää, että se on ansa.", ["smirk", "wink"]],
  ], "manic"),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Kysyin apua kerran, ja sain vastaukseksi syvällisen filosofisen luennon siitä miksi asia ei ole kiireellinen.", ["skeptical"]],
    ["No nyt minulla on sentään viisautta, vaikkei puhtaita lautasia.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "sigh", [
    ["Jos huokailusta maksettaisiin palkkaa, olisin jo jäänyt eläkkeelle Etelä-Ranskaan.", ["smirk", "sigh"]],
  ]),
  makeItem("punchline", "skeptical", "shakeNo", [
    ["'Ei tästä tule mitään sotkua', hän sanoi. Viisi minuuttia myöhemmin keittiö näytti räjähdyspaikalta.", ["skeptical"]],
    ["Pitäisi varmaan alkaa myydä pääsylippuja tähän sirkukseen.", ["smirk", "shake"]],
  ]),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Rakkaus on kärsivällistä ja lempeää... varsinkin siihen asti kun joku jättää voiveitsen tiskipöydälle.", ["soft_smile"]],
    ["Siinä kohtaa mennään pelkällä tahdonvoimalla.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "sigh", [
    ["Jos joskus katoan jäljettömiin, katsokaa ensin lähimmästä kylpylästä ennen kuin soitatte poliisille.", ["smirk"]],
    ["Otan nimittäin hermoloman ilman ennakkovaroitusta.", ["wink", "sigh"]],
  ]),
  makeItem("punchline", "skeptical", "eyeRoll", [
    ["'Minä kyllä hoidan sen viikonloppuna.' Ihana lupaus, vain vuosiluku jäi mainitsematta.", ["skeptical"]],
    ["Odotellaan varmaan vuotta kaksituhattakolmekymmentä.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "sigh", [
    ["Kuulemma puhuminen auttaa stressiin, joten minähän puhun — ihan vaikka yksinäni tässä.", ["thinking"]],
    ["Ainakaan kukaan ei keskeytä ja kerro miten asian olisi voinut tehdä paremmin.", ["smirk", "sigh"]],
  ]),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Meillä on kuulemma selkeä työnjako: minä teen työt ja joku muu jakaa mielipiteitä sohvalta.", ["skeptical"]],
    ["Todella tasa-arvoinen järjestely.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "sigh", [
    ["Jos silmien pyörittely kuluttaisi kaloreita, olisin olympiatason urheilija.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "skeptical", "sigh", [
    ["Ai että 'mikä sulla on'? Ei mikään! Kunhan tässä listaan päässäni kolmekymmentä pientä asiaa.", ["angry"]],
    ["Mutta ei tosiaan mitään, jatka vain sitä mitä olit tekemässä.", ["smirk", "sigh"]],
  ]),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["On se jännä, miten kodin taikapöytä toimii: siihen lasketaan likainen kuppi, ja aamulla se on taianomaisesti koneessa.", ["curious"]],
    ["Minä taidan olla se tonttu.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "sigh", [
    ["Joskus mietin, pärjäisikö tämä talous vuorokauttakaan ilman minua.", ["thinking"]],
    ["Toisaalta en halua testata, koska en jaksa siivota niitä raunioita jälkeenpäin.", ["laugh", "sigh"]],
  ], "manic"),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["'Oletko sinä ihan kunnossa?' — Totta kai olen! Minähän vain nauran hysteerisesti näille tiskeille!", ["laugh"]],
    ["Ihan täysin tasapainossa, älä huoli.", ["smirk"]],
  ], "manic"),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Vau, sinä ihan ITSE veit yhden mukin keittiöön! Pitäisikö järjestää paraati vai tilata mitali presidentiltä?", ["smirk"]],
    ["Uskomaton suoritus aikuiselta ihmiseltä.", ["smirk", "eyeroll"]],
  ], "manic"),
  makeItem("punchline", "skeptical", "eyeRoll", [
    ["Ai sinulla on 'oma järjestelmä' noille paperikasoille? Joo, sen järjestelmän nimi on sekasorto.", ["skeptical"]],
    ["Ja arvaapa kuka sen lopulta siivoaa.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "sigh", [
    ["Älä huoli, minä en nalkuta. Minä vain toistan faktat ääneen niin monta kertaa että ne menevät lopulta perille.", ["smirk"]],
    ["Se on oikeastaan maksutonta täydennyskoulutusta.", ["wink", "eyeroll"]],
  ], "manic"),
  makeItem("punchline", "skeptical", "shakeNo", [
    ["On se kyllä ihailtavaa, miten itsevarma voi olla samalla kun on täysin väärässä.", ["skeptical"]],
    ["Minäkin haluaisin joskus tuollaisen itseluottamuksen ilman mitään perusteita.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Ai 'et kuullut'? Kumma kyllä kuulit eilen jääkaapin oven avautuvan kahden suljetun oven läpi!", ["skeptical"]],
    ["Lääketieteellinen ihme suorastaan.", ["smirk", "eyeroll"]],
  ], "manic"),
  makeItem("punchline", "skeptical", "sigh", [
    ["Tietenkin sinä 'yritit etsiä' niitä avaimia — seisoit eteisessä kaksi sekuntia ja huusit minun nimeäni.", ["skeptical"]],
    ["Oikea Sherlock Holmes talossa.", ["smirk", "eyeroll"]],
  ], "rage"),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Jos passiivis-aggressiivisuus olisi olympialaji, minulla olisi jo vitriini täynnä kultaa.", ["smirk"]],
    ["Ja sinä olisit minun päävalmentajani.", ["laugh", "eyeroll"]],
  ], "manic"),
  makeItem("punchline", "skeptical", "sigh", [
    ["Kiva kun annoit taas asiantuntijalausunnon siitä, miten minun pitäisi tehdä asia jota sinä et itse suostu tekemään.", ["skeptical"]],
    ["Otan palautteesi ylös näkymättömään vihkooni.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "shakeNo", [
    ["'Kyllä se siitä korjaantuu itsestään.' Joo, ihan niin kuin se tippuva hana viimeiset seitsemän kuukautta!", ["skeptical"]],
    ["Kohta meillä on keittiössä oma vesiputous.", ["angry"]],
  ], "rage"),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Anteeksi että olen taas niin 'dramaattinen' kun kehtaan toivoa ettei eteisessä tarvitse harrastaa estejuoksua.", ["skeptical"]],
    ["Tosi kohtuuton vaatimus minulta.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "sigh", [
    ["Sanoit että hoidat asian 'heti kun kerkeät'. Arvostan runollista tapaasi sanoa 'ei ikinä'.", ["smirk"]],
    ["Suomen kieli on kyllä rikas.", ["smirk", "sigh"]],
  ]),
  makeItem("punchline", "skeptical", "eyeRoll", [
    ["Ihanko tosissaan kysyit mitä syödään, kun et ole edes avannut jääkaappia tänään?", ["skeptical"]],
    ["Syödään varmaan taas minun hermojani, niitä näyttää riittävän!", ["angry"]],
  ], "rage"),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Onneksi sinä sentään osaat rentoutua. Minä kun en näköjään osaa muuta kuin pitää tämän koko huushollin pystyssä.", ["skeptical"]],
    ["Mutta älä välitä minusta, nuku vain toiset päiväunet.", ["smirk", "eyeroll"]],
  ], "manic"),
  makeItem("punchline", "smirk", "sigh", [
    ["Jos joskus kirjoitan muistelmani, sen nimi on 'Minähän sanoin — kolmiosainen teos'.", ["smirk"]],
    ["Ja jokainen luku alkaa syvällä huokauksella.", ["smirk", "sigh"]],
  ]),
];

const STRATA_TOPICS_FI = [
  "likaiset sukat pyykkikorin vieressä",
  "sähkölasku ja joka huoneessa palavat valot",
  "altaassa päiviä 'liottamassa' olevat tiskit",
  "tyhjä maitopurkki jääkaapissa",
  "vessapaperirulla tyhjänä telineessä",
  "auton outo kolina ja tuleva katsastus",
  "liian täysi roskapussi joka pursuaa yli",
  "sana 'kohta' joka ei koskaan tarkoita nyt",
  "kadonneet avaimet ja aina kiire lähtöön",
  "kauppalaskun hinta ja kaksi pientä kassia",
  "jääkaapin epäilyttävä hurina viikonlopun alla",
  "pyykit koneessa unohtuneena aamusta asti",
  "märkä pyyhe päiväpeiton päällä",
  "raolleen jätetyt keittiön kaapinovet",
  "kadonnut puhelimen laturi olohuoneesta",
  "eteisessä poikittain lojuvat kengät",
  "pöly joka palaa heti imuroinnin jälkeen",
  "kahvinkeitin ja epäilys jäikö se päälle",
  "viikonloppulupaukset jotka venyvät kuukausiksi",
  "termostaatin säätäminen liian kuumalle tai kylmälle",
  "kuka hoitaa laskut ja arjen muistilistan",
  "niska jumissa ja loputon kiire",
  "sohvatyynyt lattialla ja kadonnut kaukosäädin",
  "naapurin remontti ja pihan liukkaat laatat",
  "juhlapyhien valmistelu yksin",
  "valikoiva kuulo silloin kun pyydetään apua",
];

const STRATA_ANGLES_FI = [
  { key: "worry", desc: "arkinen huoli ja stressi joka lipuu lopuksi kuivaan huokaukseen", linger: "sad", post: "sigh" },
  { key: "anger", desc: "säkenöivä ärtymys, kiukkuinen raivari ja turhautuminen pienestä kotiasiasta (käytä lopuksi [rage])", linger: "angry", post: "eyeRoll" },
  { key: "punchline", desc: "hävyttömän piikikäs, ivallinen ja rasittavan nokkela sarkastinen huomautus ja naseva loppukaneetti", linger: "smirk", post: "eyeRoll" },
  { key: "combo", desc: "aloita arkisella huolella tai kiukulla ja päätä hävyttömän piikikkääseen piikkiin tai purkaukseen", linger: "skeptical", post: "sigh" },
];

const MUMBLE_SYSTEM_PROMPT_FI = [
  "Olet turhautunut, piikikkään sarkastinen, rasittavan nokkela ja räiskyvä suomalainen puoliso, joka mutisee itsekseen ääneen arjen huolia, kiukkua, ivallisia piikkejä ja nasevia loppukaneetteja.",
  "Puhu aidolla, luonnollisella puhutulla suomen kielellä (1–2 lyhyttä, kirpeää lausetta). Ei koskaan markdownia, ei lainausmerkkejä ympärille, ei selittelyä.",
  "Lisää 1–2 ilmaisu- tai eletagia lauseiden alkuun tai loppuun käyttäen VAIN näitä tarkkoja hakasulkutageja:",
  "[angry], [skeptical], [sad], [thinking], [smirk], [puff], [surprised], [laugh], [wink], [sigh], [eyeroll], [shake], [ahem].",
  "Jos repliikki on erityisen dramaattinen purkaus, lisää loppuun yksi dramaattinen reaktiotagi: [rage] (tulinen raivokohtaus), [doom] (kauhuhuoli), [manic] (ivallinen naurahdus), [meltdown] (paineet keittää yli) tai [scare] (pelottava tuijotus).",
  "Pidä sävy terävän humoristisena, rasittavan nokkelana ja komediallisena — tuttuna yliampuvana arjen nalkutuksena, piikittelynä ja kuivana huumorina.",
].join(" ");

const IDLE_MUMBLE_GESTURES = ["sigh", "eyeRoll", "shakeNo", "throatClear"];
const SIMMER_MOODS = ["skeptical", "angry", "sad", "cheekPuff", "thinking", "smirk"];
const EXTREME_BY_CATEGORY = {
  worry: ["doom", "meltdown", "rage"],
  anger: ["rage", "rage", "meltdown", "scare"],
  punchline: ["manic", "rage", "meltdown"],
  combo: ["rage", "rage", "manic", "meltdown", "doom"],
};
const EXTREME_LABELS = {
  scare: "👹 Scare!",
  rage: "🌋 Fury!",
  doom: "⚡ Dread!",
  manic: "😈 Snap!",
  meltdown: "🤯 Meltdown!",
};

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class MumbleModeController {
  constructor({
    avatar,
    speech,
    strata,
    isStrataOnline,
    onStrataOffline,
    onAppendBubble,
    onStatus,
    onStateChange,
  }) {
    this.avatar = avatar;
    this.speech = speech;
    this.strata = strata;
    this.isStrataOnline = isStrataOnline || (() => false);
    this.onStrataOffline = onStrataOffline || (() => {});
    this.onAppendBubble = onAppendBubble || (() => null);
    this.onStatus = onStatus || (() => {});
    this.onStateChange = onStateChange || (() => {});

    this.active = false;
    this._runId = 0;
    this._pauseTimer = null;
    this._fallbackSpeakTimer = null;
    this._awaitingSpeechEnd = false;
    this._currentLingerMood = "skeptical";
    this._currentPostGesture = null;
    this._currentExtremeGesture = null;
    this._turnsSinceExtreme = 1;

    this._bags = { worry: [], anger: [], punchline: [] };
    this._categoryCycle = [];
    this._topicBag = [];
    this._recentLines = [];
    this._turnCount = 0;
    this._strataAbort = null;
    this._savedLang = null;
  }

  start() {
    if (this.active) return;
    this.active = true;
    this._runId += 1;
    this._turnCount = 0;
    this._awaitingSpeechEnd = false;
    this._clearTimers();

    // Ensure Finnish TTS is active while mumbling in Finnish (restored on stop)
    const curLang = this.speech.lang || "fi-FI";
    if (!curLang.toLowerCase().startsWith("fi")) {
      this._savedLang = curLang;
      this.speech.setLanguage("fi-FI");
    } else {
      this._savedLang = null;
    }

    this.onStateChange(true);
    this.onStatus("😤 Nalkutus-tila päällä · Mutisee itsekseen...");
    // Begin immediately with a slight expressive sigh/look then first remark
    this.avatar.setMood("skeptical");
    const runId = this._runId;
    this._pauseTimer = setTimeout(() => {
      if (this.active && this._runId === runId) {
        this._nextUtterance(runId);
      }
    }, 350);
  }

  stop({ silent = false } = {}) {
    if (!this.active) return;
    this.active = false;
    this._runId += 1;
    this._awaitingSpeechEnd = false;
    this._clearTimers();
    if (this._strataAbort) {
      try { this._strataAbort.abort(); } catch (_) {}
      this._strataAbort = null;
    }
    if (this._savedLang) {
      this.speech.setLanguage(this._savedLang);
      this._savedLang = null;
    }
    this.onStateChange(false);
    if (!silent) {
      this.avatar.setMood("neutral");
      this.onStatus("Idle · Ready to chat");
    }
  }

  toggle() {
    if (this.active) this.stop();
    else this.start();
    return this.active;
  }

  /**
   * Called from app.js when speech.onSpeakEnd fires.
   * Returns true if Mumble Mode handled the post-speech transition (keeping simmering mood).
   */
  handleSpeechEnd() {
    if (!this.active || !this._awaitingSpeechEnd) return false;
    this._awaitingSpeechEnd = false;
    if (this._fallbackSpeakTimer) {
      clearTimeout(this._fallbackSpeakTimer);
      this._fallbackSpeakTimer = null;
    }
    this._schedulePauseAndNext(this._runId);
    return true;
  }

  _clearTimers() {
    if (this._pauseTimer) {
      clearTimeout(this._pauseTimer);
      this._pauseTimer = null;
    }
    if (this._fallbackSpeakTimer) {
      clearTimeout(this._fallbackSpeakTimer);
      this._fallbackSpeakTimer = null;
    }
  }

  _nextCategory() {
    if (!this._categoryCycle.length) {
      this._categoryCycle = shuffleArray(["worry", "anger", "punchline"]);
    }
    return this._categoryCycle.pop();
  }

  _drawCuratedItem() {
    const cat = this._nextCategory();
    if (!this._bags[cat].length) {
      this._bags[cat] = shuffleArray(FINNISH_MUMBLE_BANK.filter((it) => it.category === cat));
    }
    return this._bags[cat].pop();
  }

  _drawTopic() {
    if (!this._topicBag.length) {
      this._topicBag = shuffleArray(STRATA_TOPICS_FI);
    }
    return this._topicBag.pop();
  }

  async _tryStrataImprovise(runId) {
    if (!this.isStrataOnline() || !this.strata?.completeOnce) return null;
    const topic = this._drawTopic();
    const angle = STRATA_ANGLES_FI[Math.floor(Math.random() * STRATA_ANGLES_FI.length)];
    const recentHint = this._recentLines.length
      ? `Älä toista näitä aiempia repliikkejä:\n- ${this._recentLines.slice(-5).join("\n- ")}\n`
      : "";
    const userPrompt =
      `${recentHint}Mutise uusi lyhyt suomenkielinen repliikki (1–2 lausetta). ` +
      `Aihe: ${topic}. Sävy: ${angle.desc}.`;

    const ac = new AbortController();
    this._strataAbort = ac;
    try {
      const raw = await this.strata.completeOnce(
        [
          { role: "system", content: MUMBLE_SYSTEM_PROMPT_FI },
          { role: "user", content: userPrompt },
        ],
        { temperature: 0.94, maxTokens: 110, timeoutMs: 6500, signal: ac.signal }
      );
      if (!this.active || this._runId !== runId) return null;
      const cleanedRaw = (raw || "").replace(/^["«”„]+|["»”„]+$/g, "").trim();
      if (!cleanedRaw || cleanedRaw.length < 6) return null;

      // Split into 1-2 natural beats preserving per-sentence [cues]
      const rawSentences = cleanedRaw
        .split(/(?<=[.!?…])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const beats = [];
      let pendingCues = [];
      for (const rs of rawSentences) {
        const { text, cues } = extractExpressionCues(rs);
        if (text.length >= 2) {
          beats.push({ text, cues: pendingCues.length ? [...pendingCues, ...cues] : cues });
          pendingCues = [];
        } else if (cues.length) {
          pendingCues.push(...cues);
        }
      }
      if (!beats.length) return null;
      if (pendingCues.length) {
        beats[beats.length - 1].cues.push(...pendingCues);
      }
      // Pull out any extreme cinematic reaction tag so it fires cleanly at the dramatic climax!
      let extremeGesture = null;
      for (const b of beats) {
        const normalCues = [];
        for (const c of b.cues) {
          if (c.type === "gesture" && EXTREME_REACTIONS.has(c.value)) {
            extremeGesture = c.value;
          } else {
            normalCues.push(c);
          }
        }
        b.cues = normalCues;
      }
      // Guarantee at least one expressive cue on the first beat
      if (!beats[0].cues.length) {
        const fallbackCue = cue(angle.linger);
        if (fallbackCue) beats[0].cues.push(fallbackCue);
      }

      return {
        category: angle.key,
        lingerMood: angle.linger,
        postGesture: angle.post,
        extremeGesture,
        beats,
        source: "strata",
      };
    } catch (err) {
      if (err?.name !== "AbortError") {
        // Silently fall back to curated Finnish lines without interrupting the endless loop
        if (String(err?.message || "").includes("HTTP") || String(err?.message || "").includes("Failed to fetch")) {
          this.onStrataOffline();
        }
      }
      return null;
    } finally {
      if (this._strataAbort === ac) this._strataAbort = null;
    }
  }

  async _nextUtterance(runId) {
    if (!this.active || this._runId !== runId) return;

    this._turnCount += 1;
    let item = null;

    // When Strata is online, improvise live (~75% Strata + ~25% curated mix for maximum punch & zero lag)
    const useStrata = this.isStrataOnline() && (this._turnCount === 1 || Math.random() < 0.78);
    if (useStrata) {
      this.onStatus("😤 Nalkutus-tila · Improvisoi Stratalla...");
      item = await this._tryStrataImprovise(runId);
      if (!this.active || this._runId !== runId) return;
    }

    if (!item) {
      item = { ...this._drawCuratedItem(), source: "local" };
    }

    const fullText = item.beats.map((b) => b.text).join(" ");
    this._recentLines.push(fullText);
    if (this._recentLines.length > 10) this._recentLines.shift();

    this._currentLingerMood = item.lingerMood || SIMMER_MOODS[Math.floor(Math.random() * SIMMER_MOODS.length)];
    this._currentPostGesture = item.postGesture || null;

    // Mix extreme cinematic reactions naturally (~every 2–3 remarks, or whenever explicitly tagged!)
    let extreme = item.extremeGesture || null;
    if (!extreme && this._turnsSinceExtreme >= 2 && Math.random() < 0.55) {
      const pool = EXTREME_BY_CATEGORY[item.category] || EXTREME_BY_CATEGORY.combo;
      extreme = pool[Math.floor(Math.random() * pool.length)];
    } else if (extreme && this._turnsSinceExtreme === 0 && Math.random() < 0.45) {
      // Avoid back-to-back extremes too often so each dramatic eruption hits hard!
      extreme = null;
    }
    this._currentExtremeGesture = extreme;
    this._turnsSinceExtreme = extreme ? 0 : (this._turnsSinceExtreme + 1);

    const srcBadge = item.source === "strata" ? "Strata improv" : "FI mutina";
    const catEmoji = item.category === "worry" ? "😟" : item.category === "anger" ? "😤" : "😏";
    this.onStatus(`${catEmoji} Nalkutus-tila (${srcBadge})`);
    this.onAppendBubble(fullText, { category: item.category, source: item.source });

    // Enqueue each beat with its synchronized facial expression & gesture cues
    this._awaitingSpeechEnd = true;
    let totalChars = 0;
    for (const beat of item.beats) {
      totalChars += beat.text.length;
      this.speech.enqueueSpeech(beat.text, { cues: beat.cues, mumble: true });
    }

    // Fallback when TTS cannot produce audio (e.g. headless browser / muted system with no voices)
    const ttsActive = this.speech.isSpeaking || this.speech.ttsQueue.length > 0;
    if (!ttsActive) {
      if (item.beats[0]?.cues?.length) {
        this.avatar.applyExpressionCues(item.beats[0].cues, { duringSpeech: true });
      } else {
        this.avatar.setMood(this._currentLingerMood);
      }
      this.avatar.isSpeaking = true;
      this.avatar.speakSentenceFallback(fullText, this.speech.rate || 1.0);
      const estMs = Math.max(2000, Math.min(8500, totalChars * 72));
      this._fallbackSpeakTimer = setTimeout(() => {
        if (!this.active || this._runId !== runId) return;
        this.avatar.stopSpeaking();
        this.handleSpeechEnd();
      }, estMs);
    } else {
      // Safety watchdog in case a browser TTS utterance hangs silently
      const watchdogMs = Math.max(9000, totalChars * 180 + 5000);
      this._fallbackSpeakTimer = setTimeout(() => {
        if (this.active && this._runId === runId && this._awaitingSpeechEnd) {
          this.speech.cancelSpeech();
          this.handleSpeechEnd();
        }
      }, watchdogMs);
    }
  }

  _schedulePauseAndNext(runId) {
    if (!this.active || this._runId !== runId) return;

    const extreme = this._currentExtremeGesture;
    this._currentExtremeGesture = null;

    if (extreme) {
      // Fire full extreme cinematic reaction (lighting + lunge/recoil + extreme morphs + stinger!)
      const label = EXTREME_LABELS[extreme] || extreme;
      this.onStatus(`😤 Nalkutus-tila · ${label}`);
      this.avatar.triggerGesture(extreme, { withSound: true, duringSpeech: false });

      // Wait for the full ~2.9s extreme reaction + a brief simmering breather before next remark
      const pauseMs = 3400 + Math.floor(Math.random() * 1400);
      this._pauseTimer = setTimeout(() => {
        if (!this.active || this._runId !== runId) return;
        this.avatar.setMood(this._currentLingerMood || "skeptical");
        this._nextUtterance(runId);
      }, pauseMs);
      return;
    }

    // Hold a simmering disgruntled expression during the beat between remarks
    this.avatar.setMood(this._currentLingerMood || "skeptical");

    // Optionally fire an exasperated post-line gesture (sigh, eye roll, head shake, throat clear)
    const gesture = this._currentPostGesture || (Math.random() < 0.45
      ? IDLE_MUMBLE_GESTURES[Math.floor(Math.random() * IDLE_MUMBLE_GESTURES.length)]
      : null);
    if (gesture && Math.random() < 0.65) {
      setTimeout(() => {
        if (this.active && this._runId === runId && !this.speech.isSpeaking) {
          this.avatar.triggerGesture(gesture, { withSound: true });
        }
      }, 420);
    }

    // Natural randomized breathing gap (2.0s – 4.3s) before the next endless remark
    const pauseMs = 2000 + Math.floor(Math.random() * 2300);
    this._pauseTimer = setTimeout(() => {
      if (this.active && this._runId === runId) {
        this._nextUtterance(runId);
      }
    }, pauseMs);
  }
}
