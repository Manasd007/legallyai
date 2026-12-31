from __future__ import annotations

import logging
import re
from difflib import SequenceMatcher
from functools import lru_cache

from textutil import normalize_text

log = logging.getLogger("legally.authorities")

_SERIES = (
    r"(?:S\.?\s*C\.?\s*R\.?|S\.?\s*C\.?\s*C\.?(?:\s*OnLine\s*[A-Za-z]+)?|INSC|SCALE|J\.?\s*T\.?"
    r"|Cr\.?\s*L\.?\s*J\.?|I\.?\s*T\.?\s*R\.?|L\.?\s*L\.?\s*J\.?)"
)
_CITATION = re.compile(
    rf"[\[(]?\b\d{{4}}\b[\])]?\s*(?:Supp\.?\s*)?(?:\(?\d{{1,3}}\)?\s*)?(?:Supp\.?\s*)?{_SERIES}\s*(?:\([A-Za-z&]+\)\s*)?\d+"
    r"|\bA\.?\s*I\.?\s*R\.?\s*\(?\d{4}\)?\s*[A-Z][A-Za-z.]*\s*\d+"
)
_VERSUS = re.compile(r"(?<=\s)(?:v\.?|[Vv]s\.?|VS\.?|[Vv]ersus|VERSUS)(?=\s)")
_VERSUS_WORDS = {"v", "vs", "versus"}

_CONNECTORS = {"of", "and", "the", "&", "for", "through", "@"}
_SHORT_FORMS = {"ltd", "pvt", "corpn", "corp", "smt", "shri", "prof", "engg", "govt", "dept", "assn", "bros", "comm"}
_NOISE = {
    "ltd", "limited", "pvt", "private", "co", "company", "corp", "corporation", "corpn", "and", "ors", "anr",
    "others", "another", "ms", "the", "of", "for", "etc", "dr", "shri", "smt", "sri", "mr", "mrs", "km", "through",
    "by", "lrs", "lr", "legal", "representatives", "heirs", "dead", "deceased", "messrs", "re",
}
_GENERIC = {"state", "union", "india", "govt", "government"}
_LEAD_INS = {
    "in", "as", "however", "while", "although", "though", "but", "so", "see", "under", "both", "similarly",
    "likewise", "also", "case", "cases", "court", "supreme", "apex", "since", "because", "where", "when", "after",
    "before", "from", "on", "held", "thus", "further", "finally", "first", "second", "third", "bench", "judgment",
    "judgement", "decision", "that", "this", "these", "there", "here", "it", "accordingly", "moreover", "therefore",
    "instead", "rather", "contrast", "unlike", "like", "notably", "indeed", "even", "only", "yet", "hence", "again",
    "next", "then", "with", "following", "citing", "applying", "section", "article",
}
_EXPANSIONS = {
    "up": ("uttar", "pradesh"),
    "mp": ("madhya", "pradesh"),
    "ap": ("andhra", "pradesh"),
    "hp": ("himachal", "pradesh"),
    "tn": ("tamil", "nadu"),
    "wb": ("west", "bengal"),
    "jk": ("jammu", "kashmir"),
    "uoi": ("union", "india"),
}
_WINDOW = 16
_PUBLIC_BODIES = {
    "state", "union", "government", "govt", "commissioner", "collector", "director", "directorate", "secretary",
    "ministry", "department", "board", "authority", "commission", "council", "corporation", "municipal", "committee",
    "university", "bank", "registrar", "administration", "administrator", "officer", "superintendent", "inspector",
    "tribunal", "court", "police", "railway", "railways", "insurance", "development", "electricity", "bureau",
}
_PLACES = {
    "uttar", "pradesh", "madhya", "andhra", "himachal", "arunachal", "tamil", "nadu", "west", "bengal", "jammu", "kashmir",
    "punjab", "haryana", "delhi", "new", "bihar", "jharkhand", "chhattisgarh", "odisha", "orissa", "gujarat", "maharashtra",
    "rajasthan", "karnataka", "kerala", "telangana", "assam", "goa", "uttarakhand", "uttaranchal", "tripura", "manipur",
    "meghalaya", "mizoram", "nagaland", "sikkim", "puducherry", "chandigarh", "mumbai", "bombay", "kolkata", "calcutta",
    "chennai", "madras", "bangalore", "bengaluru", "hyderabad",
}
_CALLED_A_CASE = re.compile(r"(?:'s)?(?:\s+[\w.&()]+){0,4}?\s+(?:case|judgment|judgement|decision|ruling)\b", re.I)
_AFTER_IN = re.compile(r"\bin\s+$", re.I)

