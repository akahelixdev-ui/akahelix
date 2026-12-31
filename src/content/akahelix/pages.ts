// Every word on Home, AKA-Imprint and HHF, section by section, as in the CEO's private preview
// (30 December 2026). Do not add claims, prices, badges, client names or certificate numbers here.
import {
  AIM,
  CALL,
  CLOSE,
  COVER,
  FAQ,
  FOUNDER,
  GOALS,
  HERO,
  INDEPENDENCE,
  LINKS,
  NEW_YORK,
  STAGES,
  STANDARDS,
  STARTS,
  WHO,
} from "./company";
import { COURSE_INTRO, COURSES } from "./courses";
import { FOUNDATION as F } from "./foundation";
import { IMPRINT as I } from "./imprint";
import { MENU } from "./tests";

const mail = (subject: string, body = "") =>
  `mailto:${LINKS.email}?subject=${encodeURIComponent(subject)}${body && `&body=${encodeURIComponent(body)}`}`;
const each = <T extends object>(list: readonly T[]) => list.map((x) => ({ ...x }));

export const home = {
  title: "AKAHELIX | Molecular and cytogenetics laboratory consulting",
  description:
    "Laboratory setup, genetics courses, rare disease research and a family foundation: independent advice for molecular pathology and cytogenetics laboratories, and education in medical genetics.",
  top: { title: HERO.title, text: HERO.text, button: CALL, link: LINKS.contact },
  doors: {
    title: "One purpose, four doors: genetics that reaches the patient.",
    items: [
      {
        name: "AKAHELIX",
        title: "Build the laboratory",
        text: "Setup, validation and inspection readiness for molecular and cytogenetics laboratories.",
        button: "See the test menu",
        link: "#tests",
        tone: "blue",
        art: "lab",
      },
      {
        name: "AKA-BIO",
        title: "Meet the person behind it",
        text: "A career at the bedside, at the research bench and in the diagnostic laboratory.",
        button: "Read the profile",
        link: LINKS.bio,
        tone: "ink",
        art: "person",
      },
      {
        name: "AKA-Imprint",
        title: "Learn, and research together",
        text: "A book, online courses, and open invitations to work together on genetic disease and cancer.",
        button: "Open AKA-Imprint",
        link: LINKS.imprint,
        tone: "yellow",
        art: "book",
      },
      {
        name: "HHF",
        title: "Reach the family",
        text: "The Halim-Hashi Foundation: genetics education for families, with free leaflets in Bangla and English.",
        button: "Visit the Foundation",
        link: LINKS.foundation,
        tone: "green",
        art: "door",
      },
    ],
  },
  aim: {
    title: AIM.title,
    text: AIM.text,
    items: STARTS.map((s) => ({
      title: s.title,
      text: s.text,
      points: s.items,
      button: s.link,
      link: "#stages",
    })),
  },
  tests: {
    title: MENU.title,
    text: MENU.text,
    facts: MENU.facts.map((f) => {
      const [title, ...rest] = f.split("|");
      return { title, text: rest.join("|") };
    }),
    note: MENU.note,
    packageTitle: MENU.packageTitle,
    package: MENU.package,
    routes: Object.entries(MENU.routes).map(([name, text]) => ({ name, text })),
  },
  stages: {
    title: "Pick what you need. See which stages it takes.",
    text: "Every engagement follows the same route, and you sign off each stage. Most open with stage 1, so you see the gaps before you commit.",
    stages: each(STAGES),
    goals: GOALS.map((g) => ({ label: g.label, marks: g.stages })),
  },
  cover: {
    title: "What we cover",
    items: COVER.map((c) => ({ title: c.title, text: c.text, art: c.art, picture: "", alt: "" })),
    who: each(WHO),
  },
  standards: {
    title: "One plan that covers every body that inspects you.",
    items: STANDARDS.map((s) => ({ title: s.name, text: s.text, points: s.items })),
    ask: NEW_YORK.ask,
    text: NEW_YORK.text,
  },
  founder: {
    name: FOUNDER.name,
    role: FOUNDER.role,
    text: FOUNDER.text,
    promise: FOUNDER.promise,
    button: FOUNDER.link,
    link: LINKS.bio,
    facts: each(FOUNDER.facts),
  },
  questions: { title: "Questions clients ask", items: each(FAQ) },
  call: { title: CLOSE.title, text: CLOSE.text, button: CALL, link: LINKS.contact, tone: "blue" },
};

