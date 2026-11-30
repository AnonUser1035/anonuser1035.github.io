/**
 * All homepage copy lives here, so a content pass never touches code.
 *
 * Inline links use Markdown syntax: [link text](https://example.com).
 * Use typographic apostrophes (’) and no em dashes.
 */

export const NAME = 'Ryan S. Bohluli';

export const DESCRIPTION =
  'Ryan S. Bohluli is a neuroscience senior at Johns Hopkins, co-founder of Neuro Safety Systems, and a volunteer EMT in Baltimore County.';

export const EMAIL = 'contact@ryanbohluli.com';

export const PROFILES = {
  linkedin: 'https://www.linkedin.com/in/bohluli/',
  scholar: 'https://scholar.google.com/citations?user=8er4PycAAAAJ&hl=en',
  orcid: 'https://orcid.org/0000-0003-4182-5773',
} as const;

export interface Milestone {
  /**
   * Names this moment in a link to it, e.g. ryanbohluli.com/#nature-bme.
   * Lowercase words joined by hyphens. Changing one breaks links already
   * shared, so keep them once published.
   */
  id: string;
  /** Short date shown upright before the caption, e.g. "Nov 2025". */
  label: string;
  /**
   * One sentence shown in italics after the label. It can carry links,
   * written [like this](https://example.com), once a beat is held.
   */
  text: string;
  /** Optional year printed on the strip under this beat's R peak. */
  tick?: string;
}

/**
 * One heartbeat per milestone, oldest first. The strip is drawn from this
 * list: changing its length changes the number of beats (9 to 15 fit).
 */
export const MILESTONES: Milestone[] = [
  {
    id: 'first-research',
    label: 'Jun 2022',
    tick: '2022',
    text: 'First research jobs: Abbott’s neuromodulation division, and a thermo-fluids lab at UT Dallas.',
  },
  {
    id: 'hopkins',
    label: 'Aug 2023',
    tick: '2023',
    text: 'Started at Johns Hopkins in neuroscience, computational track. Joined the Mysore Lab.',
  },
  {
    id: 'thakor-lab',
    label: 'Aug 2024',
    tick: '2024',
    text: 'Joined the [Thakor Lab](https://neuroengineering.bme.jhu.edu/): focused ultrasound and autonomic control after spinal cord injury.',
  },
  {
    id: 'rugby',
    label: 'Sep 2024',
    text: 'Joined the Hopkins rugby team.',
  },
  {
    id: 'iranian-cultural-society',
    label: 'Dec 2024',
    text: 'Helped revive the Iranian Cultural Society at Hopkins.',
  },
  {
    id: 'neuro-safety-systems',
    label: 'May 2025',
    tick: '2025',
    text: 'Co-founded [Neuro Safety Systems](https://neurosafetysystems.com/): wearable EEG for fatigue detection.',
  },
  {
    id: 'pura',
    label: 'Jun 2025',
    text: 'PURA Fellow. [Poster at the Georgetown-TUM Neuroengineering Conference](/talks/).',
  },
  {
    id: 'arbutus',
    label: 'Nov 2025',
    text: 'Joined the Arbutus Volunteer Fire Department. Cleared as an EMT provider in March 2026.',
  },
  {
    id: 'scientific-reports',
    label: 'Nov 2025',
    text: 'Co-author, Scientific Reports: [spinal cord neuromodulation for blood pressure control](https://doi.org/10.1038/s41598-025-25330-8).',
  },
  {
    id: 'cho-lab',
    label: 'Feb 2026',
    tick: '2026',
    text: 'Joined the Cho Lab. Through May, postoperative delirium research in the Theodore/Lubelski Lab (Ceribell Project).',
  },
  {
    id: 'best-poster',
    label: 'Apr 2026',
    text: '[First-author paper](https://doi.org/10.1115/DMD2026-1020) and poster at the Design of Medical Devices Conference. In May, [Best Poster in Functional Neurosurgery](/talks/) at Hopkins.',
  },
  {
    id: 'auris',
    label: 'Jul 2026',
    text: 'First-author paper in the Journal of Medical Devices: [wearable autonomic monitoring with AURIS](https://doi.org/10.1115/1.4072357).',
  },
  {
    id: 'nature-bme',
    label: 'Oct 2026',
    text: 'Our collaborative paper on [closed-loop control of blood flow](https://doi.org/10.1038/s41551-026-01777-6) was published in Nature Biomedical Engineering.',
  },
  {
    id: 'fighting-sleep',
    label: 'Nov 2026',
    text: 'Posted [Fighting Sleep](https://doi.org/10.64898/2026.11.18.767417), a first-author bioRxiv preprint on minute-by-minute driver fatigue.',
  },
  {
    id: 'now',
    label: 'Now',
    tick: 'now',
    text: 'Applying to medical school. Honors thesis, Neuro Safety Systems, and calls with Arbutus.',
  },
];

