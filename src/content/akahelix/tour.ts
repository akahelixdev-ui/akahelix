/**
 * The words of the walk through the finished laboratory (LabWalk.tsx).
 *
 * What AKAHELIX does comes from the stages in company.ts and the tests in tests.ts. The other lines say
 * in plain words what an instrument is for, without any maker's name. `at` is the place of the marker
 * in the model of the laboratory, in metres: x to the right, y up, z towards the front.
 */
import { TESTS } from "./tests";

export type Stop = {
  name: string;
  text: string;
  /** examples from the test menu */
  tests?: string[];
  at: [number, number, number];
  /** where to stand to see it best (x, z); without it the walk chooses a place in front */
  from?: [number, number];
};
export type Room = {
  name: string;
  text: string;
  /** where a visitor stands after choosing the room (x, z) and looks to (degrees, 0 = to the back, 90 = to the right) */
  stand: [number, number, number];
  stops: Stop[];
};

/** Names from the test menu, so that they stay the same everywhere. */
const menu = (...ids: string[]) =>
  ids.map((id) => TESTS.find((t) => t.id === id)?.name).filter((n) => n !== undefined);

export const TOUR: Room[] = [
  {
    name: "Corridor",
    text: "The way in. Each room has its own door from here, so nobody has to cross one work area to reach another.",
    stand: [-5.3, -0.1, 90],
    stops: [
      {
        name: "Certificates and permits",
        text: "Every test is mapped to the right certificate, permit category and director qualifications. We prepare the CLIA, New York State and CAP applications for your director to sign.",
        at: [-4.86, 1.5, -0.86],
        from: [-4.86, 0.5],
      },
      {
        name: "Laboratory coats",
        text: "One coat for each place of work. In the People stage, qualifications are documented and the competency program is built.",
        at: [-0.47, 1.5, -0.7],
        from: [-0.3, 0.5],
      },
    ],
  },
  {
    name: "Pre-PCR",
    text: "Samples and reaction mixes are prepared here, before any DNA is copied. The room is separate from Post-PCR, so that copied DNA does not get into a new sample.",
    stand: [-3.5, -1.5, -14],
    stops: [
      {
        name: "Biological safety cabinet",
        text: "Samples are opened inside this cabinet. Filtered air moves across the work surface and protects both the person and the sample.",
        at: [-5.55, 1.45, -3.75],
      },
      {
        name: "Preparation bench",
        text: "Pipettes measure very small volumes, and the small centrifuge brings the liquid to the bottom of the tube. These tools stay in this room.",
        at: [-4.4, 1.12, -3.9],
      },
      {
        name: "Extraction instrument",
        text: "Takes the DNA or RNA out of the sample and cleans it, for several samples in one run.",
        at: [-3.1, 1.42, -3.72],
      },
      {
        name: "Reagent refrigerator",
        text: "Keeps reagents at the temperature on their label. Checking and recording that temperature is part of quality control.",
        at: [-2.18, 1.55, -3.62],
      },
      {
        name: "Pass-through hatch",
        text: "Prepared plates go through this hatch to Post-PCR. The work moves one way only and does not come back.",
        at: [-1.7, 1.3, -2.7],
      },
    ],
  },
  {
    name: "Post-PCR",
    text: "Here the DNA is copied, measured and sequenced. Validation covers accuracy, precision, reportable range, sensitivity and specificity.",
    stand: [4.6, -1.62, -58],
    stops: [
      {
        name: "Thermal cyclers",
        text: "They heat and cool each reaction again and again. Every cycle copies the chosen piece of DNA. This is the polymerase chain reaction, PCR.",
        at: [-0.48, 1.4, -3.85],
      },
      {
        name: "Real-time PCR instrument",
        text: "Measures the copies by their fluorescence while they are being made. The screen draws one curve for each reaction.",
        tests: menu("jak2", "fv", "smn1"),
        at: [0.78, 1.5, -3.9],
      },
      {
        name: "Capillary electrophoresis instrument",
        text: "Sorts DNA fragments by length in thin glass capillaries. It also reads Sanger sequences.",
        tests: menu("fmr1", "flt3", "hla-b5701"),
        at: [2.1, 1.6, -3.85],
      },
      {
        name: "Bench-top sequencer",
        text: "Reads many DNA fragments at the same time: next-generation sequencing. We validate it together with its bioinformatics pipeline.",
        tests: menu("solid-ngs", "myeloid-ngs", "cf"),
        at: [3.25, 1.45, -3.85],
      },
      {
        name: "High-throughput sequencer",
        text: "The same principle for more samples in one run. The test menu and its volumes decide if a laboratory needs one.",
        at: [4.32, 1.5, -3.55],
      },
      {
        name: "Post-PCR refrigerator",
        text: "Cold storage of its own for this room, so that nothing with copied DNA has to go back to Pre-PCR.",
        at: [5.45, 1.55, -3.6],
      },
      {
        name: "Centrifuge and plates",
        text: "The centrifuge collects the liquid in tubes and plates before the next step.",
        at: [2.95, 1.25, -2.6],
      },
    ],
  },
  {
    name: "Cytogenetics",
    text: "Living cells are cultured here and their chromosomes are studied: karyotype, FISH and microarray, reported in ISCN, the international language for chromosome results.",
    stand: [0.3, 1.95, -112],
    stops: [
      {
        name: "Culture cabinet",
        text: "Cultures are started and fed in this safety cabinet, so that they stay free of bacteria and fungi.",
        at: [-5.66, 1.45, 1.6],
      },
      {
        name: "Incubators",
        text: "Keep the cells warm, at body temperature, with controlled carbon dioxide until enough of them are dividing.",
        at: [-4.6, 1.3, 1.65],
      },
      {
        name: "Harvest bench",
        text: "With the centrifuge and the water bath, dividing cells are collected, swollen and fixed. This makes their chromosomes spread well.",
        at: [-3.3, 1.35, 1.2],
      },
      {
        name: "Slide preparation",
        text: "Fixed cells are dropped on glass slides, dried and stained. The banding pattern makes each chromosome recognizable.",
        at: [-1.65, 1.15, 1.2],
      },
      {
        name: "FISH microscope",
        text: "Colored probes light up chosen places on the chromosomes. Every probe is validated before it is used.",
        tests: menu("fish-constitutional", "fish-heme", "fish-solid"),
        at: [-3.8, 1.42, 2.85],
        from: [-3.85, 4.1],
      },
      {
        name: "Karyotype workstation",
        text: "The chromosomes of one cell are photographed and put in order. Number and structure are then checked.",
        tests: menu("karyo-blood", "karyo-amnio", "karyo-heme"),
        at: [-2.4, 1.42, 2.85],
        from: [-2.2, 4.1],
      },
      {
        name: "Specimen trolley",
        text: "Carries slides and tubes between the bench and the microscopes.",
        at: [0.95, 1.12, 3.0],
      },
    ],
  },
  {
    name: "Records",
    text: "The quality system in daily use: document control, procedures, quality control, corrective action, internal audit and management review.",
    stand: [5.4, 3.75, -48],
    stops: [
      {
        name: "Quality manual and procedures",
        text: "The quality manual, the procedure library, training records and quality indicators have a fixed place and one current version.",
        at: [3.5, 1.45, 1.2],
      },
      {
        name: "Document desk",
        text: "Before the real inspection we run a mock inspection against the current checklists. You receive its report, an evidence register and draft responses for your director to approve.",
        at: [3.75, 1.15, 2.95],
        from: [4.1, 4.1],
      },
      {
        name: "Laboratory information system",
        text: "The LIS follows each sample from order to report. It is specified in the Plan stage and validated before results depend on it.",
        at: [5.75, 1.4, 1.35],
      },
    ],
  },
];
