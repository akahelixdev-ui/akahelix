// Every word on the Home tab is in this file.
// Source: AKAHELIX website files, index.html and services.html, approved 21 December 2026.
// Do not add claims, client names, employer names, prices, badges or certificate numbers.

export const LINKS = {
  home: "/",
  bio: "/aka-bio",
  imprint: "/aka-imprint",
  foundation: "/hhf",
  portal: "https://app.akahelix.com",
  contact: "/contact", // the enquiry form that already exists on the site
  services: "/services",
  // The approved Privacy and Terms texts are not on the live site yet.
  // Set these to '/privacy' and '/terms' when those pages exist; until then the footer leaves them out.
  privacy: null as string | null,
  terms: null as string | null,
  email: "azad@akahelix.com",
  phone: "(914) 510-3312",
  phoneHref: "tel:+19145103312",
};

export const CALL = "Book a free discovery call";

export const HERO = {
  title: "From an empty room, or an existing lab, to inspection-ready.",
  text: "AKAHELIX plans new molecular and cytogenetics laboratories with you, and helps existing ones bring their tests up to CLIA, CAP and New York State standards.",
};

export type Stage = { name: string; short: string; does: string; get: string };

export const STAGES: Stage[] = [
  {
    name: "Assess",
    short: "Test menu, gaps and cost",
    does: "Review your test menu, volumes, space, staff and current procedures. For an existing laboratory, a line-by-line gap check against the current CLIA, CAP and New York State requirements.",
    get: "A gap report, test-menu priorities, a cost model and a plan naming the stages you need.",
  },
  {
    name: "License",
    short: "CLIA, New York and CAP applications",
    does: "Map each test to the right certificate, permit category and director qualifications. Prepare the CLIA, New York State and CAP applications for your director to sign. For laboratories abroad, the CAP or ISO 15189 route.",
    get: "Completed applications, a director and personnel qualification matrix, and a regulatory calendar.",
  },
  {
    name: "Plan",
    short: "Layout, equipment and LIS",
    does: "Lay out the laboratory: separate pre- and post-amplification areas, a cytogenetics culture area, safety and storage. Specify instruments and the laboratory information system.",
    get: "Floor plan, equipment list with qualification needs, and a capital plan.",
  },
  {
    name: "Quality",
    short: "Manual, procedures and training",
    does: "Build the quality system: document control, procedures, quality control, corrective action, internal audit and management review. Train the staff.",
    get: "Quality manual, procedure library, training records and quality indicators.",
  },
  {
    name: "Molecular",
    short: "Validation and New York files",
    does: "Verify FDA-cleared kits and validate laboratory-developed tests: accuracy, precision, reportable range, sensitivity and specificity. Cover next-generation sequencing and its bioinformatics pipeline. Write the New York State submission.",
    get: "Validation plans and reports, and New York test packages ready to submit.",
  },
  {
    name: "Cytogenetics",
    short: "Karyotype, FISH and microarray",
    does: "Set up karyotype, FISH and HER2 ISH workflows, culture and specimen procedures, and ISCN reporting. Validate probes, chromosomal microarray or optical genome mapping.",
    get: "Procedures, probe and array validation files, and New York packages where they are needed.",
  },
  {
    name: "People",
    short: "Competency, LIS and proficiency testing",
    does: "Document qualifications, build the competency program, validate the laboratory information system, and match every test to proficiency testing or an alternative assessment.",
    get: "Personnel files, competency records, LIS validation, proficiency testing plan and CAP activity menu.",
  },
  {
    name: "Inspect",
    short: "Mock inspection and fixes",
    does: "Run a mock inspection against the current checklists, for CAP and NYSDOH survey readiness and CLIA compliance. Coach the team, support you during the real inspection, and help draft responses to findings.",
    get: "A mock inspection report, an evidence register, and draft responses for your director to approve.",
  },
];

// One letter per stage: y = we run it, m = only if the test menu needs it, n = usually not needed.
export const GOALS: { label: string; stages: string }[] = [
  { label: "Build a new laboratory", stages: "yyyymmyy" },
  { label: "First CAP accreditation for a running laboratory", stages: "yynynnyy" },
  { label: "New York State permit, including laboratories outside New York", stages: "yynymmyy" },
  { label: "New York State approval for a laboratory-developed test", stages: "ynnnmmnn" },
  { label: "Add a new test or platform", stages: "ynnymmyn" },
  { label: "Bring a send-out test in-house", stages: "ynyymmyn" },
  { label: "Laboratory abroad to CAP or ISO 15189", stages: "yynymmyy" },
  { label: "Inspection coming up, need a mock inspection", stages: "nnnnnnny" },
];

export const AIM = {
  title: "Laboratories that are ready for inspection, and stay ready for the next one.",
  text: "We work only in laboratory genetics: molecular pathology and cytogenetics. Every plan, validation and procedure we write is checked against the current federal, CAP and New York State requirements.",
};