/** One reply form for each invitation: its own subject, the same few questions. */
const answer = (topic: string, ...ask: string[]) =>
  mail(
    `Open invitation: ${topic}`,
    [
      "Name, degree and institution:",
      "",
      "Country:",
      "",
      ...ask.flatMap((x) => [x, ""]),
      "Please leave out every patient detail.",
    ].join("\n"),
  );
const PROJECT = [
  "The gene or disease:",
  "The question, in five lines:",
  "Funder and deadline, if you have one:",
  "What you would like help with:",
];
const INVITATIONS = [
  {
    title: "Cystic fibrosis",
    text: "For teams who see children or adults with cystic fibrosis, or with an illness that looks like it.",
    points: [
      "Which CFTR variants do your patients carry, and does the test you use find them?",
      "When CFTR does not explain the illness, do the sodium channel (ENaC) genes add to it? This includes bronchiectasis with or without elevated sweat chloride (BESC1, 2 and 3).",
      "How can a hospital with little access to sweat testing reach a sound diagnosis?",
    ],
    record:
      "Dr. Azad has published research on CFTR and the three ENaC genes in cystic fibrosis-like disease since 2009.",
    button: "Answer: cystic fibrosis",
    link: answer("cystic fibrosis", ...PROJECT),
  },
  {
    title: "Spinal muscular atrophy (SMA)",
    text: "For neurologists, pediatricians, obstetricians and laboratories who want to find SMA earlier.",
    points: [
      "How common are SMN1 carriers in your population, and how many are silent carriers whom a simple copy count misses?",
      "What would a pilot of newborn screening need: the test, the follow-up and the consent?",
      "How should SMN2 copy number be measured and reported for patients?",
    ],
    record:
      "Dr. Azad published a carrier test that also looks for silent carriers in 2020, and is a contributing author of the 2025 CLSI guideline on newborn screening for SMA.",
    button: "Answer: SMA",
    link: answer("spinal muscular atrophy", ...PROJECT),
  },
  {
    title: "Core research",
    text: "For laboratory scientists who study how a gene change causes disease, or who need a method that does not exist yet where they work. Institutes and companies can order it as contract research.",
    points: [
      "Develop and validate a genetic test, with acceptance limits and a report that an inspector can follow.",
      "Study what a variant does to the gene and the protein, in cells or in patient samples.",
      "Interpret variants in writing, with public databases and the ACMG/AMP rules, on coded data only.",
    ],
    record:
      "Dr. Azad’s own laboratory work covers sequencing, genotyping, gene expression and CRISPR gene editing.",
    button: "Answer: core research",
    link: answer("core research", ...PROJECT),
  },
  {
    title: "Rare genetic diseases",
    text: "For physicians with a patient, a family or a group of families whose illness still has no name or no known cause.",
    points: [
      "Choose the right first test for an undiagnosed family, and the next one if it finds nothing.",
      "Describe a new or rarely seen gene change for a journal, with the family’s consent.",
      "Count and describe the rare diseases of your region. For Bangladesh, this can prepare the way for [BIROL](#birol).",
    ],
    record:
      "Dr. Azad’s 2009 study is the source of a disease entry in OMIM, the catalog of human genetic disease (BESC2, entry 613021).",
    button: "Answer: rare diseases",
    link: answer("rare genetic diseases", ...PROJECT),
  },
  {
    title: "Inherited cancer syndromes",
    text: "For oncologists, surgeons and geneticists who see the same cancer return in one family, or cancer at a young age.",
    points: [
      "Which variants in BRCA1, BRCA2 and the mismatch repair genes are found in your families?",
      "What should be done with variants of uncertain meaning, which are more common in populations that have been studied less?",
      "How can testing reach the relatives who are still healthy?",
    ],
    record:
      "Dr. Azad has published research on inherited gene variants in the risk and survival of lung, head and neck, and esophageal cancer.",
    button: "Answer: inherited cancer",
    link: answer("inherited cancer syndromes", ...PROJECT),
  },
  {
    title: "Solid and hematological cancers",
    text: "For cancer centers and pathologists who want to know which gene changes drive the tumors, leukemias and lymphomas they treat.",
    points: [
      "Which changes are common in the lung, head and neck, or other solid tumors of your patients?",
      "Which small set of tests would guide treatment in leukemia first, for example BCR::ABL1, FLT3 and NPM1?",
      "How can response to treatment, or the graft after a transplant, be followed by sequencing?",
    ],
    record:
      "Dr. Azad has published on lung, head and neck, esophageal and prostate cancer, on sarcoma, and on sequencing for transplant follow-up.",
    button: "Answer: cancer research",
    link: answer("solid and hematological cancers", ...PROJECT),
  },
  {
    title: "Grant proposal",
    text: "For applicants who have the question and the patients, and want a stronger laboratory genetics plan before the deadline.",
    points: [
      "Study design: which patients, which genes, which method, and how many samples are enough.",
      "The laboratory genetics sections, with a validation and quality plan.",
      "A named advisory role in the project, where the funder allows it.",
      "A second reader for a finished proposal or a manuscript.",
    ],
    record:
      "For a grant from the US National Institutes of Health, talk with your institution’s grants office first: rules for partners outside the United States changed in 2025.",
    button: "Answer: grant proposal",
    link: answer(
      "grant proposal",
      "The topic, in five lines:",
      "Funder and deadline:",
      "What is already written:",
      "What you would like help with:",
    ),
  },
  {
    title: "Academic partnership",
    text: "For universities, medical colleges and teaching hospitals that want medical genetics in their program and in their research.",
    points: [
      "Guest lectures and case sessions, or one of [our courses](#courses) for your own group.",
      "Advice to master’s and doctoral students, together with their supervisor.",
      "Joint papers, with authorship by contribution.",
    ],
    record: "",
    button: "Answer: academic partnership",
    link: answer(
      "academic partnership",
      "Department and program:",
      "What you would like to build together:",
      "When you would like to start:",
    ),
  },
];