/** Shown in the caption until a beat is selected. */
export const HINT = {
  text: 'Select a beat to explore.',
  /** Added on phones, where the strip scrolls sideways. */
  phone: 'Drag back for earlier years.',
};

export interface SelectedWork {
  title: string;
  href: string;
  venue: string;
}

export interface WorkList {
  intro: string;
  works: SelectedWork[];
}

/** A paragraph (string) or the short list of selected work. */
export type LetterBlock = string | WorkList;

export const LEAD =
  'Hi, I’m Ryan. I study the nervous system, mostly by trying to read it before something goes wrong.';

const FIGHTING_SLEEP: SelectedWork = {
  title:
    'Fighting Sleep: Minute-by-Minute Driver Fatigue from a Dry-Electrode EEG Headband',
  href: 'https://doi.org/10.64898/2026.11.18.767417',
  venue: 'bioRxiv preprint, 2026. First author.',
};
const NATURE_BME: SelectedWork = {
  title:
    'Optimal closed-loop feedback control of blood flow after spinal cord injury with norepinephrine',
  href: 'https://doi.org/10.1038/s41551-026-01777-6',
  venue: 'Nature Biomedical Engineering, 2026.',
};
const AURIS: SelectedWork = {
  title:
    'Monitoring Autonomic Tone During Spinal Cord Neuromodulation Using Wearable AURIS Sensor',
  href: 'https://doi.org/10.1115/1.4072357',
  venue: 'Journal of Medical Devices, 2026. First author.',
};
const DMD: SelectedWork = {
  title:
    'Advances in Focused Ultrasound for Vagus Nerve Stimulation: Assessing Autonomic Tone for Non-Invasive Neuromodulation',
  href: 'https://doi.org/10.1115/DMD2026-1020',
  venue: 'ASME Design of Medical Devices Conference, 2026. First author.',
};
/** Listed until a fourth first-author paper took its place. */
const SCIENTIFIC_REPORTS: SelectedWork = {
  title:
    'Spinal cord neuromodulation for blood pressure control using low-intensity focused ultrasound',
  href: 'https://doi.org/10.1038/s41598-025-25330-8',
  venue: 'Scientific Reports, 2025.',
};

const WORK_INTRO = 'Selected work:';
const ELSEWHERE = `[All publications are on Google Scholar](${PROFILES.scholar}), my author profile is on [ORCID](${PROFILES.orcid}), and [talks and posters](/talks/) have their own page.`;
const CONTACT = `The best way to reach me is [${EMAIL}](mailto:${EMAIL}). I’m also on [LinkedIn](${PROFILES.linkedin}), and here’s my [résumé (PDF)](/resume.pdf).`;

export const LETTER: LetterBlock[] = [
  'I grew up in Dallas, and I’m now a neuroscience senior at Johns Hopkins. In the [Thakor Lab](https://neuroengineering.bme.jhu.edu/), I research whether focused ultrasound can help regulate blood pressure after a spinal cord injury.',
  'Three of my rugby teammates and I started [Neuro Safety Systems](https://neurosafetysystems.com/). We’re building wearables that can tell when a driver is getting drowsy. [Here’s how we started](https://engineering.jhu.edu/magazine/inquiring-minds/change-agents/fighting-fatigue-on-the-road/), written by Johns Hopkins Engineering.',
  'I’m Iranian American, and at Hopkins I helped bring back the Iranian Cultural Society. I also volunteer at Gandomak, a Farsi language school.',
  'In Baltimore County, I’m an EMT with the Arbutus Volunteer Fire Department. I’m applying to medical school because I want to care for patients and let what I learn from them shape what I study and build.',
  {
    intro: WORK_INTRO,
    works: [FIGHTING_SLEEP, NATURE_BME, AURIS, DMD],
  },
  ELSEWHERE,
  CONTACT,
];

/**
 * The letter before the first beat: the greeting, how to reach Ryan, and
 * where it was written. The reel (src/client/drafts.js) writes the rest in
 * as the pen prints the strip.
 */
export const LETTER_START = {
  lead: 'Hi, I’m Ryan.',
  letter: [CONTACT],
  place: 'Dallas, TX',
};

/**
 * One change to the letter. Each names text the letter holds by then,
 * which must appear in it exactly once and can't split a link.
 * - `{ cut, write }` strikes `cut` through and writes `write` after it.
 * - `{ cut }` strikes it through. A selected work is cut by its title.
 * - `{ after, write }` writes `write` straight after `after`.
 * - `{ paragraph, after }` adds a paragraph after the one holding `after`.
 * - `{ list, after }` starts the selected work, titled `list`, after it.
 * - `{ work }` adds a selected work at the top of the list.
 */
