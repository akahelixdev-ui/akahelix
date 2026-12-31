// The three courses and their twelve modules, from the course guide of 30 December 2026.
export const COURSES = [
  {
    title: "Foundations of Medical Genetics",
    text: "How genetic disease arises, how it passes through a family, and how to recognize it in a clinic. This is the course to start with.",
    who: "Physicians, residents, final-year medical students and nurses with an interest in genetics. No earlier genetics training is needed.",
    runTitle: "First run: 3 April to 5 June 2027",
    run: [
      {
        name: "How it runs",
        text: "Eight weeks online. Each week has one recorded lesson to study in your own time and one live 90-minute case session with Dr. Azad.",
      },
      {
        name: "Dates",
        text: "Saturdays in 2027: 3, 10, 17 and 24 April; 8, 22 and 29 May; 5 June. There is no session on 1 May or 15 May.",
      },
      {
        name: "Live hours",
        text: "Live sessions start at 5:00 PM in Karachi, 5:45 PM in Kathmandu, 6:00 PM in Dhaka, 7:00 PM in Hanoi and Jakarta, and 8:00 PM in Manila (8:00 AM in New York).",
      },
      {
        name: "Price",
        text: "US$150 per person. US$90 for residents and students. US$1,200 for a hospital or university group of up to 10.",
      },
      {
        name: "Certificate",
        text: "Participants who attend at least six of the eight live sessions, take the module quizzes and present the final case receive an AKA-Imprint certificate of completion.",
      },
      {
        name: "Other courses",
        text: "Dates for Courses 2 and 3 will be announced after the first run.",
      },
    ],
    modules: [
      {
        title: "Chromosomes, Genes and How Errors Arise",
        text: "How the genome is packed, copied and read, and what goes wrong when a cell divides. It gives you the mechanisms behind the conditions seen later in the course.",
        who: "Physicians, residents and medical students who are new to genetics",
        topics: [
          "DNA, genes and gene regulation",
          "Mitosis, meiosis and nondisjunction",
          "Aneuploidy and mosaicism",
          "X-inactivation, imprinting and uniparental disomy",
        ],
      },
      {
        title: "Inheritance, Families and Risk",
        text: "How to draw a family tree, recognize the pattern and calculate a risk. Families with related parents get special attention, because recessive disease is more frequent among them.",
        who: "Physicians and residents in pediatrics, medicine, obstetrics and family practice",
        topics: [
          "Pedigrees and patterns of inheritance",
          "Related parents (consanguinity) and recessive disease",
          "Carrier frequency and Hardy-Weinberg",
          "Bayesian risk, step by step",
          "Genes, drugs and environment, including G6PD deficiency",
        ],
      },
      {
        title: "Single Gene Disorders by Organ System",
        text: "The inherited conditions a general physician is most likely to meet, arranged by the organ system that brings the patient to the clinic.",
        who: "Physicians and residents who see patients with undiagnosed or inherited disease",
        topics: [
          "Thalassemia and other inherited blood disorders",
          "Spinal muscular atrophy and other neurogenetic disease",
          "Cystic fibrosis",
          "Connective tissue, skeletal and cardiac disorders",
          "Inherited deafness and eye disease",
        ],
      },
      {
        title: "Chromosome Syndromes, Deletions and Duplications",
        text: "How to recognize the common chromosome syndromes at the bedside, and what a missing or extra piece of a chromosome means for the child and the parents.",
        who: "Pediatricians, obstetricians and residents",
        topics: [
          "Trisomies and sex chromosome conditions",
          "Common microdeletion and microduplication syndromes",
          "Balanced carriers and recurrence risk",
          "Karyotype, FISH or microarray: which one first",
        ],
      },
    ],
  },
  {
    title: "The Genetics Laboratory",
    text: "How each genetic test works, what it cannot see, how a result is named and classified, and how a laboratory proves that a test can be trusted.",
    who: "Laboratory scientists, pathologists, PhD students and physicians who order or report genetic tests. Course 1, or equivalent knowledge, is advised.",
    runTitle: "",
    run: [],
    modules: [
      {
        title: "Choosing and Understanding Genetic Tests",
        text: "What each method measures, what it misses, and how to choose between them when the budget allows only one test.",
        who: "Laboratory scientists, pathologists and physicians who order tests",
        topics: [
          "Cell culture, karyotype and FISH",
          "PCR, fragment analysis and MLPA",
          "Microarray",
          "Sanger, panel, exome and genome sequencing",
          "Repeat expansion and methylation tests",
        ],
      },
      {
        title: "Writing Chromosome Results in ISCN",
        text: "The international language for chromosome results, learned by reading and writing results rather than by memorizing rules.",
        who: "Cytogenetic technologists, laboratory scientists and trainees who report results",
        topics: [
          "How an ISCN result is built",
          "Constitutional and cancer karyotypes",
          "FISH results",
          "Microarray and optical genome mapping results",
          "Common errors and how to find them",
        ],
      },
      {
        title: "Naming and Classifying Variants",
        text: "How to name a DNA variant and weigh the evidence for and against it. It also covers why uncertain results are more frequent in populations that databases represent poorly.",
        who: "Molecular laboratory staff, bioinformaticians and physicians who receive sequencing reports",
        topics: [
          "HGVS names and reference sequences",
          "ACMG/AMP classification, criterion by criterion",
          "Population and disease databases",
          "Variants of uncertain significance",
          "Somatic variants and tiers",
        ],
      },
      {
        title: "Running a Laboratory You Can Trust",
        text: "Validation, quality control and reporting for a laboratory with limited means. United States rules serve as a worked model, and you apply them to your own country’s requirements.",
        who: "Laboratory directors, managers, quality officers and senior technologists",
        topics: [
          "Validating a test and stating its performance",
          "Quality control and proficiency testing",
          "What a good report must contain",
          "Staff competency and laboratory safety",
          "Consent, privacy and record keeping",
        ],
      },
    ],
  },
  {
    title: "Genetics in Clinical Practice",
    text: "Metabolic disease and newborn screening, reproductive genetics, inherited cancer, and genetic counseling, taught through cases.",
    who: "Physicians and genetic counselors who care for children, pregnant women, families with inherited disease, or patients with cancer. Course 1, or equivalent knowledge, is advised.",
    runTitle: "",
    run: [],
    modules: [
      {
        title: "Metabolic Disease and Newborn Screening",
        text: "How to recognize an inborn error of metabolism in a sick newborn, which first tests to send, and how a newborn screening program works.",
        who: "Pediatricians, neonatologists and laboratory scientists",
        topics: [
          "The sick newborn: first tests and first steps",
          "Amino acid, organic acid and urea cycle disorders",
          "Fatty acid oxidation, glycogen and mitochondrial disease",
          "Lysosomal storage disease",
          "Newborn screening, from the blood spot to confirmation",
        ],
      },
      {
        title: "Reproductive and Prenatal Genetics",
        text: "Carrier screening, prenatal screening and prenatal diagnosis, with the residual risk that remains after every normal result.",
        who: "Obstetricians, midwives, fertility physicians and genetic counselors",
        topics: [
          "Carrier screening for thalassemia, SMA and cystic fibrosis",
          "Non-invasive prenatal screening and its limits",
          "Chorionic villus sampling and amniocentesis",
          "Preimplantation testing",
          "Recurrence risk for the next pregnancy",
        ],
      },
      {
        title: "Inherited Cancer and Tumor Genetics",
        text: "Which patients with cancer need a test for inherited risk, how to read a tumor report, and what the result means for the family.",
        who: "Oncologists, surgeons, gynecologists, pathologists and physicians in general medicine",
        topics: [
          "Oncogenes and tumor suppressor genes",
          "Breast, ovarian, colorectal and other inherited cancer syndromes",
          "Tumor testing and biomarkers",
          "Leukemia and lymphoma genetics",
          "When a tumor test points to an inherited variant",
        ],
      },
      {
        title: "Genetic Counseling and the Final Case",
        text: "How to give genetic information clearly and without pressure, across languages, faiths and family structures. The course ends with a case that you present from your own practice, with all patient details removed.",
        who: "All participants",
        topics: [
          "The counseling conversation",
          "Consent, confidentiality and testing of children",
          "Family decisions, stigma and marriage",
          "Ethics in practice and in research",
          "Presenting your final case",
        ],
      },
    ],
  },
];
export const COURSE_INTRO = {
  title: "Genetics courses for physicians and scientists in South and Southeast Asia",
  text: "Three short online courses, twelve modules, taught by Dr. Abul Kalam Azad and based on the book Genetic Blueprint: Bench to Bed. They are for physicians and scientists in countries where few people have had the chance to train in clinical and medical genetics.",
  first:
    "The first courses are planned for participants in Bangladesh, Nepal, Pakistan, Vietnam, the Philippines and Indonesia. Colleagues in Cambodia, Laos, Myanmar and other countries are welcome to write to us.",
  limits:
    "The courses do not give a license, an academic degree, continuing medical education credit or board certification, and they do not make anyone eligible for a board examination.",
  independence:
    "The courses are independent. They are not offered or endorsed by the American Board of Medical Genetics and Genomics or any other board.",
  cta: "Register your interest",
};