export const imprint = {
  title: "AKA-Imprint | Book, courses and open invitations",
  description:
    "The book Genetic Blueprint: Bench to Bed, online genetics courses for physicians and scientists in South and Southeast Asia, and open invitations to work together on cystic fibrosis, SMA, rare disease, cancer genetics and grant proposals.",
  top: {
    title: "Teach the reasoning. Then use it, together.",
    text: "AKA-Imprint is the publishing, teaching and research side of AKAHELIX INC. Read the book, take a course, or answer an open invitation.",
    book: I.book,
    subtitle: I.subtitle,
    author: I.author,
    picture: "",
    caption: "Working drawing. The cover is not final.",
    jumps: [
      { label: "The book", link: "#book" },
      { label: "Courses", link: "#courses" },
      { label: "Open invitations", link: "#invitation" },
    ],
  },
  book: {
    title: I.book,
    about: I.about,
    readersTitle: I.readersTitle,
    readers: I.readers,
    statusTitle: I.statusTitle,
    status: `${I.status} The paperback is planned through IngramSpark, for sale on Amazon and in bookshops.`,
    button: I.ask,
    link: mail("Genetic Blueprint"),
    shopButton: "Buy the book",
    shop: "",
    partsTitle: I.partsTitle,
    parts: I.parts,
    partsNote: I.partsNote,
    note: I.note,
  },
  courses: {
    title: COURSE_INTRO.title,
    text: COURSE_INTRO.text,
    first: COURSE_INTRO.first,
    items: COURSES,
    limits: COURSE_INTRO.limits,
    independence: COURSE_INTRO.independence,
    button: COURSE_INTRO.cta,
    link: mail(
      "Genetics courses: I am interested",
      "Name and profession:\n\nCountry:\n\nCourse (1, 2 or 3):\n",
    ),
    fileButton: "Download the course guide",
    file: "/courses/AKA-Imprint_Course_Guide.docx",
  },
  invitation: {
    label: "Open invitations",
    title: "Eight invitations to work together",
    text: "For physicians and scientists in South and Southeast Asia who have the patients, the question and the will, and want an experienced partner in genetics.",
    topics: INVITATIONS,
    rows: [
      {
        name: "Who can answer",
        text: "Physicians, geneticists and laboratory scientists at a hospital, university or institute in South or Southeast Asia. Bangladesh and its neighbors are especially welcome. For contract research, institutes and companies in any country can write.",
      },
      {
        name: "What stays yours",
        text: "You remain the applicant and the author. Your institution holds the award, the ethics approval and the patients’ data. We advise; we do not write in your name.",
      },
      {
        name: "Honorarium",
        text: "A fee for named work, agreed in writing before it starts. It never depends on whether a proposal wins. Where a funder limits such fees, its rules come first.",
      },
      {
        name: "How to answer",
        text: "Choose an invitation and send one page. No patient details. The first conversation is free, and there is no closing date.",
      },
    ],
    button: "",
    link: "",
    button2: "See who you would work with",
    link2: LINKS.bio,
    note: "These invitations do not offer funding, and AKAHELIX INC. is not a funding agency.",
  },
  birol: {
    bangla: "বিরল",
    name: "BIROL",
    meaning: "Bangladesh Inherited and Rare disease OnLine database",
    title: "Birol means “rare” in Bangla. That is what the database is for.",
    text: F.projectText,
    items: each(F.project),
    tableTitle: F.projectGenesTitle,
    genes: each(F.projectGenes),
    note: "This is a plan and a working name. The database does not exist yet and collects no data.",
    credit:
      "We build on earlier work. The [Bangladesh Genetic Disease Database](https://bgdd.sust.edu/about/) of Shahjalal University of Science and Technology came first. BIROL should add to it, not repeat it.",
  },
  pay: {
    title: "Book and pay, from any country",
    text: "Fees are agreed in writing first. Then you receive a personal payment link.",
    show: "all",
    steps: [
      "You write to us, and we agree on the work or the course.",
      "You receive a secure link with the exact amount in US dollars.",
      "You pay by American Express, Visa, Mastercard or another international card, and the receipt comes by e-mail.",
    ],
    note: "The card is typed on the page of our payment provider, Stripe. AKAHELIX never sees or keeps a card number.",
  },
};

