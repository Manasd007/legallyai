export type Plate = {
  citation: string;
  page: string;
  running: string;
  width: number;
  marked: string;
  about: string;
  lines: string;
};

type Example = {
  question: string;
  found: string;
  tally: string;
  matches: string[];
  plate: Plate;
};

export const SPINES: Record<string, string> = {
  "[2021] 13 S.C.R. 823": "Dhariwal\nv. Union of India",
  "[2018] 13 S.C.R. 740": "Sanjay Jain\nv. Nat. Aviation",
  "[2016] 1 S.C.R. 697": "Raj Kumar\nv. Dir. of Education",
  "[2022] 1 S.C.R. 148": "Maharashtra SRTC\nv. Jayabhay",
  "[2018] 10 S.C.R. 881": "Kailash Singh\nv. Mayo College",
  "[2019] 7 S.C.R. 862": "TWAD Board\nv. M. Natesan",
  "[2022] 4 S.C.R. 287": "Local Self Govt.\nv. K. Chandran",
  "[2018] 11 S.C.R. 448": "Rajasthan SRTC\nv. Phool Chand",
  "[2015] 10 S.C.R. 1013": "V. K. Dubey\nv. Army Chief",
  "[2024] 12 S.C.R. 1235": "Jaggo\nv. Union of India",
  "[2022] 16 S.C.R. 693": "Abhay Jain\nv. Rajasthan HC",
  "[2018] 11 S.C.R. 759": "P.H.E.D. Ranchi\nv. Workmen",
  "[2018] 11 S.C.R. 455": "M. L. Singla\nv. PNB",
  "[2018] 5 S.C.R. 377": "Haryana Suraj\nv. Phool Chand",
  "[2020] 1 S.C.R. 512": "Sukhwinder Singh\nv. Jagroop Singh",
  "[2021] 4 S.C.R. 169": "Sukhbir\nv. Ajit Singh",
  "[2024] 9 S.C.R. 947": "Janardan Das\nv. D. P. Agarwalla",
  "[2024] 11 S.C.R. 1289": "Rohit Kochhar\nv. Vipul Infra.",
  "[2019] 7 S.C.R. 490": "B. Maha Lakshmi\nv. G. Appa Rao",
  "[2024] 11 S.C.R. 1325": "R. Shama Naik\nv. G. Srinivasiah",
  "[2024] 5 S.C.R. 612": "Rajesh Kumar\nv. Anand Kumar",
  "[2022] 16 S.C.R. 1002": "P. Ramasubbamma\nv. V. Vijayalakshmi",
  "[2022] 13 S.C.R. 250": "Krishnamurthy\nv. Krishnamurthy",
  "[2019] 9 S.C.R. 593": "G. S. Bhatia\nv. K. K. Robinson",
  "[2021] 6 S.C.R. 1125": "Y. B. Deshmukh\nv. R. K. Saindane",
  "[2022] 2 S.C.R. 455": "P. P. Chenaji\nv. M. Jagmalbhai",
  "[2015] 9 S.C.R. 1036": "Commercial\nMotors v. Tax",
  "[2023] 2 S.C.R. 756": "Income Tax Officer\nv. V. S. Bhatia",
  "[2022] 15 S.C.R. 232": "Income Tax Dept.\nv. L. K. Mandalia",
};

