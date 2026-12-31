from __future__ import annotations

import re
from collections import Counter

_EVERYDAY = set(
    "a about after again all also am an and any are as at be because been before being but by came can come comes coming could did do does "
    "doing done down even ever every few for from get gets getting give given go going got had has have having he her "
    "here him his how i if in into is it its just keep keeps kept know later let like made make many me more most much "
    "my myself never no nor not now of off on once one only or other our out over own please put said same say says she "
    "should so some still such take taken taking tell than that the their them then there these they thing this those "
    "though through to told too under until up us very want wants was we went were what when where which while who whom "
    "why will with without would yet you your".split()
)

_COURT_WORDS = r"(?:appeal|petition|suit|case|plea|application|complaint)"
_WORK_NOT_COURT = (
    rf"^(?!.*\b{_COURT_WORDS}\b.{{0,20}}\bdismissed)(?!.*\bdismissed (?:my |our |the |his |her )?{_COURT_WORDS}\b).*?\b(?:"
)

_LEGAL = tuple(
    (re.compile(rf"\b(?:{said})\b"), meant)
    for said, meant in (
        (r"cheques?|checks?\b.*\bbounced?|bounced checks?|dishonou?red", "dishonour of cheque section 138 Negotiable Instruments Act"),
        (_WORK_NOT_COURT + r"(?:i|he|she|we|husband|wife|father|employer|company|factory|school|bank|office|boss)\b.*\b(?:fired|sacked|dismissed|terminated|removed from (?:my |his |her )?(?:job|service|work))|lost (?:my|his|her) job|(?:fired|sacked|dismissed|terminated) (?:me|him|her|us|without|after|for|from)|(?:threw|thrown|kicked|put) (?:me |him |her |us )?out of (?:work|(?:my |his |her |the )?(?:job|service))|(?:asked|told|forced) (?:me )?(?:to resign|not to come)|job back|dismissal)", "termination of service of workman dismissal without inquiry reinstatement back wages"),
        (r"suspended (?:me|him|her|from)|disciplinary|charge ?sheet(?:ed)? by my (?:office|employer|department)", "disciplinary proceedings departmental inquiry suspension"),
        (r"promotion|promoted|seniority", "promotion seniority service rules"),
        (r"(?:salary|wages|overtime|bonus)", "wages salary arrears employer employee"),
        (r"provident fund|pf|gratuity", "provident fund gratuity employees contribution employer"),
        (r"pension", "pension pensionary benefits qualifying service"),
        (r"(?:landlord|flat owner|house owner|owner)\b.*\bdeposit|deposit\b.*\blandlord|security deposit|rent deposit", "landlord tenant lease refund of security deposit"),
        (r"landlord|tenants?|rent|rented|evict(?:ed|ion)?|vacate", "landlord tenant eviction arrears of rent Rent Control Act"),
        (r"(?:refus\w*|won t|not|didn t|backed out|cancel\w*)\b.*\b(?:regist\w*|sale deed|sell)|agreement (?:to|for) (?:sell|buy|sale)|advance\b.*\b(?:house|flat|land|plot|property|shop)|(?:house|flat|land|plot|property)\b.*\bsold (?:it )?to (?:someone|somebody|another)|(?:seller|vendor)\b.*\b(?:land|plot|house|property|flat)|(?:land|property|plot|house) sale|sale of (?:land|property)", "agreement to sell specific performance sale deed"),
        (r"(?:builder|developer|flat|apartment)\b.*\b(?:possession|delay\w*|late|handed|delivered|finish\w*|complet\w*|refund)", "builder delay possession of flat buyer refund consumer deficiency in service"),
        (r"(?:ancestral|family|joint|father s|grandfather s|parents) (?:property|house|land|home)|inherit\w*|heirs?|(?:my|our|no) share|share in (?:my|our|the|his|her)|partition", "partition ancestral joint family property coparcener share succession"),
        (r"(?:forged|fake|false|unregistered|registered) will|(?:father|mother|grandfather|grandmother|parents?|uncle|aunt) (?:left|wrote|made) (?:a |his |her )?will|last will|a will", "will testator execution attesting witness suspicious circumstances"),
        (r"encroach\w*|neighbou?r\b.*\b(?:wall|land|boundary|plot)|occup\w* my (?:land|plot|house)|squatt\w*", "encroachment possession title suit injunction adverse possession"),
        (r"(?:took|taken|acquired)\b.*\bacres?|acres?\b.*\b(?:took|taken|acquired)|(?:land|farm|field|house|plot)\b.*\b(?:government|highway|road|acquired|acquisition|compensation)|government\b.*\b(?:took|taken|acquired)\b.*\b(?:land|farm|field|house|plot)", "land acquisition compensation market value enhancement"),
        (r"dowry|in laws|he (?:used to |would )?beats? me|(?:husband|wife)\b.*\basking my (?:parents|father)|(?:husband|wife)\b.*\b(?:beat|beats|beating|hit|hits|cruel\w*|harass\w*|abus\w*|torture\w*)", "dowry demand cruelty section 498A husband relatives"),
        (r"divorced?|separat(?:ed|ion) from my (?:wife|husband)|end my marriage", "divorce dissolution of marriage cruelty desertion"),
        (r"maintenance|alimony|monthly (?:money|payment)|(?:husband|wife|father)\b.*\b(?:support|money for)", "maintenance wife children section 125"),
        (r"custody|(?:see|meet|visit) my (?:son|daughter|child|children|kids?)|(?:son|daughter|child|children|kids?)\b.*\b(?:ex|wife|husband) (?:won t|will not|refuses|took)", "custody of minor child welfare guardianship visitation"),
        (r"bail|(?<!cardiac )arrest(?:ed)?", "bail arrest custody accused"),
        (r"fir|false (?:case|complaint|charge|allegation)s?|police (?:case|complaint)", "quashing of FIR section 482 abuse of process"),
        (r"cheat(?:ed|ing)?|fraud|scam\w*|duped", "cheating section 420 dishonest inducement"),
        (r"murder\w*|killed|stabbed|homicide", "murder section 302 conviction evidence"),
        (r"rape\w*|sexual\w*|molest\w*", "rape sexual assault prosecutrix consent"),
        (r"drugs?|ganja|narcotics?|heroin|charas", "narcotic drugs NDPS Act search seizure contraband"),
        (r"brib\w*|corrupt\w*", "illegal gratification demand Prevention of Corruption Act"),
        (r"(?:accident|hit by|run over|crash\w*)\b.*\b(?:car|truck|bus|bike|vehicle|road|motorcycle|lorry|auto)|(?:car|truck|bus|bike|vehicle|road|motorcycle|lorry|auto)\b.*\b(?:accident|hit|ran over|crash\w*)", "motor accident claims tribunal compensation Motor Vehicles Act"),
        (r"insurance|insurer|insured|policy claim", "insurance policy claim repudiation insurer"),
        (r"(?:doctor|hospital|surgeon|surgery|operation|operated|treatment)\b.*\b(?:wrong\w*|inside|mistake|negligen\w*|died|careless\w*|leg|damage\w*|worse)|(?:left|forgot)\b.*\binside\b.*\b(?:operation|surgery)|wrong (?:surgery|operation|treatment)", "medical negligence doctor hospital standard of care"),
        (r"(?:income )?tax\b.*\b(?:reopen\w*|reassess\w*|notice|demand|years)|reassessment", "reassessment income escaped assessment notice Assessing Officer"),
        (r"gst|vat|sales tax|customs|excise", "levy of tax duty exemption notification assessee"),
        (r"loan|emi|mortgag\w*|bank\b.*\b(?:auction\w*|seiz\w*|took)", "secured creditor borrower SARFAESI recovery of debt mortgage"),
        (r"bankrupt\w*|insolven\w*|owes? (?:us|my company|our company)", "insolvency resolution process operational creditor default"),
        (r"arbitrat\w*", "arbitration agreement award arbitrator section 34"),
        (r"tender|contract with the government|bid", "tender bid award of contract judicial review"),
        (r"defam\w*|insult\w*|lies about me|false things about me", "defamation reputation imputation"),
        (r"trade ?mark|brand name|copied my (?:brand|logo|name)", "trade mark infringement passing off deceptively similar"),
        (r"admission|(?:college|university)\b.*\b(?:exam\w*|marks|seat|degree|expel\w*|fees?)|exam results?", "admission students university examination regulations"),
        (r"school fees?|fees?\b.*\bschool", "school fees private unaided schools regulation"),
        (r"elections?|voters?|nomination", "election petition nomination candidate Representation of the People Act"),
        (r"pollut\w*|(?:factory|chemical)\b.*\b(?:smoke|river|water|air)|sewage|garbage|cut(?:ting)? (?:down )?(?:the )?trees", "environment pollution National Green Tribunal"),
        (r"defective|faulty|refund|consumer|online order|shopkeeper", "consumer complaint deficiency in service defective goods"),
    )
)


def _flat(text: str) -> str:
    return " ".join(re.findall(r"[a-z0-9]+", text.lower()))


def gist(text: str, room: int = 200) -> tuple[str, str]:
    topics: Counter[str] = Counter()
    for sentence in re.split(r"[.!?\n]+", text):
        said = _flat(sentence)
        topics.update(meant for pattern, meant in _LEGAL if pattern.search(said))
    short = " ".join(text.split())
    if len(short) <= room:
        return short, " ".join(list(topics)[:3])
    if topics:
        return "", topics.most_common(1)[0][0]
    return short[:room], ""


def telling_words(text: str) -> str:
    return " ".join(w for w in _flat(text).split() if w not in _EVERYDAY and len(w) > 1)