// HHF family leaflets and posters, edition of 30 December 2026: picture first, in Bangla and English. Files: public/leaflets/<id>-bangla.pdf, <id>-english.pdf, <id>.webp.
const LEAFLETS: [string, string, string, string][] = [
  ["what-is-a-genetic-test", "জেনেটিক পরীক্ষা কী?", "What is a genetic test?", "ছবিতে সহজ উত্তর"],
  [
    "before-your-appointment",
    "ডাক্তারের কাছে যাওয়ার আগে",
    "Before you see the doctor",
    "জিনের অসুখ নিয়ে দেখা করার প্রস্তুতি",
  ],
  [
    "questions-to-ask",
    "ডাক্তারকে কী কী জিজ্ঞাসা করবেন",
    "Questions to ask the doctor",
    "ছবি দেখিয়ে জিজ্ঞাসা করুন",
  ],
  [
    "recessive-inheritance",
    "মা-বাবা সুস্থ, তবু সন্তান অসুস্থ কেন?",
    "Healthy parents, ill child. Why?",
    "রিসেসিভ ইনহেরিটেন্স (এআর)",
  ],
  [
    "dominant-inheritance",
    "মা বা বাবার অসুখ থাকলে",
    "When mother or father has the illness",
    "ডমিন্যান্ট ইনহেরিটেন্স (এডি)",
  ],
  [
    "x-linked-inheritance",
    "কেন ছেলেদেরই বেশি হয়?",
    "Why are mostly boys ill?",
    "সেক্স লিংকড ইনহেরিটেন্স (এক্স লিংকড)",
  ],
  ["chromosome-changes", "ক্রোমোজোমের পরিবর্তন", "Chromosome changes", "একটি বেশি, বা কিছু অংশ কম"],
  [
    "chromosome-translocations",
    "ক্রোমোজোমের জায়গা বদল",
    "When chromosomes swap places",
    "ক্রোমোজোম স্থানান্তর",
  ],
  [
    "cvs-test",
    "গর্ভের শুরুর দিকে পরীক্ষা (সিভিএস)",
    "A test early in pregnancy (CVS)",
    "কোরিয়নিক ভিলাস স্যাম্পলিং",
  ],
  ["amniocentesis", "গর্ভের পানি পরীক্ষা", "Testing the water around the baby", "অ্যামনিওসেন্টেসিস"],
  ["genetic-glossary", "ডাক্তারের কথা, সহজ ভাষায়", "Doctor’s words, made easy", "জিনের ছবির অভিধান"],
  ["cystic-fibrosis", "সিস্টিক ফাইব্রোসিস (সিএফ)", "Cystic fibrosis (CF)", "নোনা ত্বক, কাশি সারে না"],
  [
    "spinal-muscular-atrophy",
    "স্পাইনাল মাসকুলার অ্যাট্রফি (এসএমএ)",
    "Spinal muscular atrophy (SMA)",
    "চোখ চটপটে, শরীর দুর্বল",
  ],
  [
    "duchenne-muscular-dystrophy",
    "ডুশেন মাসকুলার ডিস্ট্রফি (ডিএমডি)",
    "Duchenne muscular dystrophy (DMD)",
    "ছোট ছেলে বারবার পড়ে যায়",
  ],
];
const POSTERS: [string, string, string, string][] = [
  [
    "poster-genetic-test",
    "পরিবারে একই অসুখ বারবার হচ্ছে?",
    "Does an illness run in your family?",
    "",
  ],
  ["poster-cystic-fibrosis", "শিশুকে চুমু দিলে নোনা লাগে?", "Does your child taste salty?", ""],
  [
    "poster-spinal-muscular-atrophy",
    "শিশু নেতিয়ে থাকে? দেরি করবেন না।",
    "Is your baby floppy? Do not wait.",
    "",
  ],
  [
    "poster-duchenne-muscular-dystrophy",
    "সে কি এভাবে উঠে দাঁড়ায়?",
    "Does he stand up like this?",
    "",
  ],
];
const papers = (list: [string, string, string, string][]) =>
  list.map(([id, title, english, text]) => ({
    title,
    english,
    text,
    picture: `/leaflets/${id}.webp`,
    file: `/leaflets/${id}-bangla.pdf`,
    print: `/leaflets/${id}-english.pdf`,
  }));