export const EXAMPLES: Example[] = [
  {
    question: "I was dismissed after 12 years with no notice and no inquiry",
    found: "14 volumes came off the shelf.",
    tally: "In 9 the appeal was allowed, in 1 it was dismissed, and 4 ended in between. An appeal can come from either side, so open one and see who won.",
    matches: ["[2021] 13 S.C.R. 823", "[2018] 13 S.C.R. 740", "[2016] 1 S.C.R. 697", "[2022] 1 S.C.R. 148", "[2018] 10 S.C.R. 881", "[2019] 7 S.C.R. 862", "[2022] 4 S.C.R. 287", "[2018] 11 S.C.R. 448", "[2015] 10 S.C.R. 1013", "[2024] 12 S.C.R. 1235", "[2022] 16 S.C.R. 693", "[2018] 11 S.C.R. 759", "[2018] 11 S.C.R. 455", "[2018] 5 S.C.R. 377"],
    plate: {
      citation: "[2016] 1 S.C.R. 697",
      page: "725",
      running: "RAJ KUMAR v. DIRECTOR OF EDUCATION",
      width: 31.2,
      marked: "ABC",
      about: "Raj Kumar drove for a school that let him go in 2003. The Court called the termination bad in law and said he was owed back wages.",
      lines: `~Answer to Point no. 4
>37. {The termination of the appellant is bad in law for non-}
{compliance with the mandatory provisions of Section 25F of the ID Act}
{and also Section 8(2) of the DSE Act.} Further, the respondent-School
has not produced any evidence on record to show that the retrenchment
of the appellant was necessary as he had become ‘surplus’. The
termination of the appellant was ordered in the year 2003 and he is
unemployed till date. The respondents have been unable to produce any
evidence to show that he was gainfully employed during that period and
{therefore he is entitled to back wages and other consequential benefits}
in view of the law laid down by this Court in the case of Deepali Gundu
Surwase v. Kranti Junior Adhyapak Mahavidyala (D.ED.) & Ors.
wherein it was held as under:|
"“22. The very idea of restoring an employee to the position which
"he held before dismissal or removal or termination of service
"implies that the employee will be put in the same position in which
"he would have been but for the illegal action taken by the employer.
"The injury suffered by a person, who is dismissed or removed or
"is otherwise terminated from service cannot easily be measured
"in terms of money. With the passing of an order which has the
"effect of severing the employer employee relationship, the latter’s
"source of income gets dried up. Not only the concerned employee,
"but his entire family suffers grave adversities. They are deprived
"of the source of sustenance. The children are deprived of nutritious
"food and all opportunities of education and advancement in life.
"At times, the family has to borrow from the relatives and other
"acquaintance to avoid starvation. These sufferings continue till
"the competent adjudicatory forum decides on the legality of the
"action taken by the employer. The reinstatement of such an
"employee, which is preceded by a finding of the competent judicial/
"quasi judicial body or Court that the action taken by the employer
"is ultra vires the relevant statutory provisions or the principles of
"natural justice, entitles the employee to claim full back wages. If
"the employer wants to deny back wages to the employee or contest
"his entitlement to get consequential benefits, then it is for him/her
"to specifically plead and prove that during the intervening period
"the employee was gainfully employed and was getting the same
"emoluments. Denial of back wages to an employee, who has`,
    },
  },
  {
    question: "The court refused to enforce my agreement to buy land",
    found: "12 volumes came off the shelf.",
    tally: "In 4 the appeal was allowed, in 5 it was dismissed, and 3 ended in between. That is too close to lean either way, so it calls it mixed.",
    matches: ["[2020] 1 S.C.R. 512", "[2021] 4 S.C.R. 169", "[2024] 9 S.C.R. 947", "[2024] 11 S.C.R. 1289", "[2019] 7 S.C.R. 490", "[2024] 11 S.C.R. 1325", "[2024] 5 S.C.R. 612", "[2022] 16 S.C.R. 1002", "[2022] 13 S.C.R. 250", "[2019] 9 S.C.R. 593", "[2021] 6 S.C.R. 1125", "[2022] 2 S.C.R. 455"],
    plate: {
      citation: "[2020] 1 S.C.R. 512",
      page: "519",
      running: "SUKHWINDER SINGH v. JAGROOP SINGH & ANR.",
      width: 31.3,
      marked: "DEFGH",
      about: "The buyer in this one said he had been ready to pay the balance. The Court found his evidence for that insufficient.",
      lines: `examined the witnesses as PW2 to PW4. The documents at Exhibits
P1 to P9 were marked. The defendant No.2 examined himself as DW1
and examined two witnesses as DW2 and DW3. The Trial Court with
reference to the said evidence has decreed the suit. The Lower Appellate
Court has re-appreciated the material on record and concurred with the
Trial Court. The High Court though was examining the Second Appeal
where limited scope for reappreciation of the evidence is available, it is
noticed that the High Court has not even adverted to the basic
requirements to arrive at its conclusion. Be that as it may, considering
that the suit in question was filed seeking for specific performance, the
consideration to that effect as made by the Trial Court and endorsed by
the Lower Appellate Court as also the High Court will have to be noticed
cumulatively.|
>9. The suit being the one for specific performance of the contract
on payment of the balance sale consideration, {the readiness and}
{willingness was required to be proved by the plaintiff} and was to be
considered by the Courts below as a basic requirement if a decree for
specific performance is to be granted. In the instant case though the
defendant No.2 had denied the agreement as also the receipt of the
earnest money, the same would not be of consequence as the agreement
claimed by the plaintiff is with the defendant No.1 and the contention of
the defendant No.2 to deny the same is without personal knowledge on
that aspect. However, even in the absence of the defence put forth, the
plaintiff was required to prove his readiness and willingness and that
aspect of the matter was to be considered by the Courts below. In the
present case though the plaintiff examined himself as PW1, as also PW2
and PW3, the document writer, and the witness to the agreement who
stated with regard to the execution of the agreement, {the evidence to}
{prove the readiness and willingness with regard to the resources to pay}
{the balance sale consideration is insufficient.} In the absence of denial
by the defendant No.1, even if the payment of Rs.69,500/- and the claim
by the plaintiff of having gone to the office of Sub-Registrar on 15.06.2004
is accepted, the fact as to whether the plaintiff had notified the defendant
No.1 about he being ready with the balance sale consideration and calling
upon the plaintiff to appear before the Sub-Registrar and execute the
Sale Deed was required to be proved. From among the documents
produced and marked as Exhibit P1 to P9 there is no document to that
effect, more particularly to indicate the availability of the balance sale`,
    },
  },
  {
    question: "A tax officer reopened my assessment after four years",
    found: "Only 3 volumes came off the shelf.",
    tally: "It needs at least 5 to give an outlook, so it doesn’t give one. It shows you the judgments and stops there.",
    matches: ["[2015] 9 S.C.R. 1036", "[2023] 2 S.C.R. 756", "[2022] 15 S.C.R. 232"],
    plate: {
      citation: "[2015] 9 S.C.R. 1036",
      page: "1037",
      running: "COMMERCIAL MOTORS LTD. v. COMMISSIONER OF TRADE TAX",
      width: 25,
      marked: "BC",
      about: "In this one the notice came more than eight years after the assessment year ended, and the Court held the reassessment was not valid.",
      lines: `been amended on 30.4.2001 and the previous provision
that contained the words “eight years from the end of
such year” have been substituted by “six years from the
end of such year or March 31, 2002 whichever is later”.
Original assessment order is dated 25.2.1995 and the
notice for reassessment is dated 13.3.2002. For the
purpose of limitation under Section 21(1) and the first
proviso, the period of limitation is to be counted from
the end of the relevant assessment year i.e. 31.3.1991.
{Thus, the notice dated 13.3.2002 was beyond six years}
{or even eight years of the end of assessment year} i.e.
1990-91. The question is whether the notice is saved by
the expression “six years from the end of such year or
March 31, 2002. There can be no iota of doubt that period
of six years would have the full effect in respect of fresh
assessment or reassessment, where notice is issued or
after the date the proviso came into force. [Para 16]
[1053-E-H; 1054-A-B]|
>2. The law in force in the assessment year is to be
applied unless there is an amendment which comes into
force having retrospective operation. The State
legislature has intentionally reduced the period from
eight years to six years. However, the outer limit has
been fixed either six years or March 31, 2002. The
amendment is not only beneficial to the assessee but
also intends to protect the interest of the revenue. Prior
to this amendment, the period of limitation was eight
years. There could be cases which were pending by
virtue of issue of notice as the earlier limitation period
was eight years under the pre-amended proviso. The
intention of the latter part of the proviso is to save such
pending assessments and that is why a specific date,
that is, March 31, 2002 has been incorporated. While
reducing the period from eight years to six years, time`,
    },
  },
];

