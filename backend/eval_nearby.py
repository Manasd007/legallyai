from __future__ import annotations

import sys

import retrieval

RELATED = {
    r"reinstat|back wages|retrench|dismissal from service|termination of (?:his|her|the) service|disciplinary": [
        "I was dismissed after 12 years without notice",
        "Dismissed without notice",
        "Dismissal without an inquiry",
        "The factory threw me out of work when I complained about safety",
        "My boss fired me yesterday and gave no reason",
        "I was removed from my job as a bus conductor for missing some tickets",
        "Company sacked 40 workers without paying anything",
        "I worked as a clerk in a private school for nine years. In March the principal called me to the office and told me not to come from the next day. There was no notice, no letter and no inquiry. They have also not paid me for the last two months. I am the only earning person in my family and I want my job back.",
    ],
    r"landlord": [
        "My landlord has kept my deposit",
    ],
    r"dishono|section 138|negotiable instruments": [
        "My cheque bounced and the buyer refuses to pay",
        "Bounced cheque",
        "The bank returned the cheque because there was no money in the account",
        "The cheque he gave me was returned by the bank",
        "My business partner's cheque got bounced twice",
        "Last year I lent four lakh rupees to a friend from my college days. He wrote me a cheque for the full amount and asked me to wait till March. When I put it in the bank it was returned because the account had no money. I called him many times and he does not pick up. I sent him a letter as well and he has not replied to it.",
    ],
    r"specific performance|agreement to sell|agreement of sale|sale agreement": [
        "The seller refuses to register the land after taking my money",
        "Land sale not honoured",
        "Enforcing a land sale",
        "I paid an advance for a house and now the owner has sold it to somebody else",
        "Paid full money for a plot but the owner is not doing the sale deed",
        "In 2016 I signed an agreement to buy a plot from Mr Sharma for eighteen lakh rupees and paid him five lakh in advance. He kept saying that the papers were not ready. Last month I found out that he is trying to sell the same plot to another person at a higher price. I have the agreement and the bank receipts with me.",
    ],
    r"assessee|assessing officer": [
        "Income tax reopened my assessment after four years",
        "Tax reopened after four years",
    ],
    r"dowry|498-?a": [
        "My husband's family demanded dowry and beat me",
        "My in-laws are harassing me for more money and a car",
        "I got married in December 2019. Within three months my husband and his mother started asking my parents for a car and ten lakh rupees. When they could not pay, he used to beat me and lock me in a room. I left the house in June and came back to my parents. Now they say they will take everything back and that nobody will believe me.",
    ],
    r"insurer|insurance company|insured": [
        "The insurance company rejected my claim after a truck accident",
        "My health insurance claim was denied because of an old illness",
    ],
    r"ancestral|coparcen|joint family|partition": [
        "My brother sold our ancestral property without telling me",
    ],
    r"flat|apartment|builder|allottee|home ?buyer": [
        "The builder has not given possession of my flat",
        "I bought a flat but the project is five years late",
        "We booked a flat in 2014 and paid almost ninety percent of the price. The builder promised to hand it over in 2017 but the building is still not finished. He says we must pay more because costs went up. We are paying rent and a home loan at the same time.",
    ],
    r"\bbail\b": [
        "Police arrested me and the court refused bail",
        "Bail before arrest",
    ],
    r"provident fund|epf": [
        "My employer has not paid my provident fund",
    ],
    r"land acquisition|acquired land": [
        "The government took my farm land and paid very little",
        "Highway authority acquired our field and the compensation is too low",
        "Our village has farmed this land for three generations. In 2012 the government told us that a highway would come through it. They took nine acres from us and paid a price that was fixed ten years earlier. Land nearby was selling for four times that amount. The collector said that nothing could be done and closed our file.",
    ],
    r"medical negligence|negligen": [
        "The hospital operated on the wrong leg",
        "My daughter died because the doctor was careless",
        "The doctor left a cotton inside my wife during the operation",
    ],
    r"tenant": [
        "My tenant has not paid rent for two years",
        "The owner wants us to leave the shop we have rented for thirty years",
        "Tenant refuses to vacate my house after the lease ended",
        "My father had a small shop on rent since 1985. The rent was always paid on time and we have all the receipts. After he passed away the new landlord says the shop is not ours and has told us to vacate in one month. He has also cut the electricity. We have no other income and my mother is very worried about where to go.",
    ],
    r"custody of|guardian|welfare of the child|visitation": [
        "My ex-wife will not let me see my daughter",
    ],
    r"deposit": [
        "Deposit not returned",
    ],
    r"motor vehicles|motor accident|claims tribunal": [
        "My son was hit by a bus and lost his leg",
        "A truck hit my father on the highway and he died",
    ],
    r"testator|testatrix|\bwill\b.{0,40}(?:execut|attest)": [
        "My uncle is showing a fake will of my grandfather",
    ],
    r"quash": [
        "Someone filed a false police case against my family",
    ],
    r"pension": [
        "I retired in 2015 and my pension is still not released",
    ],
    r"sarfaesi|secured creditor|mortgage": [
        "The bank is going to auction my house over a loan",
        "The bank seized my shop because I missed the loan payments",
    ],
    r"arbitra": [
        "The arbitrator gave the award against us and it is wrong",
    ],
    r"maintenance|matrimonial": [
        "My wife left me and is asking for monthly money",
    ],
    r"trade ?mark|passing off": [
        "Another shop is selling clothes with our brand name",
    ],
    r"encroach|adverse possession|boundary|title": [
        "Neighbour built a wall on my plot",
    ],
    r"gratification|bribe|prevention of corruption": [
        "The patwari asked for a bribe",
    ],
    r"promotion|seniority": [
        "They passed me over and promoted my junior",
    ],
    r"ancestral|coparcen|joint family|partition|succession": [
        "My sisters want a share in our father's house",
        "My grandmother owned a house in Nagpur. She died in 2010 and did not leave any will. My father and his two brothers were all living there. Now my eldest uncle has put the house in his own name and says that my father has no share. We only learnt about it when we went to pay the property tax. We want our part of the house.",
    ],
    r"\bbail\b|section 302|murder": [
        "My brother was arrested in a murder case and he is still in jail",
    ],
    r"cheating|420": [
        "A man on the internet cheated me of two lakh rupees",
    ],
    r"insolvency|corporate debtor": [
        "My company is owed money by a firm that has gone bankrupt",
    ],
    r"admission": [
        "The university cancelled my admission",
    ],
    r"defam|reputation": [
        "The newspaper printed lies about me",
    ],
    r"divorce|marriage": [
        "My husband wants a divorce but I do not",
    ],
    r"pollut|environment": [
        "Factory is throwing dirty water into our river",
    ],
    r"condonation|limitation act|delay": [
        "The court dismissed my appeal because it was filed late",
    ],
    r"motor vehicles|motor accident|claims tribunal|insurer": [
        "On 4 January I was riding to work on my scooter. Near the flyover a truck came from the wrong side and hit me. My right leg was broken in two places and I was in hospital for forty days. I could not work for six months. The insurance company of the truck says that I was also at fault and is offering a very small amount.",
    ],
    r"disciplinary|departmental|inquiry officer|enquiry officer|dismissal from service": [
        "I am a clerk in the water department. In 2018 the officers called me and said that money was missing from the office. They gave me a charge sheet and suspended me the same week. The inquiry went on for three years and I was not allowed to see any papers. In the end they removed me from service. I have a clean record of twenty years.",
    ],
}