Pair = tuple[list[str], list[str]]


def _squash(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (text or "").lower())


def _word(raw: str) -> str:
    return _squash(re.sub(r"'s?$", "", raw.rstrip(".,;:)")))


def _expand(words: list[str]) -> list[str]:
    out: list[str] = []
    for w in words:
        out.extend(_EXPANSIONS.get(w, (w,)))
    return out


def _ends_sentence(raw: str) -> bool:
    if not raw.endswith("."):
        return False
    body = raw[:-1]
    return len(body) > 3 and "." not in body and "/" not in body and body.lower() not in _SHORT_FORMS


def _belongs(raw: str) -> bool:
    if re.match(r"\([A-Za-z]", raw):
        return True
    bare = raw.strip("()[]\"'")
    return bare.lower() in _CONNECTORS or bool(re.match(r"[A-Z]", bare))


def _left_party(before: str) -> list[str]:
    kept: list[str] = []
    for raw in reversed(before.split()[-14:]):
        if raw[-1] in ",;:" or _ends_sentence(raw) or not _belongs(raw):
            break
        kept.append(raw)
    kept.reverse()
    while kept and kept[0].lower() in _CONNECTORS:
        kept.pop(0)
    return kept


def _right_party(after: str) -> list[str]:
    kept: list[str] = []
    for raw in after.split()[:14]:
        if re.match(r"[\[(]\d", raw) or not _belongs(raw):
            break
        kept.append(raw.rstrip(",;:"))
        if raw[-1] in ",;:" or _ends_sentence(raw):
            break
    while kept and kept[-1].lower() in _CONNECTORS:
        kept.pop()
    return kept


def _telling(words: list[str]) -> list[str]:
    return [w for w in words if len(w) >= 3 and w not in _NOISE and w not in _GENERIC and w not in _LEAD_INS]


def _has(word: str, words: list[str], joined: str, initials: str) -> bool:
    if word in words or (len(word) >= 4 and word in joined):
        return True
    if len(word) <= 6 and word in initials:
        return True
    return len(word) >= 5 and any(
        abs(len(w) - len(word)) <= 2 and SequenceMatcher(None, w, word).ratio() >= 0.85 for w in words
    )


def _side_matches(asked: list[str], known: list[str]) -> bool:
    joined = "".join(known)
    initials = "".join(w[0] for w in known if w not in {"of", "the", "and"})
    return all(_has(w, known, joined, initials) for w in asked)


def _asked_words(raw: list[str], last: bool) -> list[str]:
    words = _expand([w for w in (_word(r) for r in raw) if w])
    telling = _telling(words)
    if telling:
        return telling[-2:] if last else telling[:2]
    return [w for w in words if w in _GENERIC]


def _pairs(text: str) -> list[Pair]:
    words = _expand([w for w in (_word(r) for r in normalize_text(text).split()) if w])
    return [
        (words[max(0, i - _WINDOW) : i], words[i + 1 : i + 1 + _WINDOW])
        for i, w in enumerate(words)
        if w in _VERSUS_WORDS
    ]


def _name_known(left: list[str], right: list[str], pairs: list[Pair]) -> bool:
    after_and = next((i for i in range(len(left) - 1, -1, -1) if left[i].lower() in ("and", "&")), None)
    lefts = [_asked_words(left, last=True)]
    if after_and is not None:
        tail = _telling([_word(r) for r in left[after_and + 1 :]])
        if tail:
            lefts.append(tail[-2:])
    asked_right = _asked_words(right, last=False)
    return any(
        _side_matches(asked_left, known_left) and _side_matches(asked_right, known_right)
        for asked_left in lefts
        for known_left, known_right in pairs
    )