export const STARTS = [
  {
    title: "Build a new laboratory",
    text: "You have a space, a budget and a test menu in mind. We guide you from floor plan to first patient result, with the applications, validations and records your director needs.",
    items: [
      "Feasibility, cost model and a floor plan with separate pre- and post-PCR areas",
      "CLIA, New York State and CAP applications, prepared for your director to sign",
      "Assay validation, procedures, quality system and staff training",
    ],
    link: "See all eight stages",
  },
  {
    title: "Bring an existing lab to standard",
    text: "You already test patients and want accreditation, a state permit or approval for a new test. We find the gaps and help you close them.",
    items: [
      "Gap assessment against CLIA, CAP and NYSDOH requirements",
      "New York State LDT submissions and validation reports",
      "Mock inspection against the current checklists, and help with deficiency responses",
    ],
    link: "Find your entry point",
  },
];

export const STANDARDS = [
  {
    name: "CAP",
    text: "Laboratory Accreditation Program checklists",
    items: [
      "All Common",
      "Laboratory General",
      "Molecular Pathology",
      "Cytogenetics, including HER2 ISH",
      "Anatomic Pathology, for the companion IHC add-on only",
    ],
  },
  {
    name: "NYSDOH CLEP",
    text: "New York State Clinical Laboratory Evaluation Program",
    items: [
      "General Systems Standards",
      "Genetic Testing, Cytogenetics and Oncology standards",
      "Laboratory permit and LDT approval",
      "Director qualification rules",
      "On-site survey readiness",
    ],
  },
  {
    name: "CLIA",
    text: "CLIA compliance (42 CFR Part 493), for every US clinical laboratory",
    items: [
      "High-complexity certificate",
      "Verification and validation",
      "Quality control and proficiency testing",
      "Personnel and competency",
      "Survey readiness",
    ],
  },
  {
    name: "ISO 15189",
    text: "International standard for medical laboratories",
    items: [
      "Quality management system",
      "Technical competence",
      "CAP accreditation outside the US",
      "National accreditation bodies",
    ],
  },
];

export const NEW_YORK = {
  ask: "Testing New York patients from another state?",
  text: "New York’s permit rules apply to laboratories outside the state that accept specimens from New York. We can take you through them.",
};

export const COVER = [
  {
    art: "peaks",
    title: "Molecular pathology",
    text: "PCR, fragment analysis, Sanger and next-generation sequencing, with the bioinformatics pipeline, for inherited disease and oncology.",
  },
  {
    art: "karyotype",
    title: "Cytogenetics",
    text: "Karyotype, FISH, HER2 ISH, chromosomal microarray and optical genome mapping.",
  },
  {
    art: "slide",
    title: "Companion IHC, a partial add-on",
    text: "Validation files, controls and proficiency testing plans for PD-L1, HER2 and mismatch repair markers. Your pathologists stain, read and report.",
  },
] as const;

export const WHO = [
  {
    title: "In the United States",
    text: "Health systems bringing costly send-out tests in-house, new reference and specialty labs, and established labs adding a test, a platform or a new permit category.",
  },
  {
    title: "Around the world",
    text: "Hospitals and laboratories abroad building to CAP or ISO 15189, including carrier and newborn screening programs.",
  },
];

export const FOUNDER = {
  name: "Dr. Abul Kalam Azad",
  role: "MBBS, MSc, PhD. Founder and CEO",
  text: "Physician-scientist in laboratory genetics, with experience in test validation, laboratory quality systems and New York State test submissions. Fellowship-trained in Laboratory Genetics and Genomics; PhD in Human Genetics, KU Leuven.",
  promise:
    "You work directly with Dr. Azad, from the first call to the inspection. Dr. Azad advises; your own qualified director decides and signs.",
  link: "Open AKA-BIO, the full profile",
  facts: [
    {
      n: "14",
      text: "laboratory-developed test submissions by our founder, reviewed by New York State",
    },
    { n: "35", text: "peer-reviewed papers by our founder" },
    { n: "8", text: "countries where our founder has worked on laboratory programs" },
    {
      n: "2025",
      text: "CLSI guideline on newborn screening for spinal muscular atrophy, contributing author",
    },
  ],
};

export const FAQ = [
  {
    q: "Will you act as our laboratory director?",
    a: "No. Your own qualified directors hold the licenses and sign results. We tell you which qualifications they need and prepare the file that documents them.",
  },
  {
    q: "Can you help with just one test?",
    a: "Yes. We check what you have, then validate the test. You do not need the full build.",
  },
  {
    q: "Do you work outside the US?",
    a: "Yes. We help laboratories abroad work to CAP or ISO 15189 standard, including carrier and newborn screening programs.",
  },
  {
    q: "How is the work priced?",
    a: "Fixed fees per stage, agreed in writing after a free discovery call. You approve each stage.",
  },
  {
    q: "Can you guarantee accreditation?",
    a: "No one honestly can. The accreditor and the state decide. We help you walk into the inspection ready.",
  },
];

export const CLOSE = {
  title: "Planning a new lab, or preparing for inspection?",
  text: "Tell us what you test today and what you want to test next. In one free 30-minute call we map the route and the risks. Please do not send patient information.",
};

export const INDEPENDENCE =
  "AKAHELIX INC. is independent and is not affiliated with or endorsed by CMS, the College of American Pathologists or the New York State Department of Health.";
