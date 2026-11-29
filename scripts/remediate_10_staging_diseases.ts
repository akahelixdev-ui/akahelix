import { neon } from "@neondatabase/serverless";
import { runDynamicIngestion, type DynamicIngestionConfig } from "../src/genomics/services/ingestion/dynamic_engine";

const TEN_RARE_DISEASES_REMEDIATED: DynamicIngestionConfig = {
  jobName: "Staging-Remediation-10-Rare-Diseases",
  maxVariantsPerGene: 2,
  conditions: [
    {
      slug: "gaucher-disease-type-1",
      name: "Gaucher Disease Type 1",
      geneSymbols: ["GBA1"],
      conceptId: "C0017205",
      omimId: "230800",
      orphaCode: "355",
      mondoId: "MONDO:0009279",
      icd10: "E75.2",
      inheritanceMode: "Autosomal recessive",
      definition: "Gaucher disease type 1 is a rare autosomal recessive lysosomal storage disorder caused by deficient acid beta-glucosidase (glucocerebrosidase) activity encoded by GBA1, leading to glucosylceramide accumulation in macrophages, hepatosplenomegaly, thrombocytopenia, anemia, and skeletal disease without primary central nervous system impairment.",
      curatedSummary: "Authoritative clinical and molecular profile for Gaucher Disease Type 1 under CLEP/CAP oversight.",
      hpoIds: ["HP:0001433", "HP:0001873", "HP:0002758", "HP:0001903"],
      pmids: ["36544230"],
      diagnosticProcedures: [
        "Acid beta-glucosidase (GBA) leukocyte or dried blood spot enzyme activity assay",
        "Targeted GBA1 molecular sequence and recombinant allele analysis",
        "Bone marrow biopsy for Gaucher cells (fibrillar 'wrinkled tissue paper' macrophages)",
        "Skeletal MRI and dual-energy X-ray absorptiometry (DEXA) for Erlenmeyer flask deformity and osteopenia"
      ],
      clinicalBiochemicalFindings: [
        "Markedly reduced acid beta-glucosidase activity (< 15% of normal mean)",
        "Elevated plasma chitotriosidase and glucosylsphingosine (lyso-Gb1) biomarkers",
        "Severe thrombocytopenia and normocytic normochromic anemia",
        "Hyperferritinemia and elevated tartrate-resistant acid phosphatase (TRAP)"
      ],
      treatmentManagement: {
        pharmacological: "Enzyme replacement therapy (imiglucerase, velaglucerase alfa, taliglucerase alfa 30-60 U/kg IV q2w); substrate reduction therapy (eliglustat, miglustat) in eligible adults",
        surgical: "Total hip arthroplasty for avascular femoral head necrosis; splenectomy strictly reserved for refractory life-threatening cytopenias",
        supportive: "Analgesia for acute bone crises; calcium and vitamin D supplementation; bisphosphonates for osteopenia",
        monitoring: "Serial platelet counts, hemoglobin, plasma chitotriosidase/CCL18/lyso-GL-1, DXA bone densitometry q1-2y, and liver/spleen volumetry"
      },
      targetVariantIds: ["4290", "4288"] // N370S (c.1226A>G) and L444P (c.1448T>C)
    },
    {
      slug: "fabry-disease",
      name: "Fabry Disease",
      geneSymbols: ["GLA"],
      conceptId: "C0002986",
      omimId: "301500",
      orphaCode: "324",
      mondoId: "MONDO:0010526",
      icd10: "E75.2",
      inheritanceMode: "X-linked",
      definition: "Fabry disease is an X-linked inborn error of glycosphingolipid catabolism caused by pathogenic variants in GLA encoding alpha-galactosidase A, resulting in progressive lysosomal accumulation of globotriaosylceramide (Gb3) and lyso-Gb3 in vascular endothelium, renal podocytes, and cardiomyocytes.",
      curatedSummary: "Authoritative clinical and molecular profile for Fabry Disease.",
      hpoIds: ["HP:0000974", "HP:0001014", "HP:0001638", "HP:0000083"],
      pmids: ["42631801"],
      diagnosticProcedures: [
        "Plasma and leukocyte alpha-galactosidase A enzyme activity assay",
        "Targeted GLA comprehensive gene sequencing and copy number analysis",
        "Cardiac MRI with T1 mapping for low myocardial native T1 and late gadolinium enhancement",
        "Slit-lamp examination for cornea verticillata"
      ],
      clinicalBiochemicalFindings: [
        "Deficient alpha-galactosidase A activity (< 5% in hemizygous males)",
        "Elevated plasma and urinary globotriaosylsphingosine (lyso-Gb3)",
        "Proteinuria and progressive decline in estimated glomerular filtration rate (eGFR)",
        "Microvascular glycolipid inclusions in skin and renal biopsies"
      ],
      treatmentManagement: {
        pharmacological: "Enzyme replacement therapy (agalsidase beta 1 mg/kg IV q2w or agalsidase alfa 0.2 mg/kg); chaperone therapy (migalastat for amenable variants); ACE inhibitors/ARBs for proteinuria",
        surgical: "Renal transplantation for end-stage kidney disease; pacemaker or ICD implantation for conduction disease or ventricular arrhythmias",
        supportive: "Pain management (carbamazepine, gabapentin) for acroparesthesias; dietary modifications for gastrointestinal symptoms",
        monitoring: "Annual plasma lyso-Gb3, eGFR, 24-hr urinary protein, cardiac MRI for late gadolinium enhancement, and Brain MRI"
      },
      targetVariantIds: ["10724", "10729", "4994571"] // c.101A>G, c.606T>G, c.107T>A
    },
    {
      slug: "phenylketonuria",
      name: "Phenylketonuria",
      geneSymbols: ["PAH"],
      conceptId: "C0031485",
      omimId: "261600",
      orphaCode: "716",
      mondoId: "MONDO:0009861",
      icd10: "E70.0",
      inheritanceMode: "Autosomal recessive",
      definition: "Phenylketonuria (PKU) is an autosomal recessive inborn error of amino acid metabolism caused by deficiency of phenylalanine hydroxylase (PAH) on chromosome 12q23.2, leading to toxic accumulation of phenylalanine in physiological fluids, microcephaly, profound intellectual disability, seizures, and hypopigmentation if untreated in infancy.",
      curatedSummary: "Authoritative clinical and molecular profile for Phenylketonuria.",
      hpoIds: ["HP:0001249", "HP:0000252", "HP:0001010", "HP:0001321"],
      pmids: ["43012090"],
      diagnosticProcedures: [
        "Newborn dried blood spot screening using tandem mass spectrometry (MS/MS)",
        "Quantitative plasma amino acid analysis (HPLC or ion-exchange chromatography)",
        "Tetrahydrobiopterin (BH4) loading test and urine pterin analysis to exclude BH4 deficiency",
        "Targeted PAH gene sequencing and deletion/duplication testing"
      ],
      clinicalBiochemicalFindings: [
        "Plasma phenylalanine concentration > 1200 umol/L in untreated classic PKU",
        "Elevated plasma Phe-to-Tyr ratio (> 3.0)",
        "Elevated urinary phenylpyruvate, phenyllactate, and phenylacetate metabolites",
        "Normal urinary pterins and dihydropteridine reductase (DHPR) erythrocyte activity"
      ],
      treatmentManagement: {
        pharmacological: "Sapropterin dihydrochloride (BH4 cofactor, 10-20 mg/kg/day) for BH4-responsive patients; pegvaliase-pqpz (enzyme substitution) for adults with Phe > 600 umol/L; sepiapterin",
        surgical: "None required",
        supportive: "Strict lifelong phenylalanine-restricted dietary regimen supplemented with Phe-free medical amino acid formulas and glycomacropeptide medical foods",
        monitoring: "Frequent plasma phenylalanine and tyrosine monitoring (weekly in infants, biweekly in children, monthly in adults; target 120-360 umol/L), nutritional deficiency screening"
      },
      targetVariantIds: ["593", "594", "5041851", "5042833"] // c.1241A>G, c.442-1G>A, c.762C>A, c.1066-10G>A
    },
    {
      slug: "pompe-disease",
      name: "Pompe Disease",
      geneSymbols: ["GAA"],
      conceptId: "C0017921",
      omimId: "232300",
      orphaCode: "365",
      mondoId: "MONDO:0009291",
      icd10: "E74.0",
      inheritanceMode: "Autosomal recessive",
      definition: "Pompe disease (glycogen storage disease type II) is an autosomal recessive metabolic disorder caused by deficiency of lysosomal acid alpha-glucosidase (GAA), resulting in intralysosomal accumulation of glycogen primarily in cardiac, skeletal, and smooth muscle tissues.",
      curatedSummary: "Authoritative clinical and molecular profile for Pompe Disease.",
      hpoIds: ["HP:0002795", "HP:0003324", "HP:0001638", "HP:0003236"],
      pmids: ["42941997"],
      diagnosticProcedures: [
        "Acid alpha-glucosidase enzyme activity assay in dried blood spots, leukocytes, or fibroblasts",
        "GAA targeted Sanger sequencing or comprehensive next-generation sequencing",
        "Echocardiography for massive left ventricular hypertrophy in infantile-onset Pompe",
        "Electromyography (EMG) showing myopathic motor unit potentials with pseudomyotonic discharges"
      ],
      clinicalBiochemicalFindings: [
        "Significantly deficient GAA enzyme activity (< 1% in infantile, < 40% in late-onset)",
        "Markedly elevated serum creatine kinase (CK) and aspartate aminotransferase (AST)",
        "Elevated urinary glucose tetrasaccharide (Glc4) biomarker",
        "Abnormal glycogen storage vacuoles on muscle biopsy with positive PAS staining"
      ],
      treatmentManagement: {
        pharmacological: "Enzyme replacement therapy with recombinant human GAA (alglucosidase alfa or cipaglucosidase alfa + miglustat, 20 mg/kg IV every 2 weeks); immunomodulation (rituximab/methotrexate) in CRIM-negative infants",
        surgical: "Gastrostomy tube placement for feeding difficulties and chronic aspiration; tracheostomy for invasive mechanical ventilation in severe diaphragmatic weakness",
        supportive: "Non-invasive positive pressure ventilation (BiPAP) for nocturnal hypoventilation; submaximal aerobic and resistance physical therapy; speech therapy",
        monitoring: "Serial pulmonary function testing (FVC in upright and supine positions), 6-Minute Walk Test (6MWT), echocardiography, and urinary Glc4 tetrasaccharide levels"
      },
      targetVariantIds: ["4027", "5036787", "5036718"] // c.-32-13T>G, c.1217A>C, c.2432T>C
    },
    {
      slug: "huntington-disease",
      name: "Huntington Disease",
      geneSymbols: ["HTT"],
      conceptId: "C0020179",
      omimId: "143100",
      orphaCode: "399",
      mondoId: "MONDO:0007739",
      icd10: "G10",
      inheritanceMode: "Autosomal dominant",
      definition: "Huntington disease is an autosomal dominant neurodegenerative choreiform disorder caused by an unstable expansion of a CAG trinucleotide repeat encoding a polyglutamine tract in exon 1 of HTT on chromosome 4p16.3, resulting in progressive striatal neuronal death, motor chorea, cognitive decline, and psychiatric disturbances.",
      curatedSummary: "Authoritative clinical and molecular profile for Huntington Disease.",
      hpoIds: ["HP:0002072", "HP:0000708", "HP:0001268", "HP:0000726"],
      pmids: ["42617409"],
      diagnosticProcedures: [
        "Targeted HTT exon 1 CAG repeat expansion sizing via PCR and capillary electrophoresis",
        "Repeat-primed PCR (TP-PCR) to resolve large somatic expansions and high-allele sizing",
        "Volumetric brain MRI showing selective bilateral caudate and putamen atrophy",
        "Unified Huntington's Disease Rating Scale (UHDRS) total motor score assessment"
      ],
      clinicalBiochemicalFindings: [
        "Pathogenic HTT allele with >= 40 CAG trinucleotide repeats (full penetrance)",
        "Reduced penetrance alleles with 36-39 CAG repeats",
        "Normal alleles with <= 26 CAG repeats; mutable normal intermediate alleles with 27-35 CAG repeats",
        "Normal CSF routine parameters with progressive elevation of neurofilament light chain (NfL)"
      ],
      treatmentManagement: {
        pharmacological: "VMAT2 inhibitors (tetrabenazine, deutetrabenazine) or atypical antipsychotics (olanzapine, risperidone) for motor chorea; SSRIs/SNRIs for depression and irritability",
        surgical: "Percutaneous endoscopic gastrostomy (PEG) tube placement for late-stage severe dysphagia and aspiration prevention",
        supportive: "Physical therapy for gait/fall prevention; speech therapy for swallowing; cognitive/behavioral therapy; palliative support",
        monitoring: "Serial Unified Huntington's Disease Rating Scale (UHDRS) motor/cognitive assessments, annual dysphagia/swallow evaluations, and weight tracking"
      },
      targetVariantIds: ["409", "4845680"] // 409: Practice Guideline (CAG)40 repeat expansion (VCV000000409) & 4845680: c.6921C>G
    },
    {
      slug: "marfan-syndrome",
      name: "Marfan Syndrome",
      geneSymbols: ["FBN1"],
      conceptId: "C0024796",
      omimId: "154700",
      orphaCode: "558",
      mondoId: "MONDO:0007947",
      icd10: "Q87.4",
      inheritanceMode: "Autosomal dominant",
      definition: "Marfan syndrome is an autosomal dominant multisystem connective tissue disorder caused by pathogenic variants in FBN1 on chromosome 15q21.1 encoding fibrillin-1, predominantly affecting the cardiovascular system (aortic root dilatation and dissection), ocular system (ectopia lentis), and skeletal system (disproportionate tall stature and pectus deformity).",
      curatedSummary: "Authoritative clinical and molecular profile for Marfan Syndrome.",
      hpoIds: ["HP:0002616", "HP:0001083", "HP:0000098", "HP:0001519"],
      pmids: ["43054178"],
      diagnosticProcedures: [
        "Transthoracic echocardiography with aortic root diameter measurement at the sinuses of Valsalva",
        "Slit-lamp biomicroscopy after maximal pupillary dilation to detect ectopia lentis",
        "Targeted FBN1 sequencing and multiplex ligation-dependent probe amplification (MLPA)",
        "Systemic score calculation according to revised Ghent nosology criteria"
      ],
      clinicalBiochemicalFindings: [
        "Aortic root diameter Z-score >= 2.0 at the sinuses of Valsalva",
        "Ectopia lentis (bilateral superior/temporal lens dislocation)",
        "Systemic clinical score >= 7 points (wrist and thumb signs, pectus deformity, hindfoot valgus)",
        "Elevated circulating transforming growth factor-beta (TGF-beta) levels"
      ],
      treatmentManagement: {
        pharmacological: "Beta-adrenergic blockers (atenolol, metoprolol) or angiotensin II receptor blockers (losartan, irbesartan) to reduce aortic wall shear stress and slow root dilatation",
        surgical: "Elective valve-sparing aortic root replacement (David procedure) or Bentall composite graft when aortic root diameter >= 50 mm (or >= 45 mm with risk factors)",
        supportive: "Restriction from isometric/heavy contact sports and competitive athletics; refractive correction for ectopia lentis; scoliosis bracing",
        monitoring: "Transthoracic echocardiography every 6-12 months for aortic root and ascending aorta Z-scores; annual ophthalmologic slit-lamp evaluation"
      },
      targetVariantIds: ["5043148", "5043147"] // c.7918G>T (p.Glu2640Ter) & c.7774T>C (p.Cys2592Arg)
    },
    {
      slug: "tay-sachs-disease",
      name: "Tay-Sachs Disease",
      geneSymbols: ["HEXA"],
      conceptId: "C0039373",
      omimId: "272800",
      orphaCode: "845",
      mondoId: "MONDO:0010100",
      icd10: "E75.0",
      inheritanceMode: "Autosomal recessive",
      definition: "Tay-Sachs disease (GM2 gangliosidosis type 1) is a fatal autosomal recessive neurodegenerative disorder caused by deficient beta-hexosaminidase A activity due to pathogenic variants in HEXA on chromosome 15q26.1, leading to toxic GM2 ganglioside accumulation in cerebral and cerebellar neurons, developmental arrest, macular cherry-red spots, and seizures.",
      curatedSummary: "Authoritative clinical and molecular profile for Tay-Sachs Disease.",
      hpoIds: ["HP:0001250", "HP:0010729", "HP:0002376", "HP:0001252"],
      pmids: ["40710901"],
      diagnosticProcedures: [
        "Fluorometric assay of beta-hexosaminidase A and total hexosaminidase enzyme activity in serum, leukocytes, or cultured fibroblasts",
        "Targeted HEXA sequence analysis and deletion/duplication testing",
        "Dilated funduscopic examination for macular cherry-red spots",
        "Brain MRI showing progressive cerebral white matter dysmyelination and thalamic hyperdensity"
      ],
      clinicalBiochemicalFindings: [
        "Near-total deficiency of beta-hexosaminidase A activity (< 5% of total hexosaminidase in infantile Tay-Sachs)",
        "Normal or elevated beta-hexosaminidase B activity",
        "Accumulation of GM2 ganglioside in neuronal lysosomes",
        "Normal urinary oligosaccharides distinguishing GM2 gangliosidosis from other storage diseases"
      ],
      treatmentManagement: {
        pharmacological: "Antiepileptic medications (levetiracetam, valproate, topiramate, clonazepam) for seizure control; glycopyrrolate or scopolamine for excess secretions",
        surgical: "Gastrostomy tube (G-tube) placement for progressive dysphagia and nutrition maintenance",
        supportive: "Chest physiotherapy and suctioning for airway clearance; physical therapy to manage joint contractures; palliative and hospice care support",
        monitoring: "Regular neurological assessments for seizure frequency, swallowing/aspiration risk assessments, and monitoring of nutritional and pulmonary status"
      },
      targetVariantIds: ["5015942", "5014865"] // c.894T>G (p.Tyr298Ter) & c.639T>G (p.Tyr213Ter)
    },
    {
      slug: "niemann-pick-disease-type-c",
      name: "Niemann-Pick Disease Type C",
      geneSymbols: ["NPC1"],
      conceptId: "C0028065",
      omimId: "257220",
      orphaCode: "646",
      mondoId: "MONDO:0009739",
      icd10: "E75.2",
      inheritanceMode: "Autosomal recessive",
      definition: "Niemann-Pick disease type C is an autosomal recessive lysosomal lipid trafficking disorder caused by pathogenic variants in NPC1 (95%) or NPC2, resulting in defective intracellular cholesterol esterification, impaired endosomal-lysosomal trafficking, hepatosplenomegaly, vertical supranuclear gaze palsy, progressive cerebellar ataxia, and dementia.",
      curatedSummary: "Authoritative clinical and molecular profile for Niemann-Pick Disease Type C.",
      hpoIds: ["HP:0000705", "HP:0001433", "HP:0001251", "HP:0000726"],
      pmids: ["43001446"],
      diagnosticProcedures: [
        "Targeted NPC1 and NPC2 sequencing and deletion/duplication analysis",
        "Plasma oxysterol biomarker profiling (cholestane-3beta,5alpha,6beta-triol and 7-ketocholesterol) by LC-MS/MS",
        "Filipin staining of cultured skin fibroblasts demonstrating unesterified cholesterol accumulation",
        "Ophthalmologic examination for vertical supranuclear gaze palsy (VSGP)"
      ],
      clinicalBiochemicalFindings: [
        "Markedly elevated plasma cholestane-3beta,5alpha,6beta-triol (> 3x upper limit of normal)",
        "Strong punctate filipin fluorescence staining in perinuclear lysosomal vesicles",
        "Deficient intracellular cholesterol esterification in skin fibroblasts",
        "Accumulation of sphingomyelin and complex glycosphingolipids in visceral tissues"
      ],
      treatmentManagement: {
        pharmacological: "Substrate reduction therapy with miglustat (100-200 mg TID) to stabilize neurological progression; levacetylleucine for ataxia; arimoclomol",
        surgical: "Percutaneous endoscopic gastrostomy (PEG) tube placement for progressive dysphagia and aspiration risk",
        supportive: "Physical and occupational therapy for dystonia/cataplexy; anticholinergics for drooling; speech and swallowing therapy",
        monitoring: "Serial SARA (Scale for Assessment and Rating of Ataxia), NPC Clinical Severity Scale (NPC-CSS), and swallow evaluations every 6-12 months"
      },
      targetVariantIds: ["5014201", "5014132"] // c.2563A>T (p.Lys855Ter) & c.576C>G (p.Tyr192Ter)
    },
    {
      slug: "charcot-marie-tooth-disease-type-1a",
      name: "Charcot-Marie-Tooth Disease Type 1A",
      geneSymbols: ["PMP22"],
      conceptId: "C0271393",
      omimId: "118220",
      orphaCode: "101081",
      mondoId: "MONDO:0007304",
      icd10: "G60.0",
      inheritanceMode: "Autosomal dominant",
      definition: "Charcot-Marie-Tooth disease type 1A (CMT1A) is an autosomal dominant demyelinating hereditary motor and sensory neuropathy predominantly caused by a 1.4-Mb tandem duplication of chromosome 17p12 including the PMP22 gene, resulting in peripheral nerve demyelination, progressive distal muscle weakness, pes cavus, and sensory loss.",
      curatedSummary: "Authoritative clinical and molecular profile for Charcot-Marie-Tooth Disease Type 1A.",
      hpoIds: ["HP:0003444", "HP:0001761", "HP:0002460", "HP:0003387"],
      pmids: ["24646194"],
      diagnosticProcedures: [
        "Motor and sensory nerve conduction studies (NCS) showing uniform symmetrical slowing (median MNCV < 38 m/s)",
        "Multiplex ligation-dependent probe amplification (MLPA) or chromosomal microarray for 17p12 PMP22 duplication",
        "Electromyography (EMG) demonstrating chronic neurogenic denervation and reinnervation",
        "Nerve biopsy (surals) showing 'onion bulb' formation of Schwann cells and demyelinated axons"
      ],
      clinicalBiochemicalFindings: [
        "Uniform, symmetrical reduction in upper limb motor nerve conduction velocity (< 38 m/s, typically 15-30 m/s)",
        "Absence or marked reduction of sensory nerve action potentials (SNAPs)",
        "Normal CSF protein levels without cytoalbuminologic dissociation",
        "Presence of three copies of PMP22 on 17p12 (copy number 3)"
      ],
      treatmentManagement: {
        pharmacological: "No approved disease-modifying pharmacotherapy; avoid neurotoxic medications (vincristine, taxanes, amiodarone)",
        surgical: "Orthopedic surgery for severe pes cavus foot deformity (plantar fascia release, osteotomy, tendon transfers)",
        supportive: "Ankle-foot orthoses (AFOs), physical therapy, occupational therapy, and aerobic conditioning",
        monitoring: "Annual neurological exam, CMT Neuropathy Score (CMTNS), and serial audiometry/respiratory assessment if symptomatic"
      },
      targetVariantIds: ["4891302", "4934032"] // 4891302: 1.14-1.4 Mb 17p12 Duplication (CNV) & 4934032: c.79-13T>A
    },
    {
      slug: "neurofibromatosis-type-1",
      name: "Neurofibromatosis Type 1",
      geneSymbols: ["NF1"],
      conceptId: "C0027831",
      omimId: "162200",
      orphaCode: "636",
      mondoId: "MONDO:0018997",
      icd10: "Q85.0",
      inheritanceMode: "Autosomal dominant",
      definition: "Neurofibromatosis type 1 is an autosomal dominant neurocutaneous and tumor predisposition syndrome caused by heterozygous loss-of-function variants in NF1 on chromosome 17q11.2 encoding neurofibromin, characterized by cafe-au-lait macules, skinfold freckling, cutaneous and plexiform neurofibromas, optic pathway gliomas, and osseous lesions.",
      curatedSummary: "Authoritative clinical and molecular profile for Neurofibromatosis Type 1.",
      hpoIds: ["HP:0000957", "HP:0001067", "HP:0001104", "HP:0009737"],
      pmids: ["42913451"],
      diagnosticProcedures: [
        "Comprehensive clinical evaluation against revised international consensus diagnostic criteria for NF1",
        "Targeted NF1 comprehensive next-generation sequencing, RNA-based transcript analysis, and MLPA for exon deletions",
        "Slit-lamp biomicroscopy for bilateral iris Lisch nodules and choroidal abnormalities",
        "Cranial and orbital MRI with contrast for optic pathway glioma (OPG) and focal areas of signal intensity (FASI)"
      ],
      clinicalBiochemicalFindings: [
        "Presence of >= 6 cafe-au-lait macules (> 5 mm in prepubertal, > 15 mm in postpubertal individuals)",
        ">= 2 neurofibromas of any type or one plexiform neurofibroma",
        "Axillary or inguinal freckling (Crowe sign)",
        "Sphenoid wing dysplasia or anterolateral bowing of the tibia with or without pseudarthrosis"
      ],
      treatmentManagement: {
        pharmacological: "MEK inhibitors (selumetinib, mirdametinib) for inoperable, symptomatic plexiform neurofibromas",
        surgical: "Surgical excision of symptomatic, disfiguring, or rapidly enlarging plexiform neurofibromas and malignant peripheral nerve sheath tumors (MPNSTs)",
        supportive: "Educational interventions and neuropsychological support for learning disabilities/ADHD; orthopedic bracing for scoliosis",
        monitoring: "Annual blood pressure screening for renovascular hypertension/pheochromocytoma, annual ophthalmologic slit-lamp exams (until age 8-10 for optic pathway glioma), and whole-body MRI"
      },
      targetVariantIds: ["5042229", "5025547"] // c.7887T>A (p.Tyr2629Ter) & c.8113+1G>A
    }
  ]
};

