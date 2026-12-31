// Words of the HHF tab, taken from the family's own papers in the HHF folders (30 November to 8 December 2026).
// The final plan is the binder of 2 December 2026. Each founder's area and the future project: Dr. Azad, 30 December 2026.
// The Foundation is NOT registered yet. Do not add a donation button, a claim of charity or tax-exempt
// status, partner or committee names, or money details. The name of the planned institute waits for name clearance.
export const FOUNDATION = {
  name: "Halim-Hashi Foundation",
  title: "No one who comes in need should leave unserved.",
  text: "The Halim-Hashi Foundation (HHF) is a family foundation for medical genetics education, research and clinical translation in Bangladesh.",
  status: "The Foundation is being set up and is not registered yet. It does not accept donations.",
  homeTitle: "It began in a home with an open door",
  home: [
    "The Foundation carries the names of our parents, Dr. Khan Abdul Halim and the late Nurunnahar Begum Hashi (1946–2025).",
    "Our father, a graduate of Dhaka Medical College, was the only doctor in our extended family. Relatives from all over Khulna came to our home for advice, for treatment or for a place to stay. He treated those in need for free, and told everyone he met to study and keep learning.",
    "Our mother, a primary educator in her early life, kept the door open. No one left our home without sharing a meal with us.",
    "They helped with what they had: a meal, a bed, a doctor’s time, a word of guidance. What our parents did in one household, we want to do more widely.",
  ],
  sign: "Their three children",
  familyTitle: "The Halim-Hashi family",
  familyAlt:
    "Family tree. Khan Abdul Halim and Nurunnahar Begum Hashi have three children, eldest first: Habiba Halim, Abul Kalam Azad and Tarana Halim, shown with their own families.",
  // Husbands, wife and children stay empty shapes: no names, pictures or words. Titles are the same as in `founders`.
  family: [
    { name: "Khan Abdul Halim", titles: "MBBS" },
    { name: "Nurunnahar Begum Hashi", titles: "(1946–2025)" },
    { name: "Habiba Halim", titles: "MBBS, MSc, MPH, CCRP" },
    { name: "Abul Kalam Azad", titles: "MBBS, MSc, PhD" },
    { name: "Tarana Halim", titles: "MFA, MEd" },
  ],
  promiseTitle: "What the Foundation stands on",
  promise: [
    {
      name: "Education",
      text: "It is the most lasting help one person can give another. Promoting it is our first purpose.",
    },
    {
      name: "Help by whatever means",
      text: "Our parents never waited for the perfect way to help. They used what was in front of them.",
    },
  ],
  plansTitle: "What we plan to do",
  plansText:
    "Families in Bangladesh with a suspected genetic disease move between clinics, send samples abroad or get no diagnosis. We want to give them one place for referral, testing, counseling and follow-up.",
  plans: [
    {
      name: "Educate",
      items: [
        {
          need: "Too few people are trained in medical genetics.",
          plan: "A genetics curriculum, fellowships and an education centre for physicians and laboratory scientists.",
        },
        {
          need: "Physicians get little structured cancer education.",
          plan: "Continuing education in leukemia, lymphoma and solid tumors.",
        },
        {
          need: "Inherited disease is little known to the public.",
          plan: "Picture explainers, teaching models and short films in Bangla.",
        },
      ],
    },
    {
      name: "Translate",
      items: [
        {
          need: "Bangladesh has no national rare disease registry.",
          plan: "A rare disease database for Bangladesh: BIROL, planned at AKA-Imprint.",
        },
        {
          need: "There is no national carrier or newborn screening.",
          plan: "A pilot in one district: carrier screening for thalassemia and spinal muscular atrophy, and a study of newborn screening.",
        },
        {
          need: "Few cancer trials run locally.",
          plan: "Training in good clinical practice, ethics review, consent and safety reporting.",
        },
      ],
    },
  ],
  plansNote:
    "These are plans. The Foundation does not test patients, issue reports or run clinical trials.",
  projectTitle: "A future project: the rare disease database for Bangladesh",
  projectText:
    "One database, for Bangladesh only, planned to follow international standards. It would show which rare diseases and which gene changes are found in the country, so that families, doctors and researchers no longer depend only on data from other populations.",
  project: [
    { name: "First diseases", text: "Spinal muscular atrophy and Duchenne muscular dystrophy." },
    {
      name: "CFTR and ENaC",
      text: "Changes in CFTR, the cystic fibrosis gene, and changes in the sodium channel ENaC when the person’s illness fits bronchiectasis with or without elevated sweat chloride (BESC).",
    },
    {
      name: "International standards",
      text: "Common names for genes, variants and diseases, the same rules for judging a variant as laboratories abroad, and sharing with public variant databases.",
    },
    {
      name: "Consent and privacy",
      text: "Ethics approval, written consent and a data policy come before the first record. The public would see totals and variants, never a person.",
    },
  ],
  projectGenes: [
    { type: "BESC1", gene: "SCNN1B", omim: "211400" },
    { type: "BESC2", gene: "SCNN1A", omim: "613021" },
    { type: "BESC3", gene: "SCNN1G", omim: "613071" },
  ],
  projectGenesTitle: "The three BESC types and their ENaC genes",
  projectNote: "This is a plan. The database does not exist yet and collects no data.",
  explainTitle: "Genetics in pictures",
  explainText:
    "Our public education will begin with drawings that a family can follow without a science lesson. This one shows how a child can inherit a recessive condition, such as spinal muscular atrophy, from two healthy parents.",
  explainKey: ["Working copy of the gene", "Changed copy of the gene"],
  explainParents: "Both parents are healthy carriers",
  explainChildren: [
    { n: "1 in 4", text: "does not carry it" },
    { n: "2 in 4", text: "healthy carrier, like the parents" },
    { n: "1 in 4", text: "has the condition" },
  ],
  explainNote:
    "These are the chances in every pregnancy. A doctor or genetic counselor can explain what they mean for your family.",
  foundersTitle: "Founders",
  founders: [
    {
      name: "Habiba Halim",
      titles: "MBBS, MSc, MPH, CCRP",
      role: "President. Leads the work on leukemia and lymphoma, and training in clinical trials.",
      work: "Coordinates leukemia clinical trials: good clinical practice, patient safety reports and audits. Earlier work on colorectal cancer research data.",
      study: "Sher-e-Bangla Medical College; University of Dhaka; UTHealth Houston",
    },
    {
      name: "Abul Kalam Azad",
      titles: "MBBS, MSc, PhD",
      role: "Leads the work on solid tumors, inherited cancer syndromes and rare disease.",
      work: "Research on lung, head and neck, esophageal and prostate cancer and sarcoma, and on CFTR and ENaC in cystic fibrosis-like disease.",
      study: "Sir Salimullah Medical College; Asian Institute of Technology; KU Leuven",
    },
    {
      name: "Tarana Halim",
      titles: "MFA, MEd",
      role: "Educator. Leads public education and public relations, bringing the work to people through art, press, media and news videos.",
      work: "Art educator and sculptor. Has taught in schools and at a university, and worked in animation and video art.",
      study: "University of Dhaka",
    },
  ],
  note: "The Halim-Hashi Foundation is separate from AKAHELIX INC., which hosts this page.",
  ask: "Write to us",
};