def _citations(text: str) -> dict[str, str]:
    return {_squash(m.group(0)): " ".join(m.group(0).split()) for m in _CITATION.finditer(normalize_text(text))}


def _names(text: str) -> list[tuple[str, list[str], list[str]]]:
    t = normalize_text(text)
    found = []
    for m in _VERSUS.finditer(t):
        left, right = _left_party(t[: m.start()]), _right_party(t[m.end() :])
        if not left or not right:
            continue
        if not _asked_words(left, last=True) or not _asked_words(right, last=False):
            continue
        found.append((f"{' '.join(left)} v. {' '.join(right).rstrip('.')}", left, right))
    return found


@lru_cache(maxsize=1)
def _library() -> tuple[list[Pair], frozenset[str]]:
    from retrieval import _load_index

    _, meta = _load_index()
    names = meta["case_name"].dropna().astype(str).unique()
    citations = meta["citation"].dropna().astype(str).unique()
    return [p for name in names for p in _pairs(name)], frozenset(_squash(c) for c in citations)


def _library_or_empty() -> tuple[list[Pair], frozenset[str]]:
    try:
        return _library()
    except Exception as e:  # noqa: BLE001
        log.warning("Library lookup failed: %s", e)
        return [], frozenset()


def _party_named(party: list[str], text: str) -> bool:
    telling = [w for w in _telling(party) if w not in _PLACES]
    if not telling:
        return False
    public = bool(_PUBLIC_BODIES & set(party))
    phrase = r"[\s.&-]+".join(re.escape(w) for w in telling[:2])
    for m in re.finditer(rf"\b{phrase}\b", text, re.I):
        if not all(w[0].isupper() for w in re.split(r"[\s.&-]+", m.group(0)) if w):
            continue
        if _CALLED_A_CASE.match(text[m.end() :]):
            return True
        if public:
            continue
        if len(telling) > 1 or (_AFTER_IN.search(text[: m.start()]) and text[m.end() :].startswith(",")):
            return True
    return False


def names_judgment(text: str, case_name: str | None, citation: str | None) -> bool:
    t = normalize_text(text or "")
    key = _squash(citation or "")
    if key and re.search(rf"(?<!\d){re.escape(key)}(?!\d)", _squash(t)):
        return True
    pairs = _pairs(case_name or "")
    if any(_name_known(left, right, pairs) for _, left, right in _names(t)):
        return True
    rest = t
    for m in reversed(list(_VERSUS.finditer(t))):
        left, right = _left_party(t[: m.start()]), _right_party(t[m.end() :])
        if left and right:
            start = t.rfind(left[0], 0, m.start())
            end = t.find(right[-1], m.end()) + len(right[-1])
            rest = rest[:start] + " ; " + rest[end:]
    return any(_party_named(party, rest) for pair in pairs for party in pair)


def unknown_authorities(text: str, known_text: str, earlier_text: str = "") -> list[str]:
    known_pairs = _pairs(known_text)
    known_citations = set(_citations(known_text))
    known_flat = _squash(known_text)
    earlier_pairs = _pairs(earlier_text) if earlier_text else []
    earlier_citations = set(_citations(earlier_text)) if earlier_text else set()

    unknown: list[str] = []
    for label, left, right in _names(text):
        if _name_known(left, right, known_pairs):
            continue
        if _name_known(left, right, earlier_pairs) and _name_known(left, right, _library_or_empty()[0]):
            continue
        unknown.append(label)
    for key, label in _citations(text).items():
        if key in known_citations or re.search(rf"(?<!\d){re.escape(key)}(?!\d)", known_flat):
            continue
        if key in earlier_citations and key in _library_or_empty()[1]:
            continue
        unknown.append(label)
    return list(dict.fromkeys(unknown))
