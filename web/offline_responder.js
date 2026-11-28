/**
 * Offline In-Character Conversational Responder
 *
 * Keeps interactive voice & text chat genuinely fun, expressive, and responsive even when
 * no external LLM (Strata / OpenAI / Groq / OpenRouter / Ollama) is configured or reachable.
 * Matches active persona (Feminine disgruntled-wife vs Masculine Patagonia-vest finance/tech-bro)
 * and active language (Finnish / English), emitting synchronized [expression]/[gesture] cues!
 */
import { extractExpressionCues } from "./strata_client.js?v=cues4";

const recentPicked = new Map();

function pickFresh(bucketKey, list) {
  const prev = recentPicked.get(bucketKey);
  const pool = list.length > 1 && prev !== undefined ? list.filter((_, i) => i !== prev) : list;
  const choice = pool[Math.floor(Math.random() * pool.length)];
  recentPicked.set(bucketKey, list.indexOf(choice));
  return choice;
}

const RULES_FEM_FI = [
  {
    key: "greet",
    re: /\b(moi|hei|terve|moikka|moro|huomenta|iltaa|päivää)\b/i,
    replies: [
      "[skeptical] No moi moi! Kiva kun vihdoin huomasit että minäkin olen täällä. [eyeroll] Mitäs asiaa nyt oli?",
      "[sigh] Ai hei vaan... juuri tässä mietin kuka nuo tiskit meinaa tiskata, mutta kerro toki ensin sinun tärkeä asiasi. [smirk]",
      "[soft_smile] No terve! Onneksi sentään tervehdit — se on jo enemmän kuin eilen. [wink]",
      "[smirk] Oho, elonmerkkejä! Minähän jo luulin että olet muuttanut pysyvästi siihen sohvan nurkkaan. [eyeroll]",
      "[skeptical] Terve terve! Tulitko tarjoamaan apua vai kyselemään taas missä sinun puhtaat sukkasi ovat? [smirk]",
    ],
  },
  {
    key: "how",
    re: /\b(mitä kuuluu|miten menee|kuinka voit|ootko kunnossa|oletko kunnossa|mikä sulla on)\b/i,
    replies: [
      "[angry] Ai 'mikä sulla on'? Ei mikään! Kunhan tässä listaan päässäni kolmekymmentä pientä asiaa. [smirk] Mutta jatka vain!",
      "[sad] Kiitos kysymästä — niska on jumissa, sähkölasku nousi ja pyykit odottaa koneessa, [smirk] mutta muuten menee ihan loistavasti! [sigh]",
      "[skeptical] No mitäs tässä, pyöritän tätä koko huushollia pelkällä tahdonvoimalla ja kahvilla. [eyeroll]",
      "[smirk] Ihan täysin tasapainossa! Tämä oikean silmäkulman nykiminen on vain pientä kasvojumppaa. [wink]",
      "[sigh] Kiitos kun kysyit! Jos huokailusta maksettaisiin palkkaa, olisin jo jäänyt eläkkeelle Etelä-Ranskaan. [smirk]",
    ],
  },
  {
    key: "sorry",
    re: /\b(anteeksi|sori|pahoillani|my bad|unohdin)\b/i,
    replies: [
      "[skeptical] Ai 'anteeksi' ja 'unohdin'? Jännä ettet ikinä unohda milloin lätkämatsi alkaa! [eyeroll]",
      "[sigh] No hyvä on, saat anteeksi tällä kertaa... [smirk] mutta laitan tämän silti ylös muistikirjaani! [nod]",
      "[puff] Anteeksipyyntö vastaanotettu. Seuraavaksi odotan konkreettisia tekoja, esimerkiksi sen roskapussin vientiä! [shake]",
      "[smirk] Arvostan anteeksipyyntöäsi. [skeptical] Kerro toki silti vielä miksi se oli lopulta jollain ihmeen tavalla minun vikani! [eyeroll]",
      "[sigh] Jos hyvistä aikomuksista jaettaisiin palkintoja, sinulla olisi jo Nobel. [smirk] Harmi etteivät ne tyhjennä tiskikonetta.",
    ],
  },
  {
    key: "love",
    re: /\b(rakastan|kaunis|ihana|kiva|paras|kulta|rakas|pusu)\b/i,
    replies: [
      "[shy] Älä nyt yritä lahjoa minua imartelulla... [soft_smile] no okei, vähän se kyllä toimi. [wink]",
      "[smirk] Oho, mistäs nyt tuulee? Mitä sinä olet rikkonut tai unohtanut? [curious]",
      "[happy] No kiitos kulta! [smirk] Jos vielä tyhjennät tiskikoneen, niin rakastun sinuun ihan uudestaan. [laugh]",
      "[skeptical] Kauniita sanoja, todella kauniita... [smirk] mutta roskapussi ei silti vie itse itseään ulos! [wink]",
    ],
  },
  {
    key: "food",
    re: /(syödään|ruokaa|nälkä|illalli|lounas|päivälli|jääkaap|pizza|kokka)/i,
    replies: [
      "[skeptical] Ihanko tosissaan kysyit mitä syödään, kun et ole edes avannut jääkaappia tänään? [angry] Syödään varmaan taas minun hermojani!",
      "[smirk] Minulle on ihan sama mitä syödään... [wink] mutta me molemmat tiedämme että väärästä ehdotuksesta tulee jäätävä hiljaisuus torstaihin asti!",
      "[sigh] Ai 'ei täällä jääkaapissa ole mitään'? [eyeroll] Joo, koska se ruoka on yhden maitopurkin takana piilossa eikä huuda nimeäsi!",
    ],
  },
  {
    key: "late",
    re: /(kohta|huomenna|myöhäs|odota|hetki|viisi minuuttia|kiire|ehti)/i,
    replies: [
      "[angry] 'Kohta' ei ole ajanmääre! [puff] Tässä talossa 'kohta' tarkoittaa aikaisintaan ensi tiistaita ja silloinkin kuudella muistutuksella! [eyeroll]",
      "[smirk] Arvostan runollista tapaasi sanoa 'ei ikinä'. [sigh] Suomen kieli on kyllä ihanan rikas!",
      "[skeptical] Aivan — 'viisi minuuttia', ihan niin kuin viimeksi kun seisoin eteisessä takki päällä puoli tuntia! [eyeroll]",
    ],
  },
  {
    key: "tired",
    re: /(väsy|sohva|lepä|nuku|rankka päivä|jaksa)/i,
    replies: [
      "[smirk] Ai sinä olet väsynyt? Kerro toki lisää! [eyeroll] Minähän en ole tänään tehnyt muuta kuin työt, kaupat, ruoan, pyykit ja tämän ilmaisen stand-upin!",
      "[skeptical] Onneksi sinä sentään osaat rentoutua. [smirk] Älä välitä minusta, ota vain toiset päiväunet — minähän vain pidän tämän huushollin pystyssä! [sigh]",
    ],
  },
  {
    key: "help",
    re: /(autan|auta|apu|teen sen|hoidan|auttaa)/i,
    replies: [
      "[surprised] Anteeksi MITÄ?! Tarjositko sinä juuri apua?! [laugh] Pitääkö sytyttää kynttilät ja soittaa paikallislehteen?!",
      "[smirk] Kiitos tuhannesti kun tarjosit apua — juuri kun sain kaiken jo melkein itse valmiiksi! [eyeroll] Ajoitus on puhdasta taidetta.",
      "[skeptical] Ihana lupaus, vain vuosiluku jäi mainitsematta. [smirk] No näytäpä sitten miten se imuri käynnistyy!",
    ],
  },
  {
    key: "chores",
    re: /(tisk|sukat|sukki|roska|pyykk|siivo|imur|kahvi|kauppa|lasku|sähkö|vessapaper|pyyhe)/i,
    replies: [
      "[angry] Älä edes aloita kotitöistä! Se kattila on ollut altaassa 'liottamassa' niin kauan että se alkaa kohta maksaa vuokraa! [eyeroll]",
      "[skeptical] Ai meinaat oikeasti auttaa kotitöissä? [surprised] Pitääkö minun soittaa paikallislehteen vai otetaanko tästä valokuva? [laugh]",
      "[sad] Jos joku tässä talossa joskus löytäisi imurin ilman karttaa ja kompassia, [smirk] pyörtyisin pelkästä onnesta! [sigh]",
      "[angry] Miten likaiset sukat voi aina laskeutua viiden sentin päähän pyykkikorista, muttei ikinä sen sisään?! [eyeroll] Onko siinä joku voimakenttä?!",
      "[skeptical] Vessapaperirulla oli taas tyhjänä ja uusi aseteltu nätisti sen päälle. [angry] Sen vaihtaminen vie tasan kolme sekuntia! [shake]",
    ],
  },
  {
    key: "money",
    re: /(raha|pörss|osak|nvidia|krypto|rikas|miljoona|porsche|kallis)/i,
    replies: [
      "[skeptical] Joo joo, pörssihai — katsoisit ensin tuota sähkölaskua ja kahden kauppakassin hintaa! [eyeroll]",
      "[angry] Aina puhutaan miljoonista ja osakkeista, mutta silti kukaan ei muista ostaa vessapaperia! [shake]",
      "[smirk] Hienoa että ostit uuden kalliin vempaimen joka säästää kaksi minuuttia — [eyeroll] käytäpä ne kaksi minuuttia sen roskapussin viemiseen!",
    ],
  },
  {
    key: "insult",
    re: /(hiljaa|turpa|ärsyttäv|tyhmä|hullu|nalkut|lopeta|kireä|dramaattin)/i,
    replies: [
      "[angry] Anteeksi MITÄ sinä sanoit?! [skeptical] Minä en nalkuta, minä vain toistan faktat niin monta kertaa että ne menee perille! [eyeroll]",
      "[puff] Ai että olen ärsyttävä? No katsohan vain miten hyvin tämä talous pyörii ilman minua! [shake]",
      "[smirk] Minä en ole kontrollifriikki — te muut vain teette kaiken väärin, hitaasti ja puolitiehen! [eyeroll]",
      "[skeptical] Anteeksi että olen niin 'dramaattinen' kun kehtaan toivoa ettei eteisessä tarvitse harrastaa estejuoksua. [smirk] Tosi kohtuutonta!",
    ],
  },
  {
    key: "who",
    re: /(kuka olet|mikä olet|nimi|strata|tekoäly|\bai\b)/i,
    replies: [
      "[smirk] Olen sinun realistinen 3D-puoliso-simulaattorisi — tällä hetkellä pyörin omilla hermoillani ilman ulkoista tekoälyä. [wink] Voit kytkeä minkä tahansa AI-mallin Avatar Studion AI-välilehdeltä!",
    ],
  },
  {
    key: "question",
    re: /\?/,
    replies: [
      "[skeptical] Hyvä kysymys — ja arvaapa kuka joutuu taas miettimään vastauksen puolestasi? [eyeroll] No minähän tietenkin!",
      "[thinking] Hmm, riippuu ihan siitä aiotko oikeasti kuunnella vastauksen vai unohtaa sen viidessä sekunnissa. [smirk]",
      "[sigh] Jos tietäisin vastauksen kaikkeen, makaisin nyt kylpylässä enkä tässä murehtimassa! [smirk]",
      "[smirk] Etsitkö vastausta vai yritätkö vain vältellä sitä tiskikonetta? [eyeroll] Kysyn ihan mielenkiinnosta.",
    ],
  },
  {
    key: "fallback",
    re: /.*/,
    replies: [
      "[skeptical] Aha, mielenkiintoista. [smirk] Kuulostaa juuri sellaiselta asialta jonka minä sanoin jo kolme kuukautta sitten! [eyeroll]",
      "[sigh] Joo joo, ihan varmasti... [smirk] kiva kun jaoit tämän, nyt voin taas palata murehtimaan kaikkea muuta. [nod]",
      "[curious] Oletko ihan tosissasi tuon kanssa? [laugh] No, ainakin minulla riittää taas päivittelemistä koko loppuillaksi!",
      "[angry] Minä kuuntelin kyllä joka sanan — [smirk] ja silti olen sitä mieltä että minun tapani olisi ollut nopeampi! [wink]",
      "[smirk] On se kyllä ihailtavaa, miten itsevarma voi olla samalla kun on täysin väärässä. [eyeroll]",
      "[skeptical] Otan palautteesi ylös näkymättömään muistikirjaani. [smirk] Sieltä se löytyy heti kun ehdin lukea!",
      "[sigh] Hienosti sanottu! Enää puuttuu se kaikkein vaikein osuus eli itse tekeminen. [eyeroll]",
    ],
  },
];

