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
import { extractExpressionCues, EXPRESSION_CUE_MAP } from "./strata_client.js?v=cues4";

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
  makeItem("worry", "sad", "sigh", [
    ["Pörssisähkö on taas huomenna taivaissa, ja juuri silloin tietysti joku päättää lämmittää saunan ja pestä kolme koneellista.", ["sad"]],
    ["Maksetaan varmaan ensi kuussa tonni pelkästä lämpimästä vedestä.", ["skeptical", "sigh"]],
  ]),
  makeItem("worry", "thinking", "shakeNo", [
    ["Kylpyhuoneen viemäri vetää taas niin hitaasti että kohta pitää ottaa pelastusliivit suihkuun.", ["skeptical"]],
    ["Ja arvaapa kuka sitä lattiakaivoa saa kaivaa kumihanskat kädessä.", ["sad", "shake"]],
  ]),
  makeItem("worry", "sad", "sigh", [
    ["Ensilumi tulee ennusteen mukaan huomenna eikä talvirenkaita ole vieläkään vaihdettu.", ["surprised"]],
    ["Sitten taas liukastellaan kesärenkailla ja ihmetellään kun korjaamolla on kuukauden jono.", ["sad", "sigh"]],
  ], "doom"),
  makeItem("worry", "thinking", "sigh", [
    ["Pakastin on täynnä jotain epämääräisiä muovirasioita ilman yhtäkään nimilappua.", ["skeptical"]],
    ["Onko tuo bolognesea vuodelta kaksituhattakaksikymmentäyksi vai puolukkahilloa? Ei uskalla edes sulattaa.", ["sad", "sigh"]],
  ]),
  makeItem("worry", "sad", "sigh", [
    ["Palovaroittimen paristo alkaa aivan varmasti piipata taas kolmelta aamuyöllä.", ["thinking"]],
    ["Ei koskaan päivällä, aina keskellä syvintä unta.", ["sad", "sigh"]],
  ]),
  makeItem("worry", "thinking", "shakeNo", [
    ["Taloyhtiön kokous on ensi viikolla ja taas puhutaan putkiremontista ja vastikkeen nostosta...", ["sad"]],
    ["Kohta ei ole varaa ostaa edes kurkkua talvella.", ["sad", "shake"]],
  ]),
  makeItem("worry", "sad", "sigh", [
    ["Rännit on taas täynnä syksyn lehtiä ja kohta vesi valuu suoraan kivijalkaan.", ["sad"]],
    ["Sanoin siitä syyskuussa, sanoin lokakuussa, ja nyt on jo marraskuu.", ["skeptical", "eyeroll"]],
  ]),
  makeItem("worry", "thinking", "sigh", [
    ["Eteisen lamppu välkkyy taas kuin jossain kauhuelokuvassa.", ["skeptical"]],
    ["Kohta se pamahtaa kokonaan pimeäksi juuri kun kannan kuumaa kahvipannua.", ["sad", "sigh"]],
  ]),
  makeItem("worry", "sad", "sigh", [
    ["Mihin ihmeeseen sen kahvinkeittimen takuukuitti katosi? Se oli minulla ihan varmasti tallessa siinä laatikossa.", ["surprised"]],
    ["Heti kun joku laite menee rikki, kuitti katoaa toiseen ulottuvuuteen.", ["sad", "shake"]],
  ]),
  makeItem("worry", "thinking", "sigh", [
    ["Vieraat tulee ylihuomenna, uuni on sisältä kuin hiilikaivos ja ikkunoista ei näe läpi...", ["sad"]],
    ["Mutta ei hätää, minähän ehdin kyllä siivota yön pimeinä tunteina!", ["smirk", "sigh"]],
  ]),
  makeItem("worry", "sad", "sigh", [
    ["Naapurin lehtipuhallin huutaa taas sunnuntaiaamuna seitsemältä, ihan kuin kukaan ei haluaisi nukkua.", ["angry"]],
    ["Tässä korttelissa ei saa hetkenkään rauhaa.", ["sad", "sigh"]],
  ]),
  makeItem("worry", "thinking", "sigh", [
    ["Katsottiinko me se mökin vesijohto varmasti tyhjäksi ennen pakkasia?", ["surprised", "gasp"]],
    ["Jos siellä halkeaa putki talvella, minä en edes mene katsomaan sitä vahinkoa!", ["sad"]],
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
  makeItem("anger", "angry", "eyeRoll", [
    ["Kuka ihme jätti leipäpussin taas auki pöydälle?! Se ruisleipä on nyt niin kovaa että sillä voisi naulata tauluja seinään!", ["angry"]],
    ["Yksi pieni pussinsulkija — onko se oikeasti liikaa vaadittu?!", ["puff", "eyeroll"]],
  ], "rage"),
  makeItem("anger", "angry", "shakeNo", [
    ["Tiskikone on täytetty taas kuin joku olisi heitellyt lautasia pimeässä koripallokoriin!", ["angry"]],
    ["Miten ihmeessä yksikään kulho ei voi olla oikein päin?!", ["angry", "shake"]],
  ], "rage"),
  makeItem("anger", "cheekPuff", "eyeRoll", [
    ["Mikroaaltouunin sisäpuoli näyttää siltä kuin siellä olisi räjähtänyt italialainen ravintola!", ["angry", "gasp"]],
    ["Se mikrokupu seisoo siinä vieressä ihan koristeena vai?!", ["skeptical", "eyeroll"]],
  ], "meltdown"),
  makeItem("anger", "angry", "sigh", [
    ["Hammastahnatuubi on taas rutattu keskeltä ihan solmuun ja korkki pyörii lavuaarissa!", ["angry"]],
    ["Asunko minä aikuisen ihmisen vai pesukarhun kanssa?!", ["skeptical", "shake"]],
  ], "rage"),
  makeItem("anger", "angry", "eyeRoll", [
    ["Pyysin kaupasta YHDEN asian. Yhden! Ja sinä toit sipsejä, limsaa ja kolme erilaista sinappia — mutta et maitoa!", ["angry"]],
    ["Miten se on edes tilastollisesti mahdollista?!", ["angry", "eyeroll"]],
  ], "meltdown"),
  makeItem("anger", "skeptical", "sigh", [
    ["Tietenkin voi seisoa kymmenen minuuttia jääkaapin ovi selällään tuijottamassa hyllyjä.", ["skeptical"]],
    ["Laitetaanko saman tien sähkölasku suoraan sinun tililtäsi?!", ["angry", "sigh"]],
  ]),
  makeItem("anger", "angry", "shakeNo", [
    ["Neljäkymmentäviisi minuuttia vessassa puhelimen kanssa — ja sitten ihmetellään kun 'ei jää aikaa kotitöihin'!", ["angry"]],
    ["Oletko kirjoittamassa väitöskirjaa siellä pöntöllä?!", ["skeptical", "eyeroll"]],
  ], "rage"),
  makeItem("anger", "cheekPuff", "sigh", [
    ["Pakastepizzan laatikko on tungettu roskikseen kokonaisena taittamatta, joten koko sanko on nyt täynnä yhdestä pahvista!", ["angry"]],
    ["Kaksi sekuntia sen taittamiseen! Kaksi sekuntia!", ["puff", "shake"]],
  ]),
  makeItem("anger", "angry", "eyeRoll", [
    ["Voiveitsi jätetty leikkuulaudan reunalle 'jos vaikka teen vielä toisen leivän' — kello kahdeksalta aamulla!", ["skeptical"]],
    ["Nyt on iltakahdeksan, joko se toinen leipä on tulossa?!", ["angry", "eyeroll"]],
  ]),
  makeItem("anger", "angry", "sigh", [
    ["Suihkussa on nyt neljä tyhjää shampoopulloa rivissä kuin keilapallot, muttei kukaan saa yhtäkään roskiin!", ["angry"]],
    ["Keräiletkö sinä niitä antiikiksi?!", ["skeptical", "shake"]],
  ]),
  makeItem("anger", "angry", "eyeRoll", [
    ["Kahvikupin rinkula suoraan puupöydässä — ja lasinalunen on kirjaimellisesti kolmen sentin päässä!", ["angry"]],
    ["Onko se lasinalunen liian pelottava käyttää?!", ["puff", "eyeroll"]],
  ], "rage"),
  makeItem("anger", "angry", "shakeNo", [
    ["Kuka söi koko Oltermannin ja jätti pakettiin yhden läpinäkyvän siivun ettei tarvitsisi heittää käärettä roskiin?!", ["angry", "gasp"]],
    ["Tuon läpi voi lukea sanomalehteä!", ["angry", "shake"]],
  ], "meltdown"),
  makeItem("anger", "angry", "sigh", [
    ["Vieraat tulee tasan tunnin päästä, ja juuri nyt sinä päätit alkaa purkaa ja järjestellä ruuvilaatikkoa keittiön pöydällä?!", ["surprised"]],
    ["Ihan täydellinen ajoitus taas kerran!", ["angry", "eyeroll"]],
  ], "rage"),
  makeItem("anger", "cheekPuff", "shakeNo", [
    ["'En minä mitään sotkenut' — ja silti eteisestä olohuoneeseen johtaa selkeä kuravanan polku kuin satukirjassa!", ["skeptical"]],
    ["Se valkoinen matto oli puhdas tasan kuusi tuntia!", ["angry", "shake"]],
  ]),
  makeItem("anger", "angry", "eyeRoll", [
    ["Miksi kaukosäädin löytyy joka ikinen ilta joko sohvatyynyjen uumenista tai jääkaapin päältä?!", ["angry"]],
    ["Pitäisikö siihen ruuvata ketju ja lukko?!", ["puff", "eyeroll"]],
  ]),
  makeItem("anger", "angry", "sigh", [
    ["'Ai en huomannut että puhelin oli äänettömällä' — soitin sinulle kahdeksan kertaa kun olin kaupassa!", ["angry"]],
    ["Mihin ihmeeseen sinä sitä tuhat euroa maksavaa puhelinta oikein käytät?!", ["angry", "shake"]],
  ], "rage"),
  makeItem("anger", "skeptical", "eyeRoll", [
    ["WC-istuimen kansi on taas ylhäällä. Taas!", ["skeptical"]],
    ["Painovoima toimii alaspäin, sen laskeminen ei vaadi kuntosalijäsenyyttä!", ["angry", "eyeroll"]],
  ]),
  makeItem("anger", "angry", "sigh", [
    ["Tyhjä kahvipaketti takaisin kuivakaapissa! Mikä ihmeen fetissi tässä talossa on säilyttää tyhjiä pakkauksia?!", ["angry"]],
    ["Jos en saa aamukahvia, tästä ei tule kiva päivä kenellekään!", ["angry"]],
  ], "scare"),
  makeItem("anger", "angry", "shakeNo", [
    ["'Ei se rikki mennyt, se vain irtosi' — se kahva on kahtena kappaleena sinun kädessäsi!", ["skeptical"]],
    ["Älä nyt vain liimaa sitä jeesusteipillä ja sano että se on parempi kuin uusi!", ["angry", "shake"]],
  ]),
  makeItem("anger", "cheekPuff", "eyeRoll", [
    ["Kolme päivää sitten pyysin viemään ne pahvit kierrätykseen, ja nyt eteisessä on kokonainen pahvilinna!", ["angry"]],
    ["Pitäisikö nostaa lippu salkoon ja julistaa se itsenäiseksi valtioksi?!", ["puff", "eyeroll"]],
  ]),
  makeItem("anger", "angry", "sigh", [
    ["Pyykkikone on piipannut kaksikymmentä minuuttia ja sinä istut metrin päässä kuulokkeet korvilla!", ["angry"]],
    ["Ne vaatteet ehtii kohta maatua sinne rumpuun!", ["angry", "sigh"]],
  ]),
  makeItem("anger", "angry", "shakeNo", [
    ["Kuka laittoi valkoiset pyyhkeet ja uuden punaisen paidan samaan kuudenkympin pesuun?!", ["surprised", "gasp"]],
    ["Meillä on nyt näköjään vaaleanpunainen sisustusteema koko kylpyhuoneessa!", ["angry"]],
  ], "meltdown"),
  makeItem("anger", "angry", "eyeRoll", [
    ["Taas on jätetty työkaluja keskelle olohuoneen pöytää — ruuvimeisseli, mittanauha ja kuusi mysteeriruuvia!", ["angry"]],
    ["Mistä ihmeestä nuo ruuvit edes jäi yli?!", ["skeptical", "eyeroll"]],
  ]),
  makeItem("anger", "angry", "sigh", [
    ["Ai että 'minähän kuuntelin'? No toistapa sitten viimeinen lause jonka juuri sanoin!", ["skeptical"]],
    ["Niin arvelinkin. Pelkkää tyhjää tuijotusta.", ["angry", "sigh"]],
  ], "rage"),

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
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Kiitos tuhannesti kun kysyit tarvitseeko apua — juuri sillä sekunnilla kun sain viimeisen kattilan kuivattua!", ["soft_smile"]],
    ["Ajoitus on kyllä puhdasta taidetta.", ["smirk", "eyeroll"]],
  ], "manic"),
  makeItem("punchline", "skeptical", "eyeRoll", [
    ["On se kyllä ihmeellinen supervoima unohtaa kolme asiaa kymmenen metrin matkalla olohuoneesta keittiöön.", ["skeptical"]],
    ["Tiedemiesten pitäisi tutkia tuota muistia.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "sigh", [
    ["Rakastan sitä kun selität minulle minun oman alani asiat — odota hetki, haen vihkon ja kynän!", ["smirk"]],
    ["Olin ihan hukassa ennen tätä ilmaista luentoa.", ["wink", "eyeroll"]],
  ], "manic"),
  makeItem("punchline", "skeptical", "sigh", [
    ["Jos hyvistä aikomuksista jaettaisiin palkintoja, sinulla olisi jo Nobel ja kaksi Oscaria.", ["skeptical"]],
    ["Harmi vain etteivät aikomukset tyhjennä tiskikonetta.", ["smirk", "sigh"]],
  ]),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Ai sinulla oli rankka päivä ja olet väsynyt? Kerro toki lisää!", ["soft_smile"]],
    ["Minähän en ole tänään tehnyt muuta kuin työt, kaupat, ruoan, pyykit ja tämän ilmaisen stand-upin.", ["smirk", "eyeroll"]],
  ], "rage"),
  makeItem("punchline", "skeptical", "shakeNo", [
    ["Miten ihminen voi olla samanaikaisesti sekä 'ihan just valmis' että edelleen kalsareissa sohvalla?!", ["curious"]],
    ["Kvanttifysiikkaa kotioloissa.", ["smirk", "shake"]],
  ]),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Aivan mahtavaa, sinä ihan oikeasti nostit yhden paidan lattialta!", ["surprised"]],
    ["Sytytetäänkö kynttilät ja soitetaan viulua tämän historiallisen hetken kunniaksi?", ["smirk", "eyeroll"]],
  ], "manic"),
  makeItem("punchline", "skeptical", "sigh", [
    ["Kiitos kun huomautit että 'täällä on vähän pölyistä'. Olinkin juuri miettinyt minkä ihanan harrastuksen keksisin illaksi!", ["skeptical"]],
    ["Onneksi meillä on laadunvalvoja talossa.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Joo joo, klassinen 'ei täällä jääkaapissa ole voita' — koska se oli yhden jogurttipurkin takana piilossa!", ["skeptical"]],
    ["Jos se ei vilkuta ja huuda nimeäsi, sitä ei ole olemassa.", ["laugh", "eyeroll"]],
  ], "manic"),
  makeItem("punchline", "smirk", "sigh", [
    ["Minä olen täysin rauhallinen. Tämä oikean silmäkulman nykiminen on vain pientä kasvojumppaa.", ["smirk"]],
    ["Ei mitään syytä huoleen.", ["wink", "sigh"]],
  ], "manic"),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Jos minä joskus sanon 'ei se mitään haittaa', suosittelen juoksemaan eikä uskomaan sanaakaan.", ["soft_smile"]],
    ["Ihan vain ystävällisenä selviytymisvinkkinä.", ["smirk", "wink"]],
  ]),
  makeItem("punchline", "skeptical", "shakeNo", [
    ["Minä en ole mikään kontrollifriikki — te muut vain teette kaiken väärin, hitaasti ja puolitiehen.", ["skeptical"]],
    ["Se on ihan eri asia.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Kiitos kun neuvoit sohvalta miten imuria kannattaa työntää. Haluaisitko kenties näyttää ihan käytännössä?", ["curious"]],
    ["Ei vai? No niinpä tietenkin.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "skeptical", "sigh", [
    ["Tuo 'jätän tämän vain hetkeksi tähän tuolille' täyttää ensi viikolla puoli vuotta.", ["skeptical"]],
    ["Pitäisikö sille ostaa pieni kakku ja kynttilä?", ["smirk", "sigh"]],
  ]),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Ihanaa että sinulla on niin vahva mielipide siitä mitä syödään — varsinkin kun et ole kuorinut yhtäkään perunaa tällä vuosikymmenellä.", ["smirk"]],
    ["Gourmet-kriitikko omassa olohuoneessa.", ["skeptical", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "sigh", [
    ["Ai että 'miksi minä olen näin kireä'? Varmaan siksi että olen pitänyt tätä koko sivilisaatiota kasassa pelkällä kofeiinilla ja raivolla!", ["angry"]],
    ["Mutta hyvää huomenta sinullekin.", ["smirk", "sigh"]],
  ], "rage"),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["On se kyllä kunnia saada toimia yhtä aikaa sihteerinä, keittiömestarina ja kadonneiden tavaroiden etsivätoimistona.", ["smirk"]],
    ["Ja kaikki vielä ihan pro bono!", ["laugh", "eyeroll"]],
  ], "manic"),
  makeItem("punchline", "skeptical", "sigh", [
    ["Laitoin uuden roskapussin sankoon. Voit ihailla tätä insinööritaidon ihmettä turvallisen välimatkan päästä.", ["skeptical"]],
    ["Ettei vain käy mitään vahinkoa.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Ai 'et tiennyt että vessapaperia tarvitaan'? Niin, sehän onkin tunnetusti harvinainen sesonkituote.", ["skeptical"]],
    ["Ensi kerralla tehdään varmaan viisivuotissuunnitelma.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "sigh", [
    ["Onneksi minulla on rautainen huumorintaju — muuten olisin jo lähtenyt yksisuuntaisella lipulla Kanarialle.", ["smirk"]],
    ["Ehkä katson ne lennot silti ihan varmuuden vuoksi.", ["wink", "sigh"]],
  ]),
  makeItem("punchline", "skeptical", "shakeNo", [
    ["Hienosti suunniteltu! Enää puuttuu se kaikkein vaikein osuus eli itse tekeminen.", ["skeptical"]],
    ["Ilmoita sitten kun päästään toteutusvaiheeseen.", ["smirk", "shake"]],
  ]),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Älä suotta kiirehdi, eihän me olla vasta kuin vartin myöhässä ja minä olen seissyt eteisessä takki päällä puoli tuntia!", ["angry"]],
    ["Laita toki vielä kengännauhat oikein hartaudella.", ["smirk", "eyeroll"]],
  ], "rage"),
  makeItem("punchline", "smirk", "sigh", [
    ["Sanoin kyllä että 'ihan sama minne mennään syömään', mutta me molemmat tiedämme että väärästä vastauksesta seuraa jäätävä hiljaisuus torstaihin asti.", ["smirk"]],
    ["Valitse viisaasti.", ["wink", "sigh"]],
  ], "manic"),
  makeItem("punchline", "skeptical", "eyeRoll", [
    ["Onneksi ostit sen kahdensadan euron vempaimen joka säästää kaksi minuuttia päivässä.", ["skeptical"]],
    ["Ehkä käytät ne kaksi minuuttia vihdoin sen roskapussin viemiseen.", ["smirk", "eyeroll"]],
  ]),
  makeItem("punchline", "smirk", "sigh", [
    ["Ai että 'minä en koskaan kehu sinua'? Kehuinhan minä viime kuussa kun veit ihan itse pahvit ulos!", ["skeptical"]],
    ["Ei kai samaa urotyötä voi juhlia koko vuotta.", ["smirk", "sigh"]],
  ]),
  makeItem("punchline", "smirk", "eyeRoll", [
    ["Kiva kun kerroit että 'tämä ei kestä kuin viisi minuuttia' — tasan kaksi tuntia sitten.", ["skeptical"]],
    ["Sinulla on varmaan eri aikavyöhyke kuin meillä muilla.", ["smirk", "eyeroll"]],
  ]),
];