UNRELATED = [
    "I cooked rice and dal for dinner",
    "The weather is nice in Goa today",
    "How do I learn to play the guitar",
    "My phone screen is cracked and I need a new one",
    "asdf qwer zxcv hello",
    "I want to",
    "Hello how are you doing",
    "who will win the cricket world cup",
    "tell me a joke about lawyers",
    "I have a problem with",
    "What happened to me was that",
    "My name is Ravi and I live in Pune",
    "can you help me please",
    "best places to visit in Kerala in winter",
    "My dog is sick and not eating",
    "how to lose weight fast",
    "I was going to the",
    "Yesterday in the morning my",
    "I love watching films with my friends",
    "what is the time in London now",
    "My name is Priya and I am a teacher",
    "recipe for chicken biryani please",
    "the quick brown fox jumps over the lazy dog",
    "So basically the thing is that",
    "He came to my house and then he",
    "Is it going to rain tomorrow in Mumbai",
    "best laptop under fifty thousand rupees",
    "I need some advice about a personal matter",
    "My car is making a strange noise",
    "mera naam rahul hai aur main theek hoon",
    "Every summer we visit my grandparents in the hills. The train takes about nine hours and we always carry too much food. My cousin plays cards the whole way and my aunt tells the same three stories. This year it rained for most of the week so we stayed indoors. I still think it was the best holiday we have had in a long time.",
    "Two years ago I joined a gym near my office. The trainer was friendly and the machines were new. After a while I stopped going because of my work hours. Last week I met the trainer at a wedding and he asked me to come back. I am thinking about it but mornings are difficult for me. Perhaps I will start again after the holidays.",
]


def related(found: list[str], topic: str) -> int:
    _, meta = retrieval._load_index()
    shown = meta[meta["citation"].isin(found)]
    text = shown["chunk_text"].str.lower().str.replace(r"\s+", " ", regex=True)
    hits = text.str.contains(topic, regex=True).groupby(shown["citation"])
    return int(((hits.sum() >= 5) & (hits.mean() >= 0.15)).sum())


def main() -> None:
    right = wrong = empty = asked = 0
    for topic, sentences in RELATED.items():
        for sentence in sentences:
            found = retrieval.nearby(sentence[:800], 6) or []
            good = related(found, topic)
            right, wrong, empty, asked = right + good, wrong + len(found) - good, empty + (not found), asked + 1
            if good < len(found) or not found:
                print(f"{good} of {len(found)} related: {sentence[:90]}")
    shown = [sentence for sentence in UNRELATED if retrieval.nearby(sentence[:800], 6)]
    print(f"\n{asked} legal sentences: {right} related, {wrong} unrelated, {empty} with nothing shown")
    print(f"{len(UNRELATED)} other sentences: {len(shown)} showed judgments {shown}")


if __name__ == "__main__":
    sys.exit(main())