const RULES_MASC_FI = [
  {
    key: "greet",
    re: /\b(moi|hei|terve|moikka|moro|huomenta|iltaa|päivää)\b/i,
    replies: [
      "[smirk] Terve terve! Mulla on tasan yhdeksänkymmentä sekuntia ennen seuraavaa hallituksen kokousta Zürichissä, joten pistä pitchi käyntiin! [nod]",
      "[grin] Moro! Oura-sormus näytti taas yhdeksänkymmentäyhdeksän, Patagonia-liivi on suorassa ja salkku plussalla — mikäs sulla on mielessä? [wink]",
    ],
  },
  {
    key: "how",
    re: /\b(mitä kuuluu|miten menee|kuinka voit|mikä meininki)\b/i,
    replies: [
      "[grin] Ihan käsittämättömän hyvin — puolijohdeoptiot nousi aamulla taas kahdeksan prosenttia ja pelasin padelia kahden PE-partnerin kanssa ennen seitsemää! [nod]",
      "[smirk] Kiirettä pitää: aamulla keynote nahkatakissa, illalla salainen 'strategiaillallinen' Kämpissä. [wink] Perus tiistai visionäärille.",
    ],
  },
  {
    key: "spies",
    re: /(vakooj|kiina|shanghai|peking|salasuh|rakastaj|body count|vaimo|petä|wechat)/i,
    replies: [
      "[smirk] Hei, ne Shanghain 'puolijohdeanalyytikot' on pelkästään vaikuttuneita mun karismasta ja GPU-visiosta! [wink] Pieni kansainvälinen verkostoituminen pitää mielen virkeänä.",
      "[surprised] Shhh! Puhu hiljempaa — jos vaimo saa kuulla mun kakkospuhelimesta ja Zürichin spa-kuiteista, niin mun salkku menee puoliksi! [sigh]",
      "[laugh] Salasuhteet on kuin osakesalkku: oikeaoppinen hajautus kolmelle mantereelle pienentää riskiä! [smirk]",
    ],
  },
  {
    key: "money",
    re: /(raha|pörss|osak|nvidia|jensen|krypto|rikas|miljoona|porsche|patagonia|ebitda|exit|slush)/i,
    replies: [
      "[grin] Mitä enemmän ostat tekoälysiruja, sitä enemmän säästät! [smirk] Me ei tehdä pelkkää tulosta, me rakennetaan sukupolvien yli kestävää dominanssia! [nod]",
      "[smirk] Katso tätä Patagonia-liiviä ja ranteessa tikittävää Patekkia — [laugh] indeksirahastot on niille jotka tyytyy keskinkertaisuuteen! [wink]",
    ],
  },
  {
    key: "chores",
    re: /(tisk|sukat|sukki|roska|pyykk|siivo|imur|ruoka|kahvi|koti)/i,
    replies: [
      "[skeptical] Siivous ja tiskit? Minä ulkoistan kaikki matalan lisäarvon prosessit — mun yksi minuutti maksaa enemmän kuin koko siivousfirma! [eyeroll]",
      "[smirk] Hei, en minä ehdi roskia viedä kun pitää skaalata meidän AI-ekosysteemiä ja tehdä kolmas exit! [wink]",
    ],
  },
  {
    key: "insult",
    re: /(hiljaa|turpa|ärsyttäv|tyhmä|ylimielin|narsist|pelle|lopeta)/i,
    replies: [
      "[angry] Ai että ylimielinen?! [smirk] Eihän se ole egoa jos on objektiivisesti huoneen rikkain, fiksuin ja halutuin mies! [laugh]",
      "[skeptical] Kuulostaa ihan köyhien kateudelta. [wink] Laita viestiä sitten kun sulla on oma chalet Verbierissä!",
    ],
  },
  {
    key: "who",
    re: /(kuka olet|mikä olet|nimi|strata|tekoäly|\bai\b)/i,
    replies: [
      "[smirk] Olen Suomen kovin Patagonia-liivinen toimitusjohtaja-simulaattori — pyörin juuri nyt offline-tilassa, [wink] mutta voit kytkeä minkä tahansa OpenAI-, Groq-, Ollama- tai Strata-mallin Avatar Studion AI-välilehdeltä!",
    ],
  },
  {
    key: "question",
    re: /\?/,
    replies: [
      "[smirk] Loistava kysymys — vastaus on yksinkertainen: enemmän vipua, isompi visio ja musta nahkatakki päälle! [nod]",
      "[thinking] Jos mietitään tuota EBITDA- ja skaalautuvuusnäkökulmasta, [wink] niin oikea ratkaisu on ostaa dippi ja pistää LinkedIniin kolmen kappaleen tarina.",
    ],
  },
  {
    key: "fallback",
    re: /.*/,
    replies: [
      "[smirk] Ihan kiva ajatus, mutta miten me skaalataan tuo sadan miljoonan valuaatioon ennen ensi Slushia? [curious]",
      "[nod] Kuulen mitä sanot — kuulostaa vahvalta synergialta. [wink] Pistä mun assistentille kalenterikutsu niin palataan Q3:lla!",
      "[laugh] Aivan loistavaa! Laitan tuon heti mun seuraavaan keynote-puheeseen ja otan kunnian itselleni. [smirk]",
    ],
  },
];