export const hhf = {
  title: "Halim-Hashi Foundation (HHF)",
  description:
    "A family foundation, being set up, for medical genetics education in Bangladesh. Free genetics leaflets in Bangla and English for families everywhere.",
  top: { name: F.name, title: F.title, text: F.text, status: F.status },
  leaflets: {
    title: "জিনের কথা, সহজ ছবিতে\nGenetics in simple pictures",
    text: "Free leaflets for families, in Bangla and in English. One picture and one short sentence at a time, so that everyone can follow. Read them on your phone, or print them on one sheet of A4 paper and fold it in three.",
    items: papers(LEAFLETS),
    readText: "বাংলা",
    printText: "English",
    note: "Author: Abul Kalam Azad. Design and graphics concept: Tarana Halim. Edition of 30 December 2026. With thanks to Guy’s and St Thomas’ Hospital, London, and EuroGentest, whose leaflets Abul Kalam Azad translated into Bangla in 2009, and to Rebecca J Kent for the cover paintings. General information only: it does not replace a talk with your doctor or genetic counselor.",
    tone: "cream",
  },
  posters: {
    title: "দেয়ালের পোস্টার\nPosters for the clinic wall",
    text: "For hospitals, clinics and schools. Size A3.",
    items: papers(POSTERS),
    readText: "বাংলা",
    printText: "English",
    note: "",
    tone: "white",
  },
  story: {
    title: F.homeTitle,
    text: F.home.join("\n\n"),
    sign: F.sign,
    familyTitle: F.familyTitle,
    family: each(F.family),
  },
  promise: { title: F.promiseTitle, items: each(F.promise) },
  learn: {
    title: "What AKA-Imprint gives to the Foundation",
    text: "The courses and the database are made at AKA-Imprint. They serve the first purpose of the Foundation: education.",
    tone: "white",
    items: [
      {
        title: "Genetics courses",
        text: "Three short online courses, twelve modules, for physicians and scientists in countries where training in medical genetics is hard to find.",
        points: [],
        picture: "",
        alt: "",
        button: "See the courses",
        link: `${LINKS.imprint}#courses`,
      },
      {
        title: "BIROL, the rare disease database",
        text: "A database planned for Bangladesh, so that families and doctors no longer depend only on data from other populations.",
        points: [],
        picture: "",
        alt: "",
        button: "Read about BIROL",
        link: `${LINKS.imprint}#birol`,
      },
    ],
  },
  plans: {
    title: F.plansTitle,
    text: F.plansText,
    items: F.plans.map((g) => ({ name: g.name, plans: each(g.items) })),
    note: F.plansNote,
  },
  pictures: {
    title: F.explainTitle,
    text: F.explainText,
    key1: F.explainKey[0],
    key2: F.explainKey[1],
    parents: F.explainParents,
    children: each(F.explainChildren),
    note: F.explainNote,
  },
  founders: {
    title: F.foundersTitle,
    items: F.founders.map((p) => ({ ...p, picture: "", alt: "" })),
    button: F.ask,
    link: mail("Halim-Hashi Foundation"),
    note: F.note,
  },
};

export const bio = {
  title: "Abul Kalam Azad: a career in genetics",
  description:
    "Dr. Abul Kalam Azad, physician and laboratory geneticist: experience gained at the bedside, in research and in the diagnostic laboratory, and the services AKAHELIX offers.",
};

/** The words around every page: tabs, contact details and footer. */
export const frame = {
  company: "AKAHELIX INC.",
  place: "Port Chester, New York",
  email: LINKS.email,
  phone: LINKS.phone,
  phoneHref: LINKS.phoneHref,
  button: CALL,
  independence: INDEPENDENCE,
  rights: "© 2026 AKAHELIX INC.",
};