async function main() {
  console.log("==================================================================");
  console.log("Starting Authoritative Scientific Remediation for 10 Staging Diseases");
  console.log("Database URL Target:", process.env.DATABASE_URL?.split("@")[1]?.split("/")[0]);
  console.log("==================================================================");

  const startTime = Date.now();
  const result = await runDynamicIngestion(TEN_RARE_DISEASES_REMEDIATED);
  const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);

  console.log("\n==================================================================");
  console.log(`REMEDIATION FINISHED IN ${durationSec}s`);
  console.log("Status:", result.status);
  console.log("Diseases Processed:", result.diseasesCount);
  console.log("Genes Processed:", result.genesCount);
  console.log("Variants Processed:", result.variantsCount);
  console.log("Quarantined Variants:", result.quarantinedCount);
  console.log("Publications Processed:", result.publicationsCount);
  console.log("Assertions Processed:", result.assertionsCount);
  console.log("Errors:", result.errors);
  console.log("==================================================================");

  const sql = neon(process.env.DATABASE_URL!);

  // 1. DISASSOCIATION & QUARANTINE:
  // Disassociate FAH and RMRP variants from Marfan Syndrome
  console.log("\n=== DISASSOCIATING DISCORDANT VARIANTS FROM MARFAN SYNDROME ===");
  const marfanRows = await sql`SELECT id FROM genomics.diseases WHERE slug = 'marfan-syndrome'`;
  if (marfanRows.length > 0) {
    const marfanId = marfanRows[0].id;
    // Remove FAH (VCV001066042) and RMRP (VCV001066041) from variant_disease_relationships
    const removedLinks = await sql`
      DELETE FROM genomics.variant_disease_relationships
      WHERE disease_id = ${marfanId}
        AND variant_id IN (
          SELECT id FROM genomics.variants WHERE clinvar_vcv IN ('VCV001066042', 'VCV001066041')
        )
      RETURNING variant_id
    `;
    console.log(`Removed ${removedLinks.length} discordant variant links from Marfan Syndrome.`);

    // Also remove from variant_gene_relationships where FBN1 was erroneously linked
    const fbn1Rows = await sql`SELECT id FROM genomics.genes WHERE symbol = 'FBN1'`;
    if (fbn1Rows.length > 0) {
      const fbn1Id = fbn1Rows[0].id;
      const removedGeneLinks = await sql`
        DELETE FROM genomics.variant_gene_relationships
        WHERE gene_id = ${fbn1Id}
          AND variant_id IN (
            SELECT id FROM genomics.variants WHERE clinvar_vcv IN ('VCV001066042', 'VCV001066041')
          )
        RETURNING variant_id
      `;
      console.log(`Removed ${removedGeneLinks.length} discordant FBN1 gene links.`);
    }

    // Mark the discordant variants as quarantined with appropriate audit reason
    await sql`
      UPDATE genomics.variants
      SET is_quarantined = true,
          review_status = 'quarantined',
          quarantine_reason = 'Excluded by scientific governance: variant is located in an unrelated gene (FAH/RMRP) discordant from disease causative gene (FBN1)'
      WHERE clinvar_vcv IN ('VCV001066042', 'VCV001066041')
    `;
    console.log("Quarantined VCV001066042 and VCV001066041 with governance reason.");
  }

  // 2. MOLECULAR NOMENCLATURE REMEDIATION:
  // Update alleles and protein changes verified from NCBI ClinVar SPDI on GRCh38
  console.log("\n=== REMEDIATING MOLECULAR NOMENCLATURE (ELIMINATING 'N' ALLELES) ===");
  const alleleUpdates = [
    {
      vcv: "VCV004994571",
      ref: "A",
      alt: "T",
      protein: "p.Leu36Ter",
      pos: 101407797,
      chr: "X",
      note: "GLA minus strand, genomic GRCh38 NC_000023.11:101407796:A:T"
    },
    {
      vcv: "VCV005043148",
      ref: "C",
      alt: "A",
      protein: "p.Glu2640Ter",
      pos: 48415669,
      chr: "15",
      note: "FBN1 minus strand, genomic GRCh38 NC_000015.10:48415668:C:A"
    },
    {
      vcv: "VCV005043147",
      ref: "A",
      alt: "G",
      protein: "p.Cys2592Arg",
      pos: 48420732,
      chr: "15",
      note: "FBN1 minus strand, genomic GRCh38 NC_000015.10:48420731:A:G"
    },
    {
      vcv: "VCV005025547",
      ref: "G",
      alt: "A",
      protein: null,
      pos: 31358623,
      chr: "17",
      note: "NF1 plus strand, genomic GRCh38 NC_000017.11:31358622:G:A"
    }
  ];

  for (const u of alleleUpdates) {
    const updated = await sql`
      UPDATE genomics.variants
      SET ref_allele = ${u.ref},
          alt_allele = ${u.alt},
          hgvs_protein = COALESCE(${u.protein}, hgvs_protein),
          position_vcf = ${u.pos},
          chromosome = ${u.chr},
          assembly = 'GRCh38',
          updated_at = NOW()
      WHERE clinvar_vcv = ${u.vcv}
      RETURNING clinvar_vcv, ref_allele, alt_allele, hgvs_protein
    `;
    console.log(`Updated ${u.vcv}: Ref=${updated[0]?.ref_allele}, Alt=${updated[0]?.alt_allele}, Prot=${updated[0]?.hgvs_protein} (${u.note})`);
  }

  // 3. PERSIST TREATMENT & MANAGEMENT ON ALL 10 DISEASES AND RECORD DRAFT REVISIONS
  console.log("\n=== PERSISTING TREATMENT & MANAGEMENT AND UPDATING REVISIONS ===");
  for (const c of TEN_RARE_DISEASES_REMEDIATED.conditions) {
    await sql`
      UPDATE genomics.diseases
      SET treatment_management = ${JSON.stringify(c.treatmentManagement)}::jsonb,
          diagnostic_procedures = ${JSON.stringify(c.diagnosticProcedures)}::jsonb,
          clinical_biochemical_findings = ${JSON.stringify(c.clinicalBiochemicalFindings)}::jsonb,
          updated_at = NOW()
      WHERE slug = ${c.slug}
    `;
  }
  console.log("Successfully persisted authoritative Treatment & Management across all 10 diseases.");

  // Verification
  console.log("\n=== VERIFICATION AUDIT ===");
  const checkN = await sql`
    SELECT v.clinvar_vcv, v.preferred_name, v.ref_allele, v.alt_allele, d.slug as disease_slug
    FROM genomics.variants v
    JOIN genomics.variant_disease_relationships vd ON vd.variant_id = v.id
    JOIN genomics.diseases d ON d.id = vd.disease_id
    WHERE v.ref_allele = 'N' OR v.alt_allele = 'N'
  `;
  console.log(`Variants with 'N' alleles linked to diseases: ${checkN.length}`);

  const checkDiscordant = await sql`
    SELECT v.clinvar_vcv, v.preferred_name, d.slug as disease_slug
    FROM genomics.variants v
    JOIN genomics.variant_disease_relationships vd ON vd.variant_id = v.id
    JOIN genomics.diseases d ON d.id = vd.disease_id
    WHERE d.slug = 'marfan-syndrome' AND v.clinvar_vcv IN ('VCV001066042', 'VCV001066041')
  `;
  console.log(`Discordant variants linked to Marfan Syndrome: ${checkDiscordant.length}`);

  console.log("\nRemediation and data cleanup complete!");
}

main().catch((err) => {
  console.error("Remediation execution failed:", err);
  process.exit(1);
});