export type Change =
  | { cut: string; write?: string }
  | { after: string; write: string }
  | { paragraph: string; after: string }
  | { list: string; after: string }
  | { work: SelectedWork };

export interface Draft {
  /** Where it was written from then on, for the line under the signature. */
  place?: string;
  /** In the order the pen writes them. */
  changes?: Change[];
}

/**
 * How the letter came to read the way it does, keyed by milestone `id`.
 * Under each beat of the reel the letter reads the way it would have that
 * month: the beat's changes are written in the pen's crimson and dry to
 * ink, and what they replace is struck through. Applied in order to
 * LETTER_START they must give LEAD and LETTER exactly, or the build stops.
 * A milestone left out leaves the letter as it was.
 */
export const DRAFTS: Record<string, Draft> = {
  'first-research': {
    changes: [
      {
        paragraph:
          'I live in Dallas. This summer I started my first research jobs, in Abbott’s neuromodulation division and a thermo-fluids lab at UT Dallas.',
        after: 'Hi, I’m Ryan.',
      },
    ],
  },
  hopkins: {
    place: 'Baltimore, MD',
    changes: [
      { after: 'Hi, I’m Ryan.', write: ' I study the nervous system.' },
      {
        cut: 'live in Dallas.',
        write:
          'grew up in Dallas, and I’m now a neuroscience freshman at Johns Hopkins.',
      },
      {
        cut: 'This summer I started my first research jobs, in Abbott’s neuromodulation division and a thermo-fluids lab at UT Dallas.',
        write: 'I’ve joined the Mysore Lab.',
      },
    ],
  },
  'thakor-lab': {
    changes: [
      { cut: 'freshman', write: 'sophomore' },
      {
        cut: 'I’ve joined the Mysore Lab.',
        write:
          'In the [Thakor Lab](https://neuroengineering.bme.jhu.edu/), I research whether focused ultrasound can help regulate blood pressure after a spinal cord injury.',
      },
    ],
  },
  rugby: {
    changes: [
      { paragraph: 'I play rugby for Hopkins.', after: 'spinal cord injury.' },
    ],
  },
  'iranian-cultural-society': {
    changes: [
      {
        paragraph:
          'I’m Iranian American, and at Hopkins I helped bring back the Iranian Cultural Society. I also volunteer at Gandomak, a Farsi language school.',
        after: 'I play rugby for Hopkins.',
      },
    ],
  },
  'neuro-safety-systems': {
    changes: [
      {
        cut: 'I play rugby for Hopkins.',
        write:
          'Three of my rugby teammates and I started [Neuro Safety Systems](https://neurosafetysystems.com/). We’re building wearables that can tell when a driver is getting drowsy.',
      },
    ],
  },
  pura: {
    changes: [
      {
        paragraph:
          'This summer I’m a PURA Fellow, with a [poster at the Georgetown-TUM Neuroengineering Conference](/talks/).',
        after: 'Farsi language school.',
      },
    ],
  },
  arbutus: {
    changes: [
      { cut: 'sophomore', write: 'junior' },
      {
        paragraph:
          'In Baltimore County, I’m training as an EMT with the Arbutus Volunteer Fire Department.',
        after: 'Farsi language school.',
      },
    ],
  },
  'scientific-reports': {
    changes: [
      { list: WORK_INTRO, after: 'Arbutus Volunteer Fire Department.' },
      { work: SCIENTIFIC_REPORTS },
      {
        cut: 'This summer I’m a PURA Fellow, with a [poster at the Georgetown-TUM Neuroengineering Conference](/talks/).',
        write: ELSEWHERE,
      },
    ],
  },
  'best-poster': {
    changes: [{ cut: 'training as' }, { work: DMD }],
  },
  auris: {
    changes: [{ work: AURIS }],
  },
  'nature-bme': {
    changes: [{ cut: 'junior', write: 'senior' }, { work: NATURE_BME }],
  },
  'fighting-sleep': {
    changes: [
      {
        after: 'getting drowsy.',
        write:
          ' [Here’s how we started](https://engineering.jhu.edu/magazine/inquiring-minds/change-agents/fighting-fatigue-on-the-road/), written by Johns Hopkins Engineering.',
      },
      { work: FIGHTING_SLEEP },
      { cut: SCIENTIFIC_REPORTS.title },
    ],
  },
  now: {
    place: 'Dallas, TX',
    changes: [
      {
        after: 'Arbutus Volunteer Fire Department.',
        write:
          ' I’m applying to medical school because I want to care for patients and let what I learn from them shape what I study and build.',
      },
      {
        after: 'I study the nervous system',
        write: ', mostly by trying to read it before something goes wrong',
      },
    ],
  },
};

export const SIGNATURE = 'Ryan';

/** Closing line under the signature. The build adds the month and year. */
export const FOOTER = 'Written in Dallas, TX';