export const TRACE = {
  question: "My employer terminated me without notice or any inquiry after 12 years of service. Can I challenge the dismissal?",
  searched: [
    "[2015] 10 S.C.R. 1013",
    "[2015] 15 S.C.R. 555",
    "[2015] 3 S.C.R. 921",
    "[2015] 5 S.C.R. 474",
    "[2015] 6 S.C.R. 437",
    "[2015] 9 S.C.R. 890",
    "[2016] 1 S.C.R. 697",
    "[2016] 6 S.C.R. 635",
    "[2016] 6 S.C.R. 851",
    "[2017] 1 S.C.R. 550",
    "[2017] 2 S.C.R. 1",
    "[2018] 10 S.C.R. 881",
    "[2018] 11 S.C.R. 448",
    "[2018] 11 S.C.R. 455",
    "[2018] 11 S.C.R. 759",
    "[2018] 13 S.C.R. 281",
    "[2018] 13 S.C.R. 740",
    "[2018] 5 S.C.R. 377",
    "[2019] 11 S.C.R. 809",
    "[2019] 7 S.C.R. 862",
    "[2019] 8 S.C.R. 669",
    "[2020] 10 S.C.R. 596",
    "[2020] 13 S.C.R. 1191",
    "[2020] 13 S.C.R. 571",
    "[2020] 3 S.C.R. 514",
    "[2021] 13 S.C.R. 823",
    "[2021] 2 S.C.R. 677",
    "[2021] 6 S.C.R. 1131",
    "[2022] 1 S.C.R. 148",
    "[2022] 1 S.C.R. 246",
    "[2022] 16 S.C.R. 693",
    "[2022] 4 S.C.R. 287",
    "[2022] 5 S.C.R. 704",
    "[2022] 7 S.C.R. 928",
    "[2023] 14 S.C.R. 424",
    "[2023] 2 S.C.R. 30",
    "[2024] 1 S.C.R. 21",
    "[2024] 10 S.C.R. 2303",
    "[2024] 12 S.C.R. 1235",
    "[2024] 3 S.C.R. 627",
    "[2024] 8 S.C.R. 8",
  ],
  reread: [
    "[2015] 10 S.C.R. 1013",
    "[2016] 1 S.C.R. 697",
    "[2018] 10 S.C.R. 881",
    "[2018] 11 S.C.R. 448",
    "[2018] 11 S.C.R. 455",
    "[2018] 11 S.C.R. 759",
    "[2018] 13 S.C.R. 740",
    "[2018] 5 S.C.R. 377",
    "[2019] 7 S.C.R. 862",
    "[2021] 13 S.C.R. 823",
    "[2022] 1 S.C.R. 148",
    "[2022] 16 S.C.R. 693",
    "[2022] 4 S.C.R. 287",
    "[2024] 10 S.C.R. 2303",
    "[2024] 12 S.C.R. 1235",
  ],
  counted: [
    "[2021] 13 S.C.R. 823",
    "[2018] 13 S.C.R. 740",
    "[2016] 1 S.C.R. 697",
    "[2022] 1 S.C.R. 148",
    "[2018] 10 S.C.R. 881",
    "[2019] 7 S.C.R. 862",
    "[2022] 4 S.C.R. 287",
    "[2018] 11 S.C.R. 448",
    "[2015] 10 S.C.R. 1013",
    "[2024] 12 S.C.R. 1235",
    "[2022] 16 S.C.R. 693",
    "[2018] 11 S.C.R. 759",
    "[2018] 11 S.C.R. 455",
    "[2018] 5 S.C.R. 377",
  ],
  written: [
    "[2021] 13 S.C.R. 823",
    "[2018] 13 S.C.R. 740",
    "[2024] 10 S.C.R. 2303",
    "[2016] 1 S.C.R. 697",
  ],
};