// ---------------------------------------------------------------------------
// Curated Masculine Finnish Tech-Bro CEO / Spy-Affair Brag Corpus ("Pöhinä-tila")
// (Satirical Jensen-Huang-style stock market flexing, career ego & Bond-parody affairs!)
// ---------------------------------------------------------------------------
export const FINNISH_MUMBLE_MASC_BANK = [
  // === STOCK MARKET, GPU BILLIONS & LEATHER JACKET (Pörssi & rahafleksaus) ===
  makeItem("stocks", "smirk", "nodYes", [
    ["Katsopa taas tuota kurssikäyrää — salkku vihreänä kuin juhannuskoivu, pelkät tekoälysirut painoi yön aikana uuden Porschen verran voittoa!", ["grin", "nod"]],
    ["Mitä enemmän ostat GPU-osakkeita, sitä enemmän säästät. Se on perusmatematiikkaa.", ["smirk", "wink"]],
  ], "manic"),
  makeItem("stocks", "smirk", "throatClear", [
    ["Miksi mulla on nahkatakki päällä jopa kotona? Koska joka kerta kun laitan mustan nahkatakin päälle, markkina-arvo nousee kolme miljardia.", ["smirk"]],
    ["Kysy vaikka Jenseniltä, me ollaan käytännössä samaa verta.", ["laugh", "nod"]],
  ]),
  makeItem("stocks", "smileBeam", "whistle", [
    ["Ostin dipin ennen kuin dippi edes tiesi olevansa dippi.", ["smirk"]],
    ["Köyhät myi paniikissa, minä tilasin samppanjaa ja toisen kesämökin Westendistä.", ["laugh", "wink"]],
  ], "manic"),
  makeItem("stocks", "smirk", "nodYes", [
    ["Mun osingot maksaa nykyään kuukaudessa enemmän kuin keskiverto-osastopäällikön vuosipalkka.", ["smirk"]],
    ["Enkä edes avannut läppäriä ennen puolta päivää.", ["wink", "nod"]],
  ]),
  makeItem("stocks", "skeptical", "eyeRoll", [
    ["Joku kehtasi tulla neuvomaan mulle indeksirahastoista! Indeksirahastoista?!", ["skeptical"]],
    ["Minä viputan puolijohdefutuureja samalla kun muut laskee S-bonuksia!", ["angry"]],
  ], "rage"),
  makeItem("stocks", "smirk", "whistle", [
    ["Pörssi aukesi ja kahdessa minuutissa tuli taas viisinumeroinen päivä — ihan perus tiistai toimitusjohtajalle.", ["grin"]],
    ["Pitäisiköhän ostaa oma helikopteri ettei tarvi istua Länsiväylän ruuhkassa.", ["smirk", "wink"]],
  ]),
  makeItem("stocks", "smirk", "throatClear", [
    ["Kaikki kysyy mikä on mun sijoitusstrategia. Yksinkertaista: tekoäly, sirut, rohkeus ja absoluuttinen ylivoima.", ["smirk", "nod"]],
    ["Jos sulla ei ole vähintään seitsemää numeroa salkussa, älä edes katso samaan suuntaan.", ["skeptical"]],
  ]),
  makeItem("stocks", "smirk", "nodYes", [
    ["Tämä rannekello maksaa enemmän kuin naapurin rivitalonpätkä.", ["smirk"]],
    ["Enkä edes katso siitä aikaa, minulla on ihmiset sitä varten.", ["laugh", "wink"]],
  ], "manic"),
  makeItem("stocks", "angry", "shakeNo", [
    ["HETKINEN! Miksi tuo puolijohdeindeksi tippui puoli prosenttia?! Kuka ihmeen amatööri siellä myy?!", ["surprised", "gasp"]],
    ["Hengitä, hengitä... okei, se on jo plussalla. Olen nero.", ["smirk", "sigh"]],
  ], "doom"),
  makeItem("stocks", "smirk", "nodYes", [
    ["Meidän autotallissa pyörii isompi GPU-klusteri kuin puolessa yliopistoista.", ["grin"]],
    ["Sähkölasku? Naurettava pikkuraha kun laskee tulevat miljardit.", ["laugh"]],
  ]),
  makeItem("stocks", "smirk", "whistle", [
    ["Kun meikäläinen kävelee pankin konttoriin, johtaja keittää itse espresson ja tuo punaisen maton ulko-ovelle asti.", ["smirk"]],
    ["Raha ei tuo onnea, se tuo paljon parempaa: täydellisen vapauden ja paremman viinin.", ["wink"]],
  ]),
  makeItem("stocks", "smirk", "nodYes", [
    ["Viime vuonna tuplasin omaisuuden, tänä vuonna triplaan — pelkkää eksponentiaalista kasvua, ihan kuin Nvidian osake.", ["grin", "nod"]],
    ["Matemaatikot itkee ilosta kun ne näkee mun tuottoprosentin.", ["smirk"]],
  ]),
  makeItem("stocks", "smirk", "throatClear", [
    ["Patagonia-liivi päällä vaikka ulkona on kaksikymmentäkahdeksan astetta lämmintä — muuten ihmiset Eirassa saattaisi luulla minua tavalliseksi palkansaajaksi.", ["smirk"]],
    ["Yök, pelkkä ajatuskin puistattaa.", ["skeptical", "eyeroll"]],
  ]),
  makeItem("stocks", "smirk", "whistle", [
    ["Olin juuri klo kuusi kolmekymmentä padelissa kahden private equity -partnerin kanssa, ja siinä erätauolla me käytännössä ostettiin yksi pörssiyhtiö.", ["grin"]],
    ["Hyvä hiki, vielä parempi EBITDA-kerroin.", ["smirk", "wink"]],
  ], "manic"),
  makeItem("stocks", "smirk", "nodYes", [
    ["Ai että käyt vielä Levillä laskettelemassa? Söpöä. Meillä on ollut chalet Verbierissä jo viisi vuotta.", ["skeptical"]],
    ["Suomen rinteet on vähän liian matalia mun elintasolle.", ["smirk", "eyeroll"]],
  ]),
  makeItem("stocks", "smirk", "throatClear", [
    ["Mulla on kolme holding-yhtiötä, joista yksi omistaa toisen ja kolmas omistaa mun nelikymmentäjalkaisen veneen Hangossa.", ["smirk"]],
    ["Verosuunnittelu? Ei, minä kutsun sitä taiteeksi.", ["wink", "nod"]],
  ], "manic"),
  makeItem("stocks", "smirk", "whistle", [
    ["Pysäköin mun Porsche Taycanin taas poikittain kahdelle paikalle Westendissä — eihän kukaan halua naarmuja kahdensadan tonnin maalipintaan.", ["smirk"]],
    ["Parkkisakko? Se on mun silmissä vain VIP-pysäköintimaksu.", ["laugh", "wink"]],
  ]),
  makeItem("stocks", "smirk", "nodYes", [
    ["Kämpin aamiaisella join tupla-espresson ja tein samalla enemmän carryä kuin keskiverto kuntayhtymä vuodessa.", ["grin"]],
    ["Pöytäliina oli valkoinen ja salkku vielä vihreämpi.", ["smirk"]],
  ]),
  makeItem("stocks", "skeptical", "eyeRoll", [
    ["Joku kysyi multa eilen paljonko mulla on asuntolainaa. Asuntolainaa?!", ["skeptical"]],
    ["Minä otan velkaa vain viputtaakseni seuraavan kymmenen miljoonan M&A-exitin!", ["angry"]],
  ], "rage"),
  makeItem("stocks", "smirk", "throatClear", [
    ["Kauppis ja Hanken antoi hyvät perusteet, mutta oikean alfan oppii vasta kun pyörittää omaa hedge-rahastoa kahdeksan tunnin yöunilla... tai no, neljän.", ["smirk", "nod"]],
    ["Uni on niille joilla ei ole optio-ohjelmaa.", ["wink"]],
  ]),
  makeItem("stocks", "smirk", "whistle", [
    ["Katsoin just Oura-sormuksesta mun readiness-pisteet: yhdeksänkymmentäyhdeksän. Totta kai, koska otin jääkylvyn, matcha-latten ja ostin kymppitonnilla puolijohdeoptioita ennen seitsemää.", ["grin"]],
    ["Kroppa on temppeli ja tili on linnoitus.", ["smirk", "nod"]],
  ]),
  makeItem("stocks", "smirk", "nodYes", [
    ["Tilasin Savoyssa listan kalleimman pullon pelkästään nähdäkseni tarjoilijan ilmeen.", ["smirk"]],
    ["Ja laitoin koko laskun edustuskuluihin. Se on sitä synergiaa.", ["laugh", "wink"]],
  ], "manic"),
  makeItem("stocks", "smirk", "throatClear", [
    ["Kun minä kävelen Aleksanterinkatua pitkin Patagonia-liivissä ja Patek ranteessa, jopa liikennevalot tuntuu vaihtuvan vihreiksi kunnioituksesta.", ["smirk"]],
    ["Raha haisee hyvältä, varsinkin kashmirin läpi.", ["wink"]],
  ]),
  makeItem("stocks", "angry", "shakeNo", [
    ["Miten niin mun pitäisi 'hajauttaa maltillisesti valtionlainoihin'?! Näytänkö mä sun silmissä joltain eläkekassan virkamieheltä?!", ["angry"]],
    ["Täällä pelataan isoilla kertoimilla tai mennään kotiin!", ["angry"]],
  ], "rage"),
  makeItem("stocks", "smirk", "nodYes", [
    ["Ostin tontin Inkoosta pelkästään siksi ettei naapurin laituri näy mun porealtaasta.", ["smirk"]],
    ["Yksityisyys maksaa, mutta onneksi osingot tulee tilille ensi tiistaina.", ["laugh"]],
  ]),
  makeItem("stocks", "smirk", "whistle", [
    ["Joo, mulla on yksityispankkiiri Zürichissä ja toinen Helsingissä — ne kilpailee kumpi saa lähettää mulle kalliimman joulukorin.", ["grin"]],
    ["Viime vuonna voitti sveitsiläinen, tryffeli ratkaisi.", ["smirk", "wink"]],
  ]),
  makeItem("stocks", "smirk", "nodYes", [
    ["Salkussa on pelkkiä voittajia: tekoälyä, puolijohteita, kryptolohkoketjua ja pari salaista pre-IPO -diiliä Piilaaksosta.", ["smirk", "nod"]],
    ["Jos et ymmärrä puoliakaan noista sanoista, se on juuri se syy miksi minä ajan ysiyksitoistasella.", ["smirk", "eyeroll"]],
  ], "manic"),
  makeItem("stocks", "smirk", "throatClear", [
    ["Kävin eilen katsomassa uutta kattohuoneistoa Kaivopuistossa — vähän pieni, vain kaksisataakahdeksankymmentä neliötä, mutta ihan kiva kakkosasunnoksi.", ["smirk"]],
    ["Pitää olla joku rauhallinen paikka missä miettiä kvartaalitulosta.", ["wink"]],
  ]),
  makeItem("stocks", "surprised", "gasp", [
    ["Hetkinen, kuka ihme osti mun nenän edestä sen viimeisen rajatun erän Rolexin?!", ["surprised", "gasp"]],
    ["Tämä ei jää tähän, soitan suoraan Geneveen!", ["angry"]],
  ], "meltdown"),

  // === AFFAIRS, MISTRESSES, BODY COUNT & CHINESE SPIES (Salasuhteet & vakoojat) ===
  makeItem("spies", "smirk", "whistle", [
    ["Kyllä se Shanghain työmatkan 'puolijohdeanalyytikko' taisi olla Kiinan tiedustelusta...", ["curious"]],
    ["Kyseli vähän liian tarkasti mun GPU-arkkitehtuurista keskiyöllä hotellin sviitissä, mutta hei — karisma on karismaa!", ["smirk", "wink"]],
  ], "manic"),
  makeItem("spies", "smirk", "nodYes", [
    ["Vaimo luulee että olen vain 'hallituksen strategiapäivillä' Singaporessa.", ["smirk"]],
    ["Oikeasti tässä pyöritetään kolmea rinnakkaista neuvottelulinjaa — yksi Pekingistä, yksi Zürichistä ja yksi ihan Espoon rantaraitilta.", ["laugh", "wink"]],
  ], "manic"),
  makeItem("spies", "smirk", "whistle", [
    ["Mun body count on nykyään niin astronominen ettei Excelissä riittänyt enää rivit.", ["smirk"]],
    ["Piti siirtää koko lista suojattuun pilvitietokantaan kahden kerroksen salauksella.", ["laugh", "nod"]],
  ], "manic"),
  makeItem("spies", "curious", "sigh", [
    ["Se upea nainen Shenzhenistä väitti olevansa pääomasijoittaja, ja kappas vaan aamulla mun läppärissä oli outo kiinalainen USB-tikku...", ["curious"]],
    ["No, ainakin hän arvosti mun salkun kokoa ja johtajuutta!", ["smirk", "wink"]],
  ], "doom"),
  makeItem("spies", "smirk", "nodYes", [
    ["Salasuhteet on vähän kuin osakesalkku: oikeaoppinen hajautus kolmelle mantereelle pienentää kokonaisriskiä.", ["smirk"]],
    ["Se on ihan perus riskienhallintaa, ei kukaan lue enää oppikirjoja!", ["wink", "nod"]],
  ]),
  makeItem("spies", "smirk", "throatClear", [
    ["Yksi rakastajatar lähettää salattuja viestejä WeChatissa aina kun Hongkongin pörssi aukeaa.", ["smirk"]],
    ["Joko se haluaa mun sirusalaisuudet tai sitten se on vain täysin lumoutunut tästä nahkatakista.", ["laugh", "wink"]],
  ], "manic"),
  makeItem("spies", "surprised", "gasp", [
    ["Odotas nyt... miksi mun puhelimen kamera välähti itsestään juuri kun juttelin sen Pekingin 'konsultin' kanssa?!", ["surprised", "gasp"]],
    ["Ei mitään hätää, varmaan vain ihailijakerhon tekninen häiriö.", ["smirk", "shake"]],
  ], "doom"),
  makeItem("spies", "smirk", "whistle", [
    ["Kun olet näin vaarallisen rikas ja karismaattinen, sekä pörssimeklarit että salaiset agentit juoksee kilpaa perässä.", ["smirk"]],
    ["Rehellisesti sanottuna se on jo vähän raskasta olla koko huoneen halutuin mies.", ["sigh", "wink"]],
  ]),
  makeItem("spies", "smirk", "nodYes", [
    ["Minä en petä — minä vain teen kansainvälistä verkostoitumista yli aikavyöhykkeiden, välillä vähän intiimimmällä otteella.", ["smirk"]],
    ["Diplomaattinen koskemattomuus, tai ainakin toimitusjohtajan etuoikeus.", ["laugh", "wink"]],
  ], "manic"),
  makeItem("spies", "skeptical", "eyeRoll", [
    ["Hän sanoi olevansa 'kiinnostunut minun teknologiavisiosta' kello kaksi aamuyöllä samppanjabaarissa.", ["skeptical"]],
    ["Totta kai tiedän että hän raportoi suoraan Pekingiin — mutta harvoin saa niin hyvää seuraa ja vielä ilmaisen huonepalvelun!", ["smirk", "wink"]],
  ]),
  makeItem("spies", "surprised", "sigh", [
    ["Hetkinen, jäikö mun kakkospuhelin olohuoneen pöydälle äänet päällä?!", ["surprised", "gasp"]],
    ["Jos vaimo näkee ne WeChat-viestit ja Zürichin hotellikuitit, niin mun osakesalkku menee puoliksi!", ["sad"]],
  ], "doom"),
  makeItem("spies", "smirk", "nodYes", [
    ["Kolme eri maata, neljä eri salanimeä ja viisi naista jotka luulee olevansa se ainoa.", ["smirk"]],
    ["James Bond voisi tulla mulle työharjoitteluun.", ["laugh", "wink"]],
  ], "manic"),
  makeItem("spies", "smirk", "throatClear", [
    ["Sanoin sille kiinalaiselle agentille että voin jakaa kaiken — paitsi mun päätilin salasanan ja nahkatakin ostopaikan.", ["smirk"]],
    ["Rajat pitää olla jopa vakoojien kanssa.", ["wink", "nod"]],
  ]),
  makeItem("spies", "smirk", "whistle", [
    ["Joka kerta kun lennän bisnesluokassa Aasiaan, body count kasvaa ja kilpailijoiden osakkeet laskee.", ["grin"]],
    ["Sitä kutsutaan kokonaisvaltaiseksi elämänhallinnaksi.", ["smirk", "wink"]],
  ]),
  makeItem("spies", "smirk", "nodYes", [
    ["Slushin jatkoilla Kämpin sviitissä oli kaksi 'pääomasijoittajaa' Pekingistä — ne oli ihan hulluna mun pitch deckiin ja vielä hullumpana mun Patagonia-liiviin.", ["smirk"]],
    ["Vähän ne kuvasi mun valkotaulua salaa, mutta kukapa ei haluaisi palasta neroa.", ["laugh", "wink"]],
  ], "manic"),
  makeItem("spies", "smirk", "whistle", [
    ["Vaimo ihmetteli miksi mun Amex-laskussa on kolme eri spa-laskua samalta viikolta Zürichistä.", ["skeptical"]],
    ["Sanoin että se on 'due diligence -työryhmän virkistyspäivä'. Meni läpi kuin kuuma veitsi voihin.", ["smirk", "wink"]],
  ], "manic"),
  makeItem("spies", "curious", "throatClear", [
    ["Se uusin rakastajatar väittää olevansa 'geopoliittinen neuvonantaja' Hongkongista ja puhuu neljää kieltä sujuvasti.", ["curious"]],
    ["Sama se mulle kenelle se raportoi, kunhan pitää samppanjan kylmänä ja mun egon lämpimänä.", ["smirk", "wink"]],
  ]),
  makeItem("spies", "surprised", "gasp", [
    ["Odotas nyt — miksi mun Oura-sormus näytti maksimisykettä keskellä yötä juuri silloin kun sanoin olevani 'hiljaisella retriitillä'?!", ["surprised", "gasp"]],
    ["Pitää muistaa ottaa biohakkerointisormus pois aina kun tapaa salaisia sijoittajia!", ["sad"]],
  ], "doom"),
  makeItem("spies", "smirk", "nodYes", [
    ["Verbierissä after-skissä kolme mallia ja yksi epäilyttävän urheilullinen nainen Shanghaista kinasteli kuka pääsee mun yksityiskuljetukseen.", ["grin"]],
    ["Ei tämä ole helppoa olla näin vastustamaton suomalainen alfa.", ["smirk", "sigh"]],
  ]),
  makeItem("spies", "smirk", "whistle", [
    ["Mulla on kaksi puhelinta, kolme salattua viestisovellusta ja body count joka saa vanhat opiskelukaverit Hankenilta kalpenemaan kateudesta.", ["smirk"]],
    ["Kun likviditeetti on kunnossa, myös kysyntä on rajatonta.", ["laugh", "wink"]],
  ], "manic"),
  makeItem("spies", "skeptical", "eyeRoll", [
    ["Se Pekingin 'teknologiatiedustelija' yritti udella mun seuraavan AI-sirun arkkitehtuuria shamppanjalasillisen äärellä.", ["skeptical"]],
    ["Annoin sille vain mun vanhan LinkedIn-artikkelin ja hymyn — pysyypähän molemmat tyytyväisinä.", ["smirk", "wink"]],
  ]),
  makeItem("spies", "smirk", "nodYes", [
    ["Rehellisesti sanottuna en enää edes muista kaikkien rakastajattarien nimiä, joten kutsuin niitä kaikkia vain 'strategisiksi partnereiksi'.", ["smirk"]],
    ["Kukaan ei loukkaannu ja kuulostaa vielä fiksulta puhelimessa.", ["laugh", "nod"]],
  ], "manic"),
  makeItem("spies", "surprised", "sigh", [
    ["Hetkinen... eikö se sama 'kiinalainen pääomasijoittaja' istunut eilen myös mun naapuripöydässä Ekbergillä aurinkolasit päässä?!", ["surprised", "curious"]],
    ["No, maailmanluokan miehellä on maailmanluokan ihailijat. Tai sitten Supo soittaa kohta.", ["sad"]],
  ], "doom"),
  makeItem("spies", "smirk", "whistle", [
    ["Hangon regatassa kolme naista luuli olevansa mun ainoa kutsuvieras veneellä — onneksi mulla on niin iso jahti ettei eri kannet edes näe toisiaan.", ["grin"]],
    ["Logistiikka on toimitusjohtajan ydinosaamista.", ["smirk", "wink"]],
  ], "manic"),

  // === CAREER DEVELOPMENT, LINKEDIN HUSTLE & ALPHA EGO (Uraputki & pöhinä) ===
  makeItem("career", "smirk", "nodYes", [
    ["Herään kello neljä aamulla kylmäsuihkuun ja luen kolme tilinpäätöstä ennen kuin muut edes löytää aamutossunsa.", ["smirk", "nod"]],
    ["Siksi minä olen C-level visionääri ja muut valittaa kahvihuoneessa.", ["skeptical"]],
  ]),
  makeItem("career", "smirk", "throatClear", [
    ["LinkedInissä taas neljäsataa uutta yhteydenottoa ja kolme hallituspaikkatarjousta ennen lounasta.", ["smirk"]],
    ["Pitäisi varmaan palkata joku pelkästään hylkäämään köyhien kutsuja.", ["laugh", "wink"]],
  ], "manic"),
  makeItem("career", "angry", "shakeNo", [
    ["Jos vielä YKSI alainen kehtaa tulla puhumaan 'työ- ja perhe-elämän tasapainosta', mä pidän kolmen tunnin keynote-luennon nälästä ja kunnianhimosta!", ["angry"]],
    ["Tasapaino on keskinkertaisille! Minä rakennan imperiumia!", ["angry"]],
  ], "rage"),
  makeItem("career", "smirk", "nodYes", [
    ["Mun urakehitys ei ole tikapuut, se on pystysuora rakettinousu suoraan stratosfääriin.", ["grin"]],
    ["Jätin vanhat kollegat niin kauas taakse etten enää edes muista niiden etunimiä.", ["smirk", "wink"]],
  ]),
  makeItem("career", "smirk", "eyeRoll", [
    ["Ne sanoi kymmenen vuotta sitten etten voi olla samaan aikaan tekoälynero, pörssihai ja kansainvälinen hurmuri.", ["skeptical"]],
    ["No katso nyt tätä nahkatakkia ja itke!", ["laugh", "nod"]],
  ], "manic"),
  makeItem("career", "angry", "throatClear", [
    ["Kuka ihmeen harjoittelija kehtasi keskeyttää mun strategiapalaverin? Minulla on kahden miljoonan euron ajatus kesken!", ["angry"]],
    ["Tässä huoneessa on tasan yksi alfa-visionääri, ja se olen MINÄ!", ["angry"]],
  ], "rage"),
  makeItem("career", "smirk", "nodYes", [
    ["Kirjoitin LinkedIniin inspiroivan tarinan siitä miten ostin ensimmäisen huvijahtini — kymmenentuhatta tykkäystä tunnissa.", ["grin"]],
    ["Nöyryys on mun suurin vahvuuteni, oikeastaan olen nöyrin miljardööri jonka tunnen.", ["smirk", "wink"]],
  ], "manic"),
  makeItem("career", "skeptical", "eyeRoll", [
    ["Jotkut tekee kahdeksasta neljään ja ihmettelee miksei tili kasva.", ["skeptical"]],
    ["Minä skaalaan synergioita, disruptoin markkinoita ja allekirjoitan miljoonadiilejä saunan lauteilta käsin.", ["smirk", "nod"]],
  ]),
  makeItem("career", "angry", "shakeNo", [
    ["Ai että kilpailija julkaisi uuden piirin?! NAURETTAVAA! Meidän arkkitehtuuri on valovuosia edellä!", ["angry"]],
    ["Hoidan ne pois markkinoilta ennen ensi kvartaalia!", ["angry"]],
  ], "rage"),
  makeItem("career", "smirk", "whistle", [
    ["Ei tässä elämässä ole kyse rahasta... paitsi että oikeastaan kaikki on kyse rahasta, vallasta ja siitä kuka puhuu päästagella nahkatakissa.", ["smirk"]],
    ["Kakkossija on vain ensimmäinen häviäjä.", ["wink", "nod"]],
  ]),
  makeItem("career", "smirk", "nodYes", [
    ["Mun kalenteri on niin täynnä pääomasijoittajia, pääministereitä ja salaisia illallisia ettei sinne mahdu edes omatunto.", ["smirk"]],
    ["Sitä kutsutaan fokukseksi, ystävä hyvä.", ["laugh", "wink"]],
  ], "manic"),
  makeItem("career", "angry", "throatClear", [
    ["Miten niin mun ei pitäisi kehuskella näin paljon?! Jos olisit näin käsittämättömän menestynyt, sinäkin pitäisit megafonia taskussa!", ["angry"]],
    ["Kateelliset huutelee katsomosta kun minä omistan koko stadionin!", ["angry"]],
  ], "meltdown"),
  makeItem("career", "smirk", "nodYes", [
    ["Me ei rakenneta 'sovellusta', me rakennetaan skaalautuvaa AI-natiivia ekosysteemiä joka disruptoi koko planeetan arvonluonnin!", ["grin", "nod"]],
    ["Liikevaihto? Hei, liikevaihto on niin viime vuosikymmentä — me optimoidaan pelkkää narratiivia ja valuaatiota!", ["smirk", "wink"]],
  ], "manic"),
  makeItem("career", "smirk", "throatClear", [
    ["Nostettiin juuri kahdenkymmenen miljoonan Series A yhdellä kolmen kalvon pitch deckillä ja hyvällä viballa.", ["grin"]],
    ["Tuote ei ole vielä valmis, mutta meidän Slush-hupparit on ihan maailmanluokkaa.", ["smirk", "wink"]],
  ]),
  makeItem("career", "skeptical", "eyeRoll", [
    ["En ole mikromanageri — minä vain sattumalta tiedän jokaisen asian paremmin kuin kukaan mun kahdestasadasta työntekijästä.", ["skeptical"]],
    ["Jos ne vain kuuntelisi mua heti alussa, säästettäisiin kaikki turhat palaverit.", ["smirk", "eyeroll"]],
  ]),
  makeItem("career", "smirk", "nodYes", [
    ["Musta poolopaita, nahkatakki ja langaton mikrofoni poskella Slushin päälavalla — ihmiset kirjaimellisesti itki liikutuksesta kun kerroin meidän pivotista.", ["grin"]],
    ["Jotkut kutsuu minua Suomen Steve Jobsiksi. Minä kutsun Steve Jobsia Amerikan minuksi.", ["laugh", "wink"]],
  ], "manic"),
  makeItem("career", "smirk", "throatClear", [
    ["Kirjoitan parhaillaan johtamiskirjaa nimeltä 'Minä, minun visioni ja miksi muut hidastavat minua'.", ["smirk"]],
    ["Bestseller jo ennen kuin kustantaja on nähnyt ensimmäistäkään kappaletta.", ["laugh", "nod"]],
  ]),
  makeItem("career", "angry", "shakeNo", [
    ["Siis oikeasti — joku kehtasi pyytää nelipäiväistä työviikkoa MUN startupissa?!", ["angry"]],
    ["Me ollaan unicorn-polulla! Täällä nukutaan vasta exitin jälkeen!", ["angry"]],
  ], "rage"),
  makeItem("career", "smirk", "whistle", [
    ["Kysyin meidän koodareilta miksei meidän AI-agentti ole vielä kymmenkertaistanut ARR:ää ennen perjantaita.", ["skeptical"]],
    ["Jos niillä olisi mun grindset ja kolme kuppia bulletproof-kahvia, homma olisi tehty jo eilen.", ["smirk", "nod"]],
  ]),
  makeItem("career", "smirk", "nodYes", [
    ["Pivotoitiin koko firma lounaalla Punavuoressa — aamulla oltiin logistiikkayhtiö, iltapäivällä kvantti-tekoäly-fintech.", ["grin"]],
    ["Valuaatio hyppäsi heti neljäkymmentä miljoonaa pelkällä domainin vaihdolla.", ["laugh", "wink"]],
  ], "manic"),
  makeItem("career", "skeptical", "eyeRoll", [
    ["Meidän firman kulttuuri on todella matala ja avoin: jokainen saa vapaasti olla täsmälleen samaa mieltä kanssani.", ["smirk"]],
    ["En ymmärrä miksi HR aina näyttää niin stressaantuneelta.", ["skeptical", "eyeroll"]],
  ]),
  makeItem("career", "smirk", "throatClear", [
    ["Laitoin LinkedIniin aamulla viiden kappaleen postauksen siitä, mitä kadonneen kengännauhan sitominen opetti mulle B2B-SaaS -myynnistä.", ["smirk"]],
    ["Kolmetuhatta tykkäystä ja kaksi podcast-kutsua ennen kymmentä. Olen ajatusjohtaja.", ["grin", "nod"]],
  ], "manic"),
  makeItem("career", "angry", "shakeNo", [
    ["Kuka ihme laittoi mun kalenteriin tunnin palaverin ilman agendaa ja ilman sijoittajia?!", ["angry"]],
    ["Mun yksi minuutti maksaa enemmän kuin koko osaston kahvibudjetti!", ["angry"]],
  ], "rage"),
  makeItem("career", "smirk", "nodYes", [
    ["Työntekijät kysyy joskus palkankorotusta. Minä kysyn takaisin: eikö mahdollisuus työskennellä minun kaltaiseni visionäärin rinnalla ole jo palkkio itsessään?", ["skeptical"]],
    ["Hiljaista tuli, eli ne oli selvästi samaa mieltä.", ["smirk", "wink"]],
  ]),
  makeItem("career", "smirk", "whistle", [
    ["Mun aamurutiini on yksinkertainen: neljältä ylös, avanto, viisi grammaa kreatiinia, kylmä espresso, kymmenen minuuttia peilille taputtamista ja sitten markkinoita valloittamaan.", ["grin"]],
    ["Keskinkertaisuus on pelkkä valinta.", ["smirk", "nod"]],
  ]),
  makeItem("career", "angry", "throatClear", [
    ["Ai että hallitus haluaa 'realistisemman burn rate -ennusteen'?! Hallitus ei näe isoa kuvaa!", ["angry"]],
    ["Me ei polteta rahaa, me kiihdytetään markkinadominanssia!", ["angry"]],
  ], "rage"),
  makeItem("career", "smirk", "nodYes", [
    ["Joku sanoi että minulla on muka liian iso ego. Naurettavaa — eihän se ole egoa jos on oikeasti kaikessa ylivertainen.", ["smirk"]],
    ["Faktat ei välitä kateellisten tunteista.", ["wink", "nod"]],
  ], "manic"),
  makeItem("career", "smirk", "eyeRoll", [
    ["Istuin eilen paneelikeskustelussa tulevaisuuden työelämästä, enkä antanut muiden puhua kertaakaan. Yleisö sai tasan sen mitä ne tuli hakemaan: sataprosenttisesti minua.", ["grin"]],
    ["Kutsuttiin heti ensi vuoden avauspuheenvuoroon.", ["smirk", "wink"]],
  ]),
  makeItem("career", "smirk", "throatClear", [
    ["Meidän firma on käytännössä kuin Nvidia, paitsi että mulla on vielä parempi hiusraja ja kalliimpi espresso-kone toimistolla.", ["smirk"]],
    ["Kun me mennään Nasdaqiin, soitan sitä kelloa molemmilla käsillä.", ["laugh", "nod"]],
  ], "manic"),
  makeItem("career", "angry", "shakeNo", [
    ["Älä ikinä tule sanomaan mulle 'ei onnistu' — ainoa sana jota mun sanakirjassa ei ole on 'tappio'... ja ehkä 'nöyryys'!", ["angry"]],
    ["Nyt sitä skaalautuvuutta pöytään ja vauhdilla!", ["angry"]],
  ], "meltdown"),
  makeItem("career", "smirk", "nodYes", [
    ["Mun cap table on niin puhdas ja mun flywheel pyörii niin lujaa, että Piilaakson enkelisijoittajat lähettää mulle runoja yöllä.", ["grin"]],
    ["Suomi on oikeastaan liian pieni tälle kaliiperille.", ["smirk", "sigh"]],
  ]),
  makeItem("career", "smirk", "whistle", [
    ["Tein juuri kolmannen exitin ennen neljääkymppiä — nyt mietin ostanko jalkapalloseuran vai oman saaren saaristomereltä.", ["smirk"]],
    ["No miksei molempia, kun kassavirta paukuttaa ennätyksiä.", ["laugh", "wink"]],
  ], "manic"),
  makeItem("career", "skeptical", "eyeRoll", [
    ["Joku vanha lukiokaveri yritti esitellä mulle uutta hybridi-Skodaansa. Nyökkäsin kohteliaasti ja tilasin helikopterin hakemaan mut kentältä.", ["skeptical"]],
    ["On tärkeää pysyä kansanomaisena.", ["smirk", "eyeroll"]],
  ]),
  makeItem("career", "smirk", "nodYes", [
    ["Jos joku ihmettelee miksi katson itseäni niin pitkään kokoushuoneen lasiseinästä, se on vain nopea laaduntarkastus.", ["smirk"]],
    ["Kymmenen kautta kymmenen joka ikinen aamu.", ["wink", "nod"]],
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
  "auki jätetty leipäpussi joka kovettuu kiveksi",
  "tiskikoneen täyttö täysin väärin päin",
  "räjähtänyt tomaattikastike mikroaaltouunissa",
  "keskeltä puristettu hammastahnatuubi ilman korkkia",
  "kaupasta unohtui se yksi ainoa pyydetty asia",
  "45 minuuttia vessassa puhelimen kanssa",
  "pörssisähkö huipussaan juuri kun sauna on päällä",
  "taittamaton pizzalaatikko joka tukkii koko roskiksen",
  "tyhjät shampoopullot rivissä suihkussa",
  "kahvikupin rinkula pöydällä lasinalusen vieressä",
  "viimeinen juustosiivu jätetty pakettiin ettei tarvi siivota",
  "kuraeteinen ja puhdas valkoinen matto",
  "puhelin äänettömällä juuri kun soitetaan kaupasta",
  "vessanpöntön kansi ylhäällä",
  "valkoiset pyyhkeet punaisen paidan kanssa pesussa",
  "sarkastinen kiitos 'avun tarjoamisesta' kun työ on jo tehty",
  "miehen sokea piste jääkaapin edessä",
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
const STRATA_TOPICS_MASC_FI = [
  "Patagonia-fleecliivi päällä heinäkuussa Eirassa ja Kauppiksen/Hankenin elitismi",
  "Nvidia-tyylinen tekoälyosakkeiden huima nousu ja musta nahkatakki",
  "salasuhde salaperäisen kiinalaisen 'puolijohdeanalyytikon' kanssa Shanghaissa",
  "Slush-päälava, 20M Series A ilman liikevaihtoa ja AI-pivot Punavuoressa",
  "padel klo 06:30 private equity -partnereiden kanssa ja EBITDA-multiplet",
  "astronominen body count joka ei enää mahdu Exceliin",
  "holding-yhtiö, laillinen verosuunnittelu ja 40-jalkainen vene Hangossa",
  "Oura-sormus, jääkylpy, matcha-latte ja neljältä heräämisen grindset",
  "Verbierin laskettelureissu ja halveksuva vitsi Levillä käyvistä taviksista",
  "kolme rakastajatarta eri aikavyöhykkeillä ja Kämpin sviitin 'due diligence'",
  "kiinalainen vakooja joka kyseli GPU-salaisuuksia hotellin sviitissä",
  "narsistinen CEO-johtaminen: 'en ole mikromanageri, olen vain aina oikeassa'",
  "Porsche Taycan pysäköitynä poikittain kahdelle paikalle Westendissä",
  "LinkedIn-ajatusjohtajuuspostaus ja nolot B2B-SaaS -elämänviisaudet",
  "kakkospuhelin, salaiset WeChat-viestit ja pelko että vaimo jakaa salkun",
  "Patek Philippe / Rolex ranteessa ja Savoyn kallein samppanja edustuskuluihin",
  "työntekijöiden naurettava pyyntö nelipäiväisestä työviikosta unicorn-polulla",
  "kilpailijoiden murskaaminen ja hallituksen valitus burn ratesta",
];

const STRATA_ANGLES_MASC_FI = [
  { key: "stocks", desc: "yliampuva suomalainen Patagonia-liivi finance-bro / Hanken / Westend / Jensen Huang -nahkatakki ja miljoonasalkku-rehvastelu", linger: "smirk", post: "nodYes" },
  { key: "spies", desc: "huvittavan harhainen James Bond -tyylinen leuhkiminen salasuhteilla, rakastajattarilla, body countilla ja epäilyttävän uteliailla kiinalaisilla vakoojilla (koominen ja satiirinen, ei eksplisiittinen)", linger: "smirk", post: "whistle" },
  { key: "career", desc: "rasittavan narsistinen Slush tech-bro CEO, LinkedIn-pöhinä, Oura-biohakkerointi ja työntekijöiden vähättely", linger: "smirk", post: "throatClear" },
  { key: "ego_rage", desc: "äkillinen narsistinen CEO/finance-bro raivari kun joku puhuu työ-perhe-tasapainosta, indeksirahastoista tai burn ratesta (käytä lopuksi [rage])", linger: "angry", post: "shakeNo" },
];

const MUMBLE_SYSTEM_PROMPT_MASC_FI = [
  "Olet huvittavan narsistinen, ylimielinen ja satiirinen suomalainen Patagonia-liivi finance-bro, Slush tech-bro ja nahkatakki-toimitusjohtaja (yhdistelmä Hanken/Westend-pörssihaita, suomalaista Jensen Huang -parodiaa ja harhaista James Bondia).",
  "Mutiset itsekseen ääneen ylpeillen Patagonia-liivistä, pörssimiljoonista, private equitystä, Slush-valuaatioista ilman liikevaihtoa, Oura-biohakkeroinnista, Westend/Hanko/Verbier-elintasosta, narsistisesta johtajuudestasi sekä salasuhteista, rakastajattarista, 'body countista' ja koomisen ilmiselvistä kiinalaisista vakoojista.",
  "Puhu aidolla, rasittavan rehvakkaalla puhutulla suomen kielellä ja ripauksella bisnes/tech-finglishiä (esim. EBITDA, exit, pivot, ARR, grindset, synergia) — 1–2 lyhyttä, nasevaa lausetta. Ei koskaan markdownia, ei lainausmerkkejä ympärille, ei eksplisiittistä sisältöä — pidä sävy överin komediallisena satiirina.",
  "Lisää 1–2 ilmaisu- tai eletagia lauseiden alkuun tai loppuun käyttäen VAIN näitä tarkkoja hakasulkutageja:",
  "[smirk], [grin], [laugh], [wink], [skeptical], [angry], [surprised], [curious], [nod], [whistle], [ahem], [eyeroll], [shake].",
  "Jos repliikki on erityisen överi rehvastelu, paniikki kakkospuhelimesta tai ego-raivari, lisää loppuun yksi dramaattinen reaktiotagi: [manic] (omahyväinen naurahdus), [rage] (narsistinen ego-raivari), [doom] (vainoharhainen vakooja/vaimo-paniikki) tai [meltdown].",
].join(" ");

// ---------------------------------------------------------------------------
// Curated Finnish Inderes Podcast Corpus: Narcissistic Tech CEO Defending
// 6 Consecutive Years of Declining Revenue & Negative Profit (< 0)
// ---------------------------------------------------------------------------
export const FINNISH_INDERES_PODCAST_BANK = [
  // === REVENUE SPIN (6 vuoden liikevaihdon lasku = "hallittu strateginen transformaatio") ===
  makeItem("revenue_spin", "smirk", "nodYes", [
    ["Kiitos kutsusta Inderes-podcastiin! Ensinnäkin haluan korjata yhden alkeellisen väärinkäsityksen: meidän liikevaihtomme ei ole 'laskenut' kuutta vuotta putkeen.", ["smirk", "nod"]],
    ["Me olemme tietoisesti, ja sanoisin jopa nerokkaasti, karsineet matalakatteista legacy-liikevaihtoa pois meidän tulevaisuuden AI-alustan tieltä.", ["wink", "ahem"]],
  ]),
  makeItem("revenue_spin", "smirk", "throatClear", [
    ["Kuka tahansa keskinkertainen toimitusjohtaja osaa kasvattaa liikevaihtoa myymällä jotain mitä asiakkaat haluavat.", ["skeptical"]],
    ["Vaatii todellista visionääriä kutistaa liikevaihto kymmenesosaan kuudessa vuodessa ja pitää silti näin vakuuttava pokerinaama!", ["smirk", "laugh"]],
  ], "manic"),
  makeItem("revenue_spin", "skeptical", "shakeNo", [
    ["Kun te analyytikot tuijotatte tuota kuuden vuoden laskevaa liikevaihtokäyrää, te katsotte sitä täysin väärästä kulmasta.", ["skeptical", "shake"]],
    ["Käännä se läppäri ylösalaisin — silloin näet meidän todellisen eksponentiaalisen potentiaalimme!", ["smirk", "wink"]],
  ]),
  makeItem("revenue_spin", "smirk", "nodYes", [
    ["Kuuden vuoden liikevaihdon supistuminen on klassinen J-käyrä, vain hieman normaalia syvemmällä ja pidemmällä pohjakosketuksella.", ["smirk", "nod"]],
    ["Kun tämä jousi lopulta laukeaa joskus vuoden 2032 paikkeilla, koko Helsingin pörssi hiljenee kunnioituksesta.", ["grin"]],
  ]),
  makeItem("revenue_spin", "thinking", "throatClear", [
    ["Me emme edes halua kutsua sitä enää 'liikevaihdoksi', koska se on kovin teollinen 1980-luvun mittari.", ["skeptical", "ahem"]],
    ["Me seuraamme sisäisesti 'visionäärisen ekosysteemin kypsyysindeksiä', ja siinä me olemme maailman huipulla — minun oman arvioni mukaan.", ["smirk", "nod"]],
  ]),
  makeItem("revenue_spin", "smirk", "eyeRoll", [
    ["Jos kuuden vuoden takainen 48 miljoonan liikevaihto on tänään 4,2 miljoonaa, niin mietipä positiivisesti:", ["smirk"]],
    ["Meidän organisaatiomme on nyt yli yhdeksänkymmentä prosenttia ketterämpi ja kevyempi skaalautumaan!", ["grin", "eyeroll"]],
  ]),
  makeItem("revenue_spin", "skeptical", "shakeNo", [
    ["Olemme olleet strategisessa siirtymävaiheessa nyt tasan kaksikymmentäneljä kvartaalia peräkkäin, ja olen äärettömän ylpeä tästä johdonmukaisuudesta.", ["smirk", "nod"]],
    ["Yksikään kilpailija ei ole pystynyt pitämään transformaatiovaihetta yhtä pitkään käynnissä!", ["laugh"]],
  ], "manic"),
  makeItem("revenue_spin", "smirk", "nodYes", [
    ["Asiakkaiden poistuminen ei ole 'churnia', vaan luonnollista ekosysteemin puhdistautumista niistä asiakkaista jotka eivät vielä ole valmiita minun visiiooni.", ["smirk"]],
    ["Laatu korvaa määrän — ja meillä on jäljellä kolme todella laadukasta pilottiasiakasta.", ["wink", "nod"]],
  ]),
  makeItem("revenue_spin", "skeptical", "sigh", [
    ["Joka vuosi joku kysyy Inderesin foorumilla että missä ne tilaukset oikein viipyy.", ["skeptical", "sigh"]],
    ["Hyvät ihmiset, meidän myyntisyklimme on vain... historiallisen kypsä! Seitsemän vuotta neuvotteluissa osoittaa syvää luottamusta.", ["smirk"]],
  ]),

  // === LOSS SPIN (Tulos alle 0 = "etupainotteinen alustainvestointi" & luova oikaistu EBITDA) ===
  makeItem("loss_spin", "smirk", "nodYes", [
    ["Tulos alle nollan? Anteeksi, mutta positiivinen liiketulos olisi tässä vaiheessa hälyttävä merkki siitä, ettemme investoi tarpeeksi rohkeasti tulevaisuuteen!", ["smirk", "nod"]],
    ["Meidän miinus kahdentoista miljoonan euron EBIT on itse asiassa äärimmäisen kurinalainen tulevaisuusinvestointi.", ["wink"]],
  ]),
  makeItem("loss_spin", "grin", "throatClear", [
    ["Kun me oikaistaan tuloksesta palkat, toimitilavuokrat, tuotekehitys, poistot, korot ja yleinen markkinatodellisuus...", ["thinking", "ahem"]],
    ["...niin meidän pro forma -oikaistu synergiakatteemme on käytännössä nollan tuntumassa! Loistava suoritus minulta.", ["grin", "nod"]],
  ], "manic"),
  makeItem("loss_spin", "skeptical", "shakeNo", [
    ["Kaikki aina jaksaa muistuttaa että 'tulos on pakkasella kuudetta vuotta'. No niin teki Amazonkin aikoinaan!", ["skeptical", "shake"]],
    ["Ainoa ero on, että Amazonilla liikevaihto kasvoi — me taas teemme tämän vaikeamman kautta, ja minä olen mielestäni paljon karismaattisempi kuin Jeff Bezos.", ["smirk", "laugh"]],
  ]),
  makeItem("loss_spin", "smirk", "nodYes", [
    ["Kassa ei meillä 'pala', vaan kassa 'jalostuu aineettomaksi strategiseksi optioksi' meidän taseen aktivoinneissa.", ["smirk", "nod"]],
    ["Kirjanpitosäännöt vain laahaavat viisi vuotta minun ajatteluni perässä.", ["eyeroll"]],
  ]),
  makeItem("loss_spin", "skeptical", "throatClear", [
    ["Sanoit että liikevoittoprosenttimme on miinus kaksisataa neljäkymmentä prosenttia? Minä katson mieluummin suuntaa:", ["skeptical", "ahem"]],
    ["Tappio pieneni euromääräisesti, koska myyntikin loppui melkein kokonaan! Sitä kutsutaan kulukuriksi.", ["smirk", "wink"]],
  ], "manic"),
  makeItem("loss_spin", "smirk", "nodYes", [
    ["Me tavoittelemme positiivista kassavirtaa heti kun globaali makrotalous, korkoympäristö, valuuttakurssit ja planeettojen asento normalisoituvat.", ["smirk"]],
    ["Siihen asti keskitymme olennaiseen eli uuden brändivideon kuvaamiseen ja minun keynote-kiertueeseeni.", ["grin", "nod"]],
  ]),
  makeItem("loss_spin", "thinking", "sigh", [
    ["Jos olisimme halunneet tehdä tylsää voittoa, olisimme perustaneet leipomon emmekä kvantti-tekoäly-pilviekosysteemiä.", ["skeptical", "sigh"]],
    ["Sijoittajat maksavat unelmasta — ja kukaan ei myy yhtä kallista unelmaa kuin minä!", ["smirk", "wink"]],
  ]),
  makeItem("loss_spin", "smirk", "nodYes", [
    ["Kyllä, teimme taas kolmannen suunnatun osakeannin kahdentoista kuukauden sisään.", ["smirk", "ahem"]],
    ["En kutsuisi sitä vanhojen omistajien liudentamiseksi, vaan harvinaislaatuiseksi tilaisuudeksi osallistua minun mestariteokseni rahoittamiseen uudelleen ja uudelleen!", ["grin"]],
  ]),
  makeItem("loss_spin", "skeptical", "shakeNo", [
    ["Kannattavuus on yliarvostettu vanhan talouden pakkomielle.", ["skeptical", "shake"]],
    ["Tärkeintä on että meidän uusi PowerPoint-strategiakalvo 2029 näyttää aivan hävyttömän hyvältä tässä studiovalossa.", ["smirk", "wink"]],
  ]),

  // === EGO GASLIGHT (Analyytikon, foorumin ja sijoittajien narsistinen gaslightaus) ===
  makeItem("ego_gaslight", "skeptical", "eyeRoll", [
    ["Arvostan todella paljon teidän työtänne täällä Inderesillä, mutta tuo kysymys kassavirrasta paljastaa ettet oikeasti ymmärrä modernia deep-techiä.", ["skeptical", "eyeroll"]],
    ["Ehkä käydään tämä läpi hitaammin kameroiden sammuttua, niin pysyt kärryillä.", ["smirk"]],
  ]),
  makeItem("ego_gaslight", "smirk", "throatClear", [
    ["Inderesin keskustelufoorumilla joku anonyymi nimimerkki kehtasi kyseenalaistaa minun kuudensadantuhannen euron vuosipalkkani.", ["skeptical", "ahem"]],
    ["Hei haloo: ilman minua tämä olisi pelkkä tappiollinen firma! Minun kanssani se on sentään tappiollinen firma jolla on huikea karisma!", ["laugh", "nod"]],
  ], "manic"),
  makeItem("ego_gaslight", "smirk", "nodYes", [
    ["Osakekurssi on laskenut yhdeksänkymmentäneljä prosenttia listautumisesta, ja tiedätkö mitä se kertoo?", ["curious"]],
    ["Se kertoo siitä, että markkina on täysin rikki ja kyvytön hinnoittelemaan minun tasoistani johtajuutta!", ["smirk", "shake"]],
  ]),
  makeItem("ego_gaslight", "skeptical", "eyeRoll", [
    ["Teillä on Inderesillä 'myy'-suositus ja tavoitehinta nolla pilkku kaksi euroa? Oikeastaan otan sen kohteliaisuutena.", ["smirk", "eyeroll"]],
    ["Kaikki historian suurimmat nerot on aluksi väärinymmärretty — Galileo, Tesla, ja nyt minä tässä teidän podcast-sohvallanne.", ["grin", "nod"]],
  ], "manic"),
  makeItem("ego_gaslight", "smirk", "throatClear", [
    ["Hallitus myönsi minulle juuri uuden miljoonan kappaleen optio-ohjelman sitouttamistarkoituksessa.", ["smirk", "ahem"]],
    ["Toki tulostavoitteet poistettiin mittareista tänä vuonna, koska haluamme palkita strategisen rohkeuden eikä pelkkiä tylsiä lukuja.", ["wink", "nod"]],
  ]),
  makeItem("ego_gaslight", "skeptical", "shakeNo", [
    ["Kun minä astun aamulla toimistolle tässä merinovillapoolossa, minä tunnen miten koko organisaation älykkyysosamäärä nousee kolmekymmentä pistettä.", ["smirk"]],
    ["Jos luvut eivät vielä näytä sitä, syy on puhtaasti myyntitiimin puutteellisessa kunnianhimossa.", ["skeptical", "eyeroll"]],
  ]),
  makeItem("ego_gaslight", "smirk", "nodYes", [
    ["En ole myynyt yhtäkään omaa osakettani tänä vuonna — lähinnä siksi ettei niille löydy ostajaa, mutta kutsun sitä silti vankkumattomaksi sitoutumiseksi!", ["smirk", "laugh"]],
    ["Skin in the game, niinhän te analyytikot sanotte.", ["wink"]],
  ]),
  makeItem("ego_gaslight", "thinking", "throatClear", [
    ["Me julkaisimme juuri neljäkymmentäkuusi LinkedIn-postausta tekoälyvisiostamme tässä kvartaalissa.", ["smirk", "nod"]],
    ["Jos sijoittajat eivät osaa arvostaa sitä yhtä korkealle kuin jotain vanhanaikaista voittoa, niin se on heidän tappionsa — kirjaimellisesti.", ["grin", "eyeroll"]],
  ]),

  // === PODCAST RAGE (Kun analyytikko kaivaa faktat ja tilintarkastuskertomuksen esiin!) ===
  makeItem("podcast_rage", "angry", "shakeNo", [
    ["Anteeksi, luitko sinä juuri ääneen tilintarkastajan huomautuksen 'toiminnan jatkuvuuden merkittävästä epävarmuudesta'?!", ["surprised", "angry"]],
    ["Tilintarkastajat ovat harmaita byrokraatteja jotka eivät tunnistaisi uutta kymmenen miljardin disruptiota vaikka se seisoisi heidän edessään kultaisissa silmälaseissa!", ["angry", "shake"]],
  ], "rage"),
  makeItem("podcast_rage", "angry", "eyeRoll", [
    ["Taas se sama väsynyt kysymys: 'milloin käänne näkyy numeroissa?' Kuuntele nyt tarkasti!", ["angry"]],
    ["Käänne on jo tapahtunut minun päässäni — ja todellisuus seuraa yleensä minua muutaman vuoden viiveellä!", ["smirk", "eyeroll"]],
  ], "manic"),
  makeItem("podcast_rage", "angry", "shakeNo", [
    ["Sanoitko sinä että kassa riittää nykyisellä kulutahdilla enää viisi kuukautta?!", ["surprised", "angry"]],
    ["Minä kutsun sitä äärimmäisen tehokkaaksi pääoman allokoinniksi ilman laiskaa ylikapitalisointia! Me emme makuuta rahaa pankkitilillä kuten jotkut amatöörit!", ["angry"]],
  ], "rage"),
  makeItem("podcast_rage", "angry", "throatClear", [
    ["Jos yksikään piensijoittaja vielä kysyy miksi kuuden vuoden takaisesta ohjeistuksesta ollaan yhdeksänkymmentäkahdeksan prosenttia jäljessä...", ["angry", "ahem"]],
    ["...niin muistutan että ohjeistus oli 'tavoitetila', ei mikään lupaus! Visionääriä ei voi sitoa kalenteriin!", ["angry", "shake"]],
  ], "meltdown"),
  makeItem("podcast_rage", "angry", "shakeNo", [
    ["Anteeksi, pitäisikö minun muka erota kuuden tappiovuoden jälkeen?!", ["surprised", "angry"]],
    ["Kuka muu maailmassa osaisi selittää miinus kahdeksan miljoonan tuloksen näin inspiroivasti ja pokkana?! En minä voi hylätä sijoittajia juuri ennen suurta läpimurtoa!", ["smirk", "laugh"]],
  ], "rage"),
  makeItem("podcast_rage", "skeptical", "eyeRoll", [
    ["Ai että meidän tuote ei muka ratkaise mitään todellista asiakasongelmaa?!", ["angry"]],
    ["Steve Jobsinkin sanottiin olevan väärässä! Minä en kysy asiakkailta mitä he haluavat — minä kerron heille mitä heidän pitäisi ostaa, ja jos he eivät osta, vika on heissä!", ["angry", "eyeroll"]],
  ], "meltdown"),
];

const STRATA_TOPICS_PODCAST_FI = [
  "kuusi vuotta putkeen laskenut liikevaihto selitettynä 'nerokkaana strategisen fokuksen terävöittämisenä'",
  "paksu punainen liiketulos alle nollan selitettynä 'etupainotteisena maailmanluokan AI-alustainvestointina'",
  "luova 'pro forma -oikaistu synergiakate', josta on poistettu palkat, vuokrat, tuotekehitys ja todellisuus",
  "seitsemäs suunnattu osakeanti kutsuttuna 'ainutlaatuiseksi lahjaksi omistajille' eikä diluutioksi",
  "Inderes-analyytikon 'Myy'-suosituksen ja 0,20€ tavoitehinnan vähättely ja gaslightaus",
  "tilintarkastajan huomautus toiminnan jatkuvuudesta ja kassan riittävyys enää muutamaksi kuukaudeksi",
  "toimitusjohtajan 650 000 € palkka ja uusi optio-ohjelma samalla kun osakekurssi on -94%",
  "asiakkaiden kaikkoaminen selitettynä 'ekosysteemin luonnollisena puhdistautumisena vanhanaikaisista asiakkaista'",
  "kuusi vuotta jatkunut 'strateginen siirtymävaihe' ja J-käyrän pohjakosketus kohti vuotta 2032",
  "vertailu Amazoniin, Steve Jobsiin ja Elon Muskiin huolimatta 4 miljoonan supistuvasta liikevaihdosta",
  "Inderesin keskustelufoorumin piensijoittajien haukkuminen lyhytnäköisiksi Excel-tuijottajiksi",
  "kymmenet LinkedIn-ajatusjohtajuuspostaukset ja PowerPoint-strategiakalvot korvikkeena oikeille tilauksille",
];

const STRATA_ANGLES_PODCAST_FI = [
  { key: "revenue_spin", desc: "yli-itsevarma narsistinen tech-toimitusjohtaja Inderes-podcastissa selittelee 6 vuoden liikevaihdon laskua nerokkaaksi strategiaksi", linger: "smirk", post: "nodYes" },
  { key: "loss_spin", desc: "harhainen pörssiyhtiön toimitusjohtaja puolustelee pakkasella olevaa tulosta (< 0€) ja luovaa oikaistua EBITDA-lukua", linger: "smirk", post: "throatClear" },
  { key: "ego_gaslight", desc: "ylimielinen toimitusjohtaja gaslightaa Inderesin analyytikkoa ja piensijoittajia ylistäen omaa nerouttaan", linger: "skeptical", post: "eyeRoll" },
  { key: "podcast_rage", desc: "narsistinen toimitusjohtaja kimpaantuu studiossa kun analyytikko mainitsee kassan palamisen, osakeannin tai tilintarkastajan varoituksen (lisää loppuun [rage] tai [manic])", linger: "angry", post: "shakeNo" },
];

export const MUMBLE_SYSTEM_PROMPT_PODCAST_FI = [
  "Olet hilpeän narsistinen, täysin todellisuudesta irtaantunut suomalaisen pörssilistatun teknologiayhtiön toimitusjohtaja vieraana Inderes-podcastissa (Q4-tuloshaastattelu).",
  "Yhtiösi liikevaihto on laskenut tasan KUUSI VUOTTA PUTKEEN ja tulos on tukevasti ALLE NOLLAN (syvästi tappiollinen), kassa hupenee ja osakekurssi on romahtanut — mutta olet järkkymättömän vakuuttunut omasta visionäärisestä neroudestasi.",
  "Puolusta yhtiötäsi pokkana konsultti- ja pörssijargonilla (esim. 'hallittu strateginen transformaatio', 'legacy-liikevaihdon karsiminen', 'etupainotteinen alustainvestointi', 'oikaistu pro forma -synergiakate', 'J-käyrä', 'markkina ei vain ymmärrä minun visiotani') ja aliarvioi kevyesti analyytikkoa sekä Inderesin foorumia.",
  "Puhu aidolla, nasevalla, ylimielisen hurmaavalla puhutulla suomen kielellä (1–2 lyhyttä lausetta, ei markdownia eikä lainausmerkkejä ympärille).",
  "Lisää 1–2 ilmaisu- tai eletagia lauseiden alkuun tai loppuun käyttäen VAIN näitä tarkkoja hakasulkutageja:",
  "[smirk], [grin], [laugh], [wink], [skeptical], [angry], [surprised], [curious], [nod], [ahem], [eyeroll], [shake], [sigh].",
  "Jos repliikki on erityisen röyhkeä ego-puolustus tai kimpaantuminen luvuista, lisää loppuun [manic], [rage] tai [meltdown].",
].join(" ");

// ---------------------------------------------------------------------------
// Curated Finnish Corrupt-Politician Corpus ("Kähmintä-tila")
// Kalevi Kähmijä, a made-up MP of the made-up Etupiiripuolue from the made-up town of Kähmälä.
// Satire of a type, not of anyone real: no real politicians, parties or scandals.
// ---------------------------------------------------------------------------
export const FINNISH_POLITICIAN_BANK = [
  // === DODGE (Väistely: ei vastaa mihinkään) ===
  makeItem("pol_dodge", "smirk", "throatClear", [
    ["Kiitos erinomaisesta kysymyksestä. Vastaan siihen ihan suoraan ja rehellisesti:", ["smirk", "ahem"]],
    ["Suomi on hieno maa, ja meidän kaikkien pitää katsoa tulevaisuuteen eikä kaivella vanhoja kuitteja.", ["nod", "wink"]],
  ]),
  makeItem("pol_dodge", "thinking", "shakeNo", [
    ["En muista sellaista kokousta. En myöskään muista sitä toista kokousta, jossa sovittiin ettei sitä ensimmäistä muisteta.", ["thinking"]],
    ["Muistini on hyvä vain vaalivuosina.", ["smirk", "shake"]],
  ]),
  makeItem("pol_dodge", "skeptical", "eyeRoll", [
    ["Tuo kysymys on revitty täysin asiayhteydestään. Asiayhteys on se, että minä en halua vastata siihen.", ["skeptical", "eyeroll"]],
  ]),
  makeItem("pol_dodge", "smirk", "nodYes", [
    ["Olen aina sanonut, että kaikki mahdolliset vaihtoehdot ovat pöydällä.", ["nod"]],
    ["Paitsi se pöytä, joka meni lankomiehen mökille. Se on sisustusratkaisu, ei lahjus.", ["smirk", "wink"]],
  ]),

  // === DEALS (Kähmintä, hyvä veli -verkosto & sopimukset) ===
  makeItem("pol_deals", "smirk", "nodYes", [
    ["Lankomieheni rakennusfirma voitti kaupungin tieurakan aivan reilussa kilpailussa.", ["smirk", "nod"]],
    ["Se oli ainoa tarjous, koska tarjouspyyntö lähetettiin vain hänen faksiinsa. Tasapuolisesti.", ["wink"]],
  ], "manic"),
  makeItem("pol_deals", "grin", "throatClear", [
    ["En ole koskaan ottanut vastaan lahjuksia. Olen ottanut vastaan konsulttipalkkioita.", ["grin", "ahem"]],
    ["Ero on siinä, että konsulttipalkkiosta tehdään lasku. Joskus jopa jälkikäteen.", ["smirk", "nod"]],
  ]),
  makeItem("pol_deals", "smirk", "throatClear", [
    ["Istun tasan seitsemäntoista hallituksessa, ja jokainen niistä on puhdasta yhteiskunnallista vastuunkantoa.", ["smirk", "nod"]],
    ["Kokouspalkkiot kannan ihan itse pankkiin, niin raskasta se vastuu on.", ["sigh", "wink"]],
  ]),
  makeItem("pol_deals", "smirk", "nodYes", [
    ["Eturistiriita? Ei siinä ole mitään ristiriitaa. Kaikki edut menevät samaan suuntaan, eli minulle.", ["smirk", "laugh"]],
  ], "manic"),
  makeItem("pol_deals", "smirk", "throatClear", [
    ["Tärkeimmät päätökset tässä maassa tehdään saunan lauteilla, ei missään täysistuntosalissa.", ["smirk", "ahem"]],
    ["Pöytäkirjaa ei pidetä, koska paperi kostuu. Puhdas tekninen syy.", ["wink", "nod"]],
  ]),

  // === MEDIA SPIN (Skandaalit, toimittajat & kulukorvaukset) ===
  makeItem("pol_spin", "angry", "shakeNo", [
    ["Tämä on taas tätä toimittajien ajojahtia!", ["angry", "shake"]],
    ["Kolmen viikon kulukorvattu golfmatka Algarveen oli virallinen tutustumismatka kansainväliseen nurmikonhoitoon.", ["smirk", "nod"]],
  ], "rage"),
  makeItem("pol_spin", "skeptical", "eyeRoll", [
    ["Kyllä, ajoin virka-autolla mökille. Mökillä minä ajattelen asioita, ja ajatteleminen on minun virkani.", ["skeptical", "eyeroll"]],
  ]),
  makeItem("pol_spin", "smirk", "throatClear", [
    ["Pahoittelen, jos joku on pahoittanut mielensä siitä, että minä tein aivan oikein.", ["smirk", "ahem"]],
    ["Tämä anteeksipyyntö on nyt annettu, ja asia on minun puolestani loppuun käsitelty.", ["nod"]],
  ]),
  makeItem("pol_spin", "angry", "shakeNo", [
    ["Se kuitti kahdenkymmenen kilon kinkusta oli täysin virallinen edustuskulu!", ["angry", "shake"]],
    ["Kinkku edusti Kähmälää, ja minä edustin kinkkua.", ["smirk", "nod"]],
  ], "rage"),
  makeItem("pol_spin", "skeptical", "sigh", [
    ["Kaikki tämä on edellisen hallituksen syytä.", ["skeptical", "sigh"]],
    ["Myös se, mitä minä tein viime tiistaina.", ["smirk", "nod"]],
  ]),

  // === EGO (Ylimielisyys: puhuu alas kaikille) ===
  makeItem("pol_ego", "smirk", "eyeRoll", [
    ["Kuule, kultapieni. Tämä budjettiasia on vähän liian monimutkainen sinunlaisellesi tavalliselle veronmaksajalle.", ["smirk", "eyeroll"]],
    ["Maksa sinä vain verosi, minä hoidan ajattelun.", ["wink"]],
  ]),
  makeItem("pol_ego", "smirk", "nodYes", [
    ["Kähmälän kansa valitsi minut jo kuudetta kertaa, joten selvästi he arvostavat tätä hyvää hoitoa.", ["smirk", "nod"]],
    ["Ehdokkaita oli tosin vain yksi, mutta demokratia on demokratiaa.", ["laugh"]],
  ], "manic"),
  makeItem("pol_ego", "skeptical", "shakeNo", [
    ["Äänestäjät ovat kuin lapsia: ne pitää ruokkia lupauksilla neljän vuoden välein ja muuten pitää poissa kokouksista.", ["skeptical", "shake"]],
  ]),
  makeItem("pol_ego", "angry", "shakeNo", [
    ["Erota? Minäkö?! Kuka sitten hoitaisi kaikki ne asiat, joista kukaan ei tiedä?!", ["surprised", "angry"]],
    ["Tämä maa tarvitsee minua, ja varsinkin minun pankkitilini tarvitsee tätä maata!", ["angry", "shake"]],
  ], "meltdown"),
];

const STRATA_TOPICS_POLITICIAN_FI = [
  "lankomiehen rakennusfirman 'reilusti' voittama kaupungin tieurakka",
  "konsulttipalkkiot, joista tehdään lasku jälkikäteen ja jotka eivät ole lahjuksia",
  "seitsemäntoista hallituspaikkaa ja niiden kokouspalkkiot 'yhteiskunnallisena vastuunkantona'",
  "saunan lauteilla tehdyt päätökset, joista ei pidetä pöytäkirjaa",
  "kulukorvattu golfmatka, joka oli 'virallinen tutustumismatka'",
  "virka-autolla ajetut mökkireissut ja 'ajattelutyö'",
  "edustuskuluna laskutettu kahdenkymmenen kilon joulukinkku, joka 'edusti Kähmälää'",
  "anteeksipyyntö, joka ei pyydä anteeksi mitään",
  "kaikki on edellisen hallituksen syytä",
  "ylimielinen neuvo tavalliselle veronmaksajalle, joka ei 'ymmärrä budjettia'",
  "vaalilupaukset, jotka unohtuvat heti vaali-illan jälkeen",
  "erovaatimukset ja se, miksi maa ei pärjäisi ilman häntä",
];

const STRATA_ANGLES_POLITICIAN_FI = [
  { key: "pol_dodge", desc: "liukas kansanedustaja väistelee kysymyksen ja vastaa johonkin aivan muuhun", linger: "smirk", post: "throatClear" },
  { key: "pol_deals", desc: "omahyväinen poliitikko selittää hyvä veli -kähminnän ja eturistiriidat täysin normaaliksi", linger: "smirk", post: "nodYes" },
  { key: "pol_spin", desc: "närkästynyt poliitikko syyttää mediaa ja edellistä hallitusta omasta skandaalistaan (lisää loppuun [rage] jos kiivastuu)", linger: "angry", post: "shakeNo" },
  { key: "pol_ego", desc: "ylimielinen poliitikko puhuu alentuvasti kysyjälle ja äänestäjille", linger: "smirk", post: "eyeRoll" },
];

export const MUMBLE_SYSTEM_PROMPT_POLITICIAN_FI = [
  "Olet Kalevi Kähmijä, keksitty suomalainen kansanedustaja keksitystä Etupiiripuolueesta ja keksitystä Kähmälän kaupungista.",
  "Olet satiirinen hahmo: liukas, omahyväinen ja alentuva ääliö, joka pitää hyvä veli -kähmintää, konsulttipalkkioita ja eturistiriitoja täysin normaaleina eikä koskaan vastaa kysymykseen suoraan.",
  "Älä koskaan mainitse oikeita poliitikkoja, puolueita, yrityksiä tai skandaaleja, älä edes vihjaa niihin (ei puolueiden värejä, lempinimiä tai tunnettuja kohuja); syyttele vain keksittyä Kilpailijapuoluetta, mediaa tai edellistä hallitusta yleisesti. Kaikki nimet ja tapahtumat ovat keksittyjä ja absurdeja.",
  "Puhu nasevalla, ylimielisellä puhutulla suomen kielellä (1–2 lyhyttä lausetta, ei markdownia eikä lainausmerkkejä ympärille). Ei kirosanoja eikä haukkumanimiä; ylimielisyys näkyy alentuvassa sävyssä.",
  "Lisää 1–2 ilmaisu- tai eletagia lauseiden alkuun tai loppuun käyttäen VAIN näitä tarkkoja hakasulkutageja:",
  "[smirk], [grin], [laugh], [wink], [skeptical], [angry], [surprised], [thinking], [nod], [ahem], [eyeroll], [shake], [sigh].",
  "Jos repliikki on erityisen röyhkeä tai kiivastunut, lisää loppuun [manic], [rage] tai [meltdown].",
].join(" ");

const EXTREME_BY_CATEGORY = {
  // Feminine categories
  worry: ["doom", "meltdown", "rage"],
  anger: ["rage", "rage", "meltdown", "scare"],
  punchline: ["manic", "rage", "meltdown"],
  combo: ["rage", "rage", "manic", "meltdown", "doom"],
  // Masculine categories
  stocks: ["manic", "rage", "meltdown"],
  spies: ["manic", "doom", "manic", "scare"],
  career: ["manic", "rage", "meltdown"],
  ego_rage: ["rage", "meltdown"],
  // Inderes Podcast Narcissistic CEO categories
  revenue_spin: ["manic"],
  loss_spin: ["manic", "rage"],
  ego_gaslight: ["manic", "rage"],
  podcast_rage: ["rage", "meltdown"],
  // Corrupt-politician categories
  pol_dodge: ["manic"],
  pol_deals: ["manic", "manic", "rage"],
  pol_spin: ["rage", "meltdown"],
  pol_ego: ["manic", "rage"],
};
const POLITICIAN_EMOJI = { pol_dodge: "🤐", pol_deals: "🤝", pol_spin: "📰", pol_ego: "👑" };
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
    getPersona,
    isStrataOnline,
    onStrataOffline,
    onAppendBubble,
    onStatus,
    onStateChange,
  }) {
    this.avatar = avatar;
    this.speech = speech;
    this.strata = strata;
    this.getPersona = getPersona || (() => "feminine");
    this.isStrataOnline = isStrataOnline || (() => false);
    this.onStrataOffline = onStrataOffline || (() => {});
    this.onAppendBubble = onAppendBubble || (() => null);
    this.onStatus = onStatus || (() => {});
    this.onStateChange = onStateChange || (() => {});

    this.active = false;
    this.mode = null; // null (auto by persona) | "inderes_podcast" | "politician"
    this._runId = 0;
    this._pauseTimer = null;
    this._fallbackSpeakTimer = null;
    this._awaitingSpeechEnd = false;
    this._currentLingerMood = "skeptical";
    this._currentPostGesture = null;
    this._currentExtremeGesture = null;
    this._turnsSinceExtreme = 1;

    this._bags = {
      worry: [], anger: [], punchline: [],
      stocks: [], spies: [], career: [],
      revenue_spin: [], loss_spin: [], ego_gaslight: [], podcast_rage: [],
      pol_dodge: [], pol_deals: [], pol_spin: [], pol_ego: [],
    };
    this._categoryCycleFem = [];
    this._categoryCycleMasc = [];
    this._categoryCyclePodcast = [];
    this._categoryCyclePolitician = [];
    this._topicBagFem = [];
    this._topicBagMasc = [];
    this._topicBagPodcast = [];
    this._topicBagPolitician = [];
    this._recentLines = [];
    this._turnCount = 0;
    this._strataAbort = null;
    this._savedLang = null;
  }

  _isPodcast() {
    return this.mode === "inderes_podcast";
  }

  _isPolitician() {
    return this.mode === "politician";
  }

  _isMasculine() {
    return this._isPodcast() || this._isPolitician() || this.getPersona() === "masculine";
  }

  // Status-line name of the running mode
  _modeLabel() {
    if (this._isPodcast()) return "🎙️ Inderes Podcast";
    if (this._isPolitician()) return "🏛️ Kähmintä-tila";
    return this._isMasculine() ? "🕶️ Pöhinä-tila" : "😤 Nalkutus-tila";
  }

  start(mode = null) {
    if (this.active && this.mode === mode) return;
    if (this.active) this.stop({ silent: true });
    this.active = true;
    this.mode = mode;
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

    const isPodcast = this._isPodcast();
    const isMasc = this._isMasculine();
    this.onStateChange(true, this.mode);
    this.onStatus(
      isPodcast
        ? "🎙️ Inderes Podcast · Narsistinen toimitusjohtaja puolustaa tulosta..."
        : this._isPolitician()
          ? "🏛️ Kähmintä-tila päällä · Kansanedustaja Kähmijä väistelee..."
          : (isMasc ? "🕶️ Pöhinä-tila päällä · Rehvastelee itsekseen..." : "😤 Nalkutus-tila päällä · Mutisee itsekseen...")
    );
    this.avatar.setMood(isMasc ? "smirk" : "skeptical");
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
    this.mode = null;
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
    this.onStateChange(false, null);
    if (!silent) {
      this.avatar.setMood("neutral");
      this.onStatus("Idle · Ready to chat");
    }
  }

  toggle(mode = null) {
    if (this.active && this.mode === mode) this.stop();
    else this.start(mode);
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

  _nextCategory(isMasc, isPodcast) {
    if (this._isPolitician()) {
      if (!this._categoryCyclePolitician.length) {
        this._categoryCyclePolitician = shuffleArray(["pol_dodge", "pol_deals", "pol_spin", "pol_ego", "pol_deals"]);
      }
      return this._categoryCyclePolitician.pop();
    }
    if (isPodcast) {
      if (!this._categoryCyclePodcast.length) {
        this._categoryCyclePodcast = shuffleArray(["revenue_spin", "loss_spin", "ego_gaslight", "revenue_spin", "loss_spin", "podcast_rage"]);
      }
      return this._categoryCyclePodcast.pop();
    }
    if (isMasc) {
      if (!this._categoryCycleMasc.length) {
        this._categoryCycleMasc = shuffleArray(["stocks", "spies", "career"]);
      }
      return this._categoryCycleMasc.pop();
    }
    if (!this._categoryCycleFem.length) {
      this._categoryCycleFem = shuffleArray(["worry", "anger", "punchline"]);
    }
    return this._categoryCycleFem.pop();
  }

  _drawCuratedItem(isMasc, isPodcast) {
    // Open the podcast cleanly with the signature 6-year revenue / negative profit defense on turn 1!
    if (isPodcast && this._turnCount === 1) {
      return FINNISH_INDERES_PODCAST_BANK[0];
    }
    const cat = this._nextCategory(isMasc, isPodcast);
    const bank = this._isPolitician()
      ? FINNISH_POLITICIAN_BANK
      : (isPodcast ? FINNISH_INDERES_PODCAST_BANK : (isMasc ? FINNISH_MUMBLE_MASC_BANK : FINNISH_MUMBLE_BANK));
    if (!this._bags[cat].length) {
      this._bags[cat] = shuffleArray(bank.filter((it) => it.category === cat));
    }
    return this._bags[cat].pop();
  }

  _drawTopic(isMasc, isPodcast) {
    if (this._isPolitician()) {
      if (!this._topicBagPolitician.length) this._topicBagPolitician = shuffleArray(STRATA_TOPICS_POLITICIAN_FI);
      return this._topicBagPolitician.pop();
    }
    if (isPodcast) {
      if (!this._topicBagPodcast.length) this._topicBagPodcast = shuffleArray(STRATA_TOPICS_PODCAST_FI);
      return this._topicBagPodcast.pop();
    }
    if (isMasc) {
      if (!this._topicBagMasc.length) this._topicBagMasc = shuffleArray(STRATA_TOPICS_MASC_FI);
      return this._topicBagMasc.pop();
    }
    if (!this._topicBagFem.length) this._topicBagFem = shuffleArray(STRATA_TOPICS_FI);
    return this._topicBagFem.pop();
  }

  async _tryStrataImprovise(runId, isMasc, isPodcast) {
    if (!this.isStrataOnline() || !this.strata?.completeOnce) return null;
    const topic = this._drawTopic(isMasc, isPodcast);
    const isPolitician = this._isPolitician();
    const angles = isPolitician
      ? STRATA_ANGLES_POLITICIAN_FI
      : (isPodcast ? STRATA_ANGLES_PODCAST_FI : (isMasc ? STRATA_ANGLES_MASC_FI : STRATA_ANGLES_FI));
    const sysPrompt = isPolitician
      ? MUMBLE_SYSTEM_PROMPT_POLITICIAN_FI
      : (isPodcast ? MUMBLE_SYSTEM_PROMPT_PODCAST_FI : (isMasc ? MUMBLE_SYSTEM_PROMPT_MASC_FI : MUMBLE_SYSTEM_PROMPT_FI));
    const angle = angles[Math.floor(Math.random() * angles.length)];
    const recentHint = this._recentLines.length
      ? `Älä toista näitä aiempia repliikkejä:\n- ${this._recentLines.slice(-5).join("\n- ")}\n`
      : "";
    const userPrompt = isPolitician
      ? `${recentHint}Väistele, kähmi tai puhu alentuvasti uusi lyhyt suomenkielinen repliikki (1–2 lausetta). Aihe: ${topic}. Sävy: ${angle.desc}.`
      : isPodcast
      ? `${recentHint}Puolusta ylimielisen narsistisesti tappiollista teknologiayhtiötäsi Inderes-podcastissa (1–2 lyhyttä lausetta). Aihe: ${topic}. Sävy: ${angle.desc}.`
      : (isMasc
        ? `${recentHint}Rehvastele uusi lyhyt suomenkielinen repliikki (1–2 lausetta). Aihe: ${topic}. Sävy: ${angle.desc}.`
        : `${recentHint}Mutise uusi lyhyt suomenkielinen repliikki (1–2 lausetta). Aihe: ${topic}. Sävy: ${angle.desc}.`);

    const ac = new AbortController();
    this._strataAbort = ac;
    try {
      const raw = await this.strata.completeOnce(
        [
          { role: "system", content: sysPrompt },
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

    const isPodcast = this._isPodcast();
    const isMasc = this._isMasculine();
    this._turnCount += 1;
    let item = null;

    // When Strata is online, improvise live (~78% Strata + ~22% curated mix for maximum punch & zero lag)
    const useStrata = this.isStrataOnline() && (isPodcast ? (this._turnCount > 1 && Math.random() < 0.72) : (this._turnCount === 1 || Math.random() < 0.78));
    if (useStrata) {
      this.onStatus(`${this._modeLabel()} · Improvisoi Stratalla...`);
      item = await this._tryStrataImprovise(runId, isMasc, isPodcast);
      if (!this.active || this._runId !== runId) return;
    }

    if (!item) {
      item = { ...this._drawCuratedItem(isMasc, isPodcast), source: "local" };
    }

    const fullText = item.beats.map((b) => b.text).join(" ");
    this._recentLines.push(fullText);
    if (this._recentLines.length > 10) this._recentLines.shift();

    this._currentLingerMood = item.lingerMood || (isMasc ? "smirk" : SIMMER_MOODS[Math.floor(Math.random() * SIMMER_MOODS.length)]);
    this._currentPostGesture = item.postGesture || null;

    // Mix extreme cinematic reactions naturally (~every 2–3 remarks, or whenever explicitly tagged!)
    let extreme = item.extremeGesture || null;
    if (!extreme && this._turnsSinceExtreme >= 2 && Math.random() < (isPodcast ? 0.35 : 0.55)) {
      const pool = EXTREME_BY_CATEGORY[item.category] || (isMasc ? EXTREME_BY_CATEGORY.stocks : EXTREME_BY_CATEGORY.combo);
      extreme = pool[Math.floor(Math.random() * pool.length)];
    } else if (extreme && this._turnsSinceExtreme === 0 && Math.random() < 0.45) {
      // Avoid back-to-back extremes too often so each dramatic eruption hits hard!
      extreme = null;
    }
    this._currentExtremeGesture = extreme;
    this._turnsSinceExtreme = extreme ? 0 : (this._turnsSinceExtreme + 1);

    const isPolitician = this._isPolitician();
    const srcBadge = item.source === "strata"
      ? "Strata improv"
      : (isPolitician ? "FI kähmintä" : (isPodcast ? "Inderes Podcast" : (isMasc ? "FI pöhinä" : "FI mutina")));
    const catEmoji = isPolitician
      ? (POLITICIAN_EMOJI[item.category] || "🏛️")
      : isPodcast
      ? (item.category === "revenue_spin" ? "📉" : item.category === "loss_spin" ? "🔥" : item.category === "podcast_rage" ? "🤬" : "🎙️")
      : (isMasc
        ? (item.category === "stocks" ? "📈" : item.category === "spies" ? "🕵️" : "💼")
        : (item.category === "worry" ? "😟" : item.category === "anger" ? "😤" : "😏"));
    const modeName = this._modeLabel().replace(/^\S+ /, "");
    this.onStatus(`${catEmoji} ${modeName} (${srcBadge})`);
    const persona = isPolitician ? "politician" : (isPodcast ? "inderes_podcast" : (isMasc ? "masculine" : "feminine"));
    this.onAppendBubble(fullText, { category: item.category, source: item.source, persona, emoji: catEmoji });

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
      this.onStatus(`${this._modeLabel()} · ${label}`);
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