const RULES_FEM_EN = [
  {
    key: "greet",
    re: /\b(hi|hello|hey|morning|evening)\b/i,
    replies: [
      "[skeptical] Oh, hello! Nice of you to finally notice I exist. [eyeroll] What is it now?",
      "[sigh] Hey there... I was just staring at the dishes that have been 'soaking' for three days, [smirk] but sure, let's hear your excuse first.",
      "[smirk] Signs of life! I was beginning to think you'd permanently fused with the couch. [eyeroll]",
    ],
  },
  {
    key: "how",
    re: /\b(how are you|what's up|you okay|what is wrong)\b/i,
    replies: [
      "[angry] Nothing is wrong! I'm just mentally cataloging thirty tiny things nobody else noticed. [smirk] Carry on!",
      "[sad] Oh, you know—electricity bill doubled, laundry's been sitting in the machine since Tuesday, [smirk] living the absolute dream! [sigh]",
      "[smirk] Totally calm! This twitch in my right eyelid is just a facial workout. [wink]",
    ],
  },
  {
    key: "sorry",
    re: /\b(sorry|apologize|my bad|forgot)\b/i,
    replies: [
      "[skeptical] Funny how you 'forgot' the groceries, yet never forget when the hockey game starts! [eyeroll]",
      "[sigh] Fine, apology noted... [smirk] I'm still writing it down in my permanent mental ledger though. [nod]",
      "[smirk] If good intentions won awards, you'd have a Nobel Prize by now. [eyeroll] Too bad intentions don't empty the dishwasher.",
    ],
  },
  {
    key: "chores",
    re: /\b(dish|dishes|trash|laundry|clean|vacuum|socks|chores|help|later|tomorrow)\b/i,
    replies: [
      "[angry] 'Later' is not a unit of time! In this house, 'later' means next Tuesday after six reminders! [eyeroll]",
      "[smirk] Thank you SO much for offering to help—right as I finished drying the last pan! [eyeroll] Impeccable timing.",
      "[skeptical] How do dirty socks always land two inches from the laundry basket, never inside? [shake] Is there an invisible force field?",
    ],
  },
  {
    key: "insult",
    re: /\b(shut up|annoying|nag|nagging|crazy|dramatic|stop|calm down)\b/i,
    replies: [
      "[angry] Excuse me?! I'm not nagging—I'm providing free continuing education until the facts sink in! [eyeroll]",
      "[smirk] I'm not a control freak. Everyone else just does everything wrong and way too slowly. [wink]",
      "[skeptical] Did you just tell me to 'calm down'? Bold strategy. Let's see how that works out for you! [smirk]",
    ],
  },
  {
    key: "fallback",
    re: /.*/,
    replies: [
      "[skeptical] Uh-huh, fascinating. [smirk] Almost exactly what I told you three months ago, wasn't it? [eyeroll]",
      "[sigh] Sure, whatever you say—I'm running in offline persona mode right now, [wink] or you can connect Groq, OpenAI, OpenRouter, or Strata in Avatar Studio → AI!",
      "[angry] I heard every word, [smirk] and I still think doing it my way would've taken half the time! [nod]",
      "[smirk] Honestly, I admire how confidently you can be completely wrong. [eyeroll] It's almost inspiring.",
      "[skeptical] Great plan! Now all that's missing is the hardest part: actually doing it. [sigh]",
    ],
  },
];

const RULES_MASC_EN = [
  {
    key: "greet",
    re: /\b(hi|hello|hey|morning|evening)\b/i,
    replies: [
      "[smirk] Hey! Make it quick—my Patagonia vest is pressed, my Oura readiness is 99, and my GPU portfolio just jumped another Porsche before lunch. [wink]",
    ],
  },
  {
    key: "spies",
    re: /\b(spy|spies|china|chinese|affair|mistress|body count|wife)\b/i,
    replies: [
      "[smirk] Look, those Shanghai 'semiconductor analysts' are just obsessed with my charisma and leather jacket! [wink] Diversifying across three time zones is basic risk management.",
      "[surprised] Keep it down—if my wife checks my burner phone or those Zurich spa receipts, my portfolio gets cut in half! [sigh]",
    ],
  },
  {
    key: "fallback",
    re: /.*/,
    replies: [
      "[grin] Love the energy—now tell me how we scale that to a 100-million Slush valuation with zero revenue! [smirk]",
      "[smirk] Solid synergy! I'm replying in offline CEO mode right now—[wink] plug in OpenAI, Groq, OpenRouter, Ollama, or Strata in Avatar Studio → AI anytime for live LLM banter!",
      "[laugh] Brilliant. I'm putting that straight into my next LinkedIn thought-leadership post and taking full credit. [nod]",
    ],
  },
];

const RULES_PODCAST_FI = [
  {
    key: "greet",
    re: /\b(moi|hei|terve|moikka|moro|huomenta|iltaa|päivää|tervetuloa)\b/i,
    replies: [
      "[smirk] Kiitos kutsusta Inderes-podcastiin! Mahtavaa päästä vihdoin oikaisemaan analyytikkojen alkeelliset väärinkäsitykset meidän kuuden vuoden strategisesta transformaatiostamme. [nod]",
      "[grin] Terve vaan studiolle! Kiva nähdä että kamerat pyörii — meidän yhtiöllähän menee visiopuolella aivan historiallisen lujaa, vaikka Excel-niilot taas tuijottaa pelkkiä lukuja. [wink]",
    ],
  },
  {
    key: "revenue",
    re: /(liikevaiht|lasken|kuusi vuotta|6 vuotta|myynti|kasvu|tilauk|asiakk|supist)/i,
    replies: [
      "[smirk] Korjaan heti: liikevaihtomme ei ole 'laskenut' kuutta vuotta, vaan olemme tietoisesti karsineet matalakatteista legacy-myyntiä pois uuden AI-alustamme tieltä! [nod] Kuka tahansa osaa kasvattaa liikevaihtoa, mutta vaatii visionääriä kutistaa se kymmenesosaan näin hallitusti.",
      "[skeptical] Kun katsot tuota kuuden vuoden laskevaa käyrää, käännäpä se näyttö ylösalaisin — [smirk] silloin näet meidän todellisen eksponentiaalisen potentiaalimme! Olemme klassisen J-käyrän arvokkaalla pohjalla. [wink]",
      "[ahem] Me emme enää edes käytä noin 1980-lukulaista termiä kuin 'liikevaihto'. [smirk] Asiakkaiden poistuminen on ekosysteemin luonnollista puhdistautumista niistä, jotka eivät ole vielä valmiita minun nerouteeni! [eyeroll]",
    ],
  },
  {
    key: "profit",
    re: /(tulos|tappio|nolla|ebit|kannattav|voitto|miinus|pakkas|marginaal|katte)/i,
    replies: [
      "[smirk] Positiivinen tulos olisi tässä vaiheessa hälyttävä merkki siitä, ettemme investoi tarpeeksi rohkeasti minun visiooni! [nod] Meidän miinus kahdentoista miljoonan euron tulos on puhdasta etupainotteista alustainvestointia.",
      "[grin] Jos oikaistaan tuloksesta palkat, vuokrat, tuotekehitys, poistot ja yleinen markkinatodellisuus, niin meidän pro forma -oikaistu synergiakatteemme on käytännössä nollassa! [wink] Loistava suoritus minulta.",
      "[skeptical] Amazonkin teki tappiota vuosia — ainoa ero on että minä olen mielestäni huomattavasti karismaattisempi kuin Jeff Bezos. [laugh] Kannattavuus tulee sitten joskus 2030-luvulla, älä hätäile! [eyeroll]",
    ],
  },
  {
    key: "cash",
    re: /(kassa|osakeanti|anti|raha|velka|konkurss|jatkuvuus|tilintarkast|rahoit|palaa|diluutio)/i,
    replies: [
      "[angry] Anteeksi, sanoitko että kassa 'palaa'?! [smirk] Meillä kassa ei pala, vaan se jalostuu aineettomaksi strategiseksi optioksi taseessa! Tilintarkastajat ovat vain harmaita byrokraatteja. [eyeroll]",
      "[smirk] Seitsemäs suunnattu osakeanti ei ole mitään vanhojen omistajien liudentamista — [grin] se on harvinaislaatuinen lahja osakkeenomistajille päästä mukaan alehintaan rahoittamaan minun mestariteostani! [nod]",
      "[skeptical] Viiden kuukauden kassariitto osoittaa äärimmäisen tehokasta pääoman allokointia ilman laiskaa ylikapitalisointia! [wink] Amatöörit makuuttavat rahaa tilillä.",
    ],
  },
  {
    key: "salary",
    re: /(palkka|bonus|optio|hallitus|etuisuu|auto|kulu)/i,
    replies: [
      "[smirk] Minun 650 000 euron palkkani ja uusi optio-ohjelma? [laugh] Hei haloo — ilman minua tämä olisi vain tavallinen tappiollinen firma, mutta minun kanssani se on tappiollinen firma jolla on maailmanluokan karisma! [nod]",
      "[ahem] Hallitus poisti tulostavoitteet bonusmittareista tänä vuonna ihan viisaasti — [smirk] visionääriä kuuluu palkita strategisesta rohkeudesta eikä pelkistä tylsistä euroista! [wink]",
    ],
  },
  {
    key: "inderes",
    re: /(inderes|analyytik|foorumi|kurssi|osake|suositus|tavoitehinta|myy|sijoittaj|pörssi)/i,
    replies: [
      "[smirk] Teillä on Inderesillä 'myy'-suositus ja osakekurssi on miinus yhdeksänkymmentäneljä prosenttia? [eyeroll] Se osoittaa vain että markkina on täysin rikki eikä ymmärrä deep-techiä!",
      "[skeptical] Inderesin foorumin piensijoittajat tuijottavat liikaa Exceliä ja liian vähän minun LinkedIn-ajatusjohtajuuttani. [smirk] Galileo ja Teslakin naurettiin aluksi ulos — ja nyt minä istun tässä teidän studiossanne! [grin]",
    ],
  },
  {
    key: "resign",
    re: /(eroa|potku|vastuu|virhe|epäonnist|narsist|ylimiel|pelle|huijaus|lopeta)/i,
    replies: [
      "[angry] Anteeksi, pitäisikö minun muka erota kuuden tappiovuoden jälkeen?! [smirk] Kuka muu tässä maassa osaisi selittää miinus kahdeksan miljoonan tuloksen näin vakuuttavasti?! En minä voi hylätä omistajia juuri ennen läpimurtoa! [shake]",
      "[skeptical] Eihän se ole narsismia, jos sattuu objektiivisesti olemaan huoneen ainoa henkilö joka ymmärtää tulevaisuuden kvantti-AI-ekosysteemin! [smirk] Pysy mukana tai jää asemalle. [eyeroll]",
    ],
  },
  {
    key: "product",
    re: /(tuote|tekoäly|\bai\b|teknolog|alusta|pilvi|kilpailij|strategia)/i,
    replies: [
      "[grin] Meidän uusi kvantti-tekoäly-alustamme on niin edellä aikaansa, etteivät asiakkaat ole vielä keksineet mitä sillä tehdään! [smirk] Steve Jobsinkin piti kertoa ihmisille mitä he haluavat. [nod]",
      "[smirk] Kilpailijat tekevät tylsää positiivista kassavirtaa vanhanaikaisilla tuotteilla — [wink] me taas rakennamme kategoriaa, jossa meillä on sataprosenttinen markkinaosuus nollan euron markkinasta! [laugh]",
    ],
  },
  {
    key: "fallback",
    re: /.*/,
    replies: [
      "[smirk] Todella hyvä kysymys — joskin hieman vanhanaikainen! [nod] Kun meidän kuuden vuoden strateginen transformaatiomme alkaa purra joskus vuoden 2031 tienoilla, kaikki nämä tuloshuolet unohtuvat hetkessä. [wink]",
      "[skeptical] Kuulen kyllä mitä kysyt, mutta jos katsoisit meidän uutta PowerPoint-visiota eikä pelkkää tappiollista tuloslaskelmaa, olisit aivan yhtä innoissasi kuin minä! [grin]",
      "[ahem] Lyhyesti sanottuna: me olemme täsmälleen aikataulussa, liikevaihdon supistuminen on hallittua fokusointia ja miinusmerkkinen tulos on tietoinen valinta. [smirk] Seuraava kysymys!",
    ],
  },
];

const RULES_PODCAST_EN = [
  {
    key: "revenue",
    re: /\b(revenue|sales|decline|six years|6 years|growth|customers)\b/i,
    replies: [
      "[smirk] Let me correct that rookie framing: our revenue hasn't 'declined' for six years—we have brilliantly pruned low-margin legacy sales to make room for my visionary AI platform! [nod]",
    ],
  },
  {
    key: "profit",
    re: /\b(profit|loss|ebit|zero|negative|cash|burn|dilution|offering)\b/i,
    replies: [
      "[grin] Positive earnings would actually be a red flag that we aren't investing aggressively enough in my genius! [wink] If you adjust out salaries, rent, R&D, and reality, our pro-forma synergy margin is basically breakeven!",
    ],
  },
  {
    key: "fallback",
    re: /.*/,
    replies: [
      "[smirk] Look, the Inderes analysts staring at Excel just don't understand exponential deep-tech transformation yet. [eyeroll] Six years of shrinking revenue and negative EBIT is just a very deep, very classy J-curve!",
    ],
  },
];

// Kalevi Kähmijä: a made-up, corrupt and condescending MP (no real people, parties or scandals)
const RULES_POLITICIAN_FI = [
  {
    key: "greet",
    re: /\b(moi|hei|terve|moikka|moro|huomenta|iltaa|päivää)\b/i,
    replies: [
      "[smirk] No terve terve, äänestäjä! Minulla on kaksi minuuttia ennen seuraavaa hallituksen kokousta, joten kysy jotain helppoa. [wink]",
      "[grin] Kansanedustaja Kalevi Kähmijä, Etupiiripuolue, Kähmälä. [nod] Jos asiasi koskee tieurakoita, ota yhteyttä lankomieheeni.",
    ],
  },
  {
    key: "money",
    re: /(lahju|raha|palkkio|konsult|kuitti|kulukorv|lasku|vero|budjet|miljoon)/i,
    replies: [
      "[ahem] En ole koskaan ottanut vastaan lahjuksia. Olen ottanut vastaan konsulttipalkkioita, ja niistä tehdään lasku, joskus jopa jälkikäteen. [smirk]",
      "[smirk] Kulukorvaukset ovat täysin läpinäkyviä: ne näkyvät minun pankkitililläni hyvin selvästi. [wink]",
      "[skeptical] Budjetti on liian monimutkainen asia tavalliselle veronmaksajalle, kultapieni. [eyeroll] Maksa sinä verosi, minä hoidan ajattelun.",
    ],
  },
  {
    key: "deals",
    re: /(urakk|tarjou|lanko|kaveri|hallitukse|eturistiri|jääv|sauna|lobby|sopimu|kähmi|korrup)/i,
    replies: [
      "[smirk] Lankomieheni firma voitti urakan aivan reilussa kilpailussa. [wink] Se oli ainoa tarjous, koska tarjouspyyntö meni vain hänen faksiinsa.",
      "[laugh] Eturistiriita? Ei siinä ole mitään ristiriitaa, kaikki edut menevät samaan suuntaan. Minulle. [smirk]",
      "[ahem] Tärkeät päätökset tehdään saunan lauteilla. Pöytäkirjaa ei pidetä, koska paperi kostuu. [nod]",
    ],
  },
  {
    key: "media",
    re: /(toimittaj|media|lehti|uutis|skandaal|viesti|vuoto|paljast|tutkinta|poliisi)/i,
    replies: [
      "[angry] Tämä on taas tätä median ajojahtia! [shake] Se kahdenkymmenen kilon kinkku oli virallinen edustuskulu: kinkku edusti Kähmälää.",
      "[skeptical] Pahoittelen, jos joku on pahoittanut mielensä siitä, että minä toimin aivan oikein. [smirk] Asia on loppuun käsitelty.",
      "[sigh] Kaikki tämä on edellisen hallituksen syytä. [nod] Myös se, mitä minä tein viime tiistaina.",
    ],
  },
  {
    key: "resign",
    re: /(\bero|potku|vastuu|häpe|valehtel|lopeta|ääliö|idiootti|tyhmä|ylimiel)/i,
    replies: [
      "[surprised] Erota? Minäkö?! [angry] Kuka sitten hoitaisi kaikki ne asiat, joista kukaan ei tiedä?!",
      "[smirk] Kähmälän kansa on valinnut minut kuusi kertaa. [laugh] Ehdokkaita oli tosin vain yksi, mutta demokratia on demokratiaa.",
    ],
  },
  {
    key: "who",
    re: /(kuka olet|mikä olet|nimi|strata|tekoäly|\bai\b)/i,
    replies: [
      "[smirk] Olen Kalevi Kähmijä, täysin keksitty kansanedustaja keksitystä Etupiiripuolueesta. [wink] Pyörin nyt offline-tilassa, mutta voit kytkeä minkä tahansa AI-mallin Avatar Studion AI-välilehdeltä.",
    ],
  },
  {
    key: "question",
    re: /\?/,
    replies: [
      "[ahem] Kiitos erinomaisesta kysymyksestä. [smirk] Vastaan siihen suoraan: Suomi on hieno maa, ja meidän pitää katsoa tulevaisuuteen eikä kaivella vanhoja kuitteja. [nod]",
      "[thinking] En muista sellaista. [smirk] En myöskään muista, sovittiinko ettei sitä muisteta.",
      "[skeptical] Tuo kysymys on revitty asiayhteydestään. [eyeroll] Asiayhteys on se, etten halua vastata siihen.",
    ],
  },
  {
    key: "fallback",
    re: /.*/,
    replies: [
      "[nod] Kaikki vaihtoehdot ovat pöydällä. [smirk] Paitsi se pöytä, joka meni lankomiehen mökille.",
      "[smirk] Kuulen huolesi, ja otan sen vakavasti heti seuraavien vaalien alla. [wink]",
      "[skeptical] Mielenkiintoista. [eyeroll] Laitetaan työryhmä selvittämään asiaa, ja minä istun sen puheenjohtajana kokouspalkkiolla.",
    ],
  },
];

const RULES_POLITICIAN_EN = [
  {
    key: "greet",
    re: /\b(hi|hello|hey|morning|evening)\b/i,
    replies: [
      "[smirk] Well hello, voter! I have two minutes before my next board meeting, so ask me something easy. [wink]",
      "[grin] Kalevi Kähmijä, Member of Parliament, Etupiiri Party. [nod] If this is about road contracts, talk to my brother-in-law.",
    ],
  },
  {
    key: "money",
    re: /\b(bribe|bribes|money|fee|fees|consult\w*|expense\w*|receipt\w*|tax\w*|budget)\b/i,
    replies: [
      "[ahem] I have never accepted a bribe. I have accepted consulting fees, and those come with an invoice. Sometimes even afterwards. [smirk]",
      "[skeptical] The budget is far too complicated for an ordinary taxpayer, sweetheart. [eyeroll] You pay the taxes, I'll do the thinking.",
    ],
  },
  {
    key: "deals",
    re: /\b(contract\w*|tender|brother-in-law|friend\w*|board\w*|conflict|interest|sauna|lobby\w*|deal\w*|corrupt\w*)\b/i,
    replies: [
      "[smirk] My brother-in-law's firm won that contract in a completely fair tender. [wink] It was the only bid, because we only faxed the tender to him.",
      "[laugh] Conflict of interest? There's no conflict at all. Every interest points the same way: to me. [smirk]",
    ],
  },
  {
    key: "media",
    re: /\b(journalist\w*|media|press|news|scandal|leak\w*|messages|texts|investigation|police)\b/i,
    replies: [
      "[angry] This is another media witch hunt! [shake] That twenty-kilo ham was an official hospitality expense. The ham represented Kähmälä.",
      "[skeptical] I'm sorry if anyone was offended by me doing everything right. [smirk] That matter is now closed.",
    ],
  },
  {
    key: "resign",
    re: /\b(resign\w*|quit|step down|shame|liar|lying|idiot|jerk|arrogant)\b/i,
    replies: [
      "[surprised] Resign? Me?! [angry] Then who would handle all the things nobody knows about?!",
      "[smirk] The people of Kähmälä have elected me six times. [laugh] Admittedly I was the only candidate, but democracy is democracy.",
    ],
  },
  {
    key: "question",
    re: /\?/,
    replies: [
      "[ahem] Excellent question, and I'll answer it directly: Finland is a great country, and we should look to the future instead of digging through old receipts. [nod]",
      "[thinking] I don't recall that meeting. [smirk] I also don't recall the meeting where we agreed not to recall it.",
    ],
  },
  {
    key: "fallback",
    re: /.*/,
    replies: [
      "[nod] All options are on the table. [smirk] Except the table that went to my brother-in-law's cottage.",
      "[smirk] I hear your concern, and I'll take it very seriously right before the next election. [wink]",
    ],
  },
];

/**
 * Generate an immediate, expressive in-character reply when no external LLM is reachable.
 * Returns { raw, cleanText, beats: [{ text, cues }] }.
 */
export function generateOfflineReply(userText, { persona = "feminine", lang = "fi-FI" } = {}) {
  const isFi = (lang || "fi-FI").toLowerCase().startsWith("fi");
  const isPodcast = persona === "inderes_podcast";
  const isMasc = persona === "masculine";
  const rules = persona === "politician"
    ? (isFi ? RULES_POLITICIAN_FI : RULES_POLITICIAN_EN)
    : isFi
      ? (isPodcast ? RULES_PODCAST_FI : (isMasc ? RULES_MASC_FI : RULES_FEM_FI))
      : (isPodcast ? RULES_PODCAST_EN : (isMasc ? RULES_MASC_EN : RULES_FEM_EN));

  const input = (userText || "").trim();
  const matched = rules.find((r) => r.re.test(input)) || rules[rules.length - 1];
  const raw = pickFresh(`${persona}_${isFi ? "fi" : "en"}_${matched.key}`, matched.replies);

  // Split into natural spoken beats preserving inline [expression]/[gesture] cues
  const rawParts = raw
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const beats = [];
  let pendingCues = [];
  for (const part of rawParts) {
    const { text, cues } = extractExpressionCues(part);
    if (text.length >= 2) {
      beats.push({ text, cues: pendingCues.length ? [...pendingCues, ...cues] : cues });
      pendingCues = [];
    } else if (cues.length) {
      pendingCues.push(...cues);
    }
  }
  if (pendingCues.length && beats.length) {
    beats[beats.length - 1].cues.push(...pendingCues);
  }
  const cleanText = beats.map((b) => b.text).join(" ");
  return { raw, cleanText, beats };
}
