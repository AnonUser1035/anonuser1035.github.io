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
  /** Names this moment. Lowercase words joined by hyphens. */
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
    text: 'Joined the [Thakor Lab](https://neuroengineering.bme.jhu.edu/), where I study whether ultrasound can steady blood pressure after a spinal cord injury.',
  },
  {
    id: 'rugby',
    label: 'Sep 2024',
    text: 'Joined the Hopkins rugby team. Three teammates later became my co-founders.',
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
    text: 'Co-founded [Neuro Safety Systems](https://neurosafetysystems.com/), building wearables that warn drivers before they fall asleep.',
  },
  {
    id: 'pura',
    label: 'Jun 2025',
    text: 'Provost’s Undergraduate Research Award. [Poster at the Georgetown-TUM Neuroengineering Conference](/talks/).',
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
    text: 'Joined the Cho Lab to study pain using EEG from inside the ear. Through May, postoperative delirium research in the Theodore/Lubelski Lab.',
  },
  {
    id: 'best-poster',
    label: 'Apr 2026',
    text: '[First-author paper](https://doi.org/10.1115/DMD2026-1020) and poster at the Design of Medical Devices Conference. In May, [Best Poster in Functional Neurosurgery](/talks/) at Hopkins.',
  },
  {
    id: 'auris',
    label: 'Jul 2026',
    text: 'First-author paper in the Journal of Medical Devices on [AURIS](https://doi.org/10.1115/1.4072357), a sensor that reads an ECG from inside the ear, so far in rats.',
  },
  {
    id: 'nature-bme',
    label: 'Oct 2026',
    text: 'Co-author, Nature Biomedical Engineering: [closed-loop control of blood flow](https://doi.org/10.1038/s41551-026-01777-6) after spinal cord injury.',
  },
  {
    id: 'fighting-sleep',
    label: 'Nov 2026',
    text: 'Posted [Fighting Sleep](https://doi.org/10.64898/2026.11.18.767417), a first-author preprint. In one parked-car test, our headband’s alarm came nine minutes before the driver fell asleep.',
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
  /** Shown instead on touch screens, where the strip scrolls sideways. */
  touch: 'Drag the strip, or tap a beat.',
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

const WORK_INTRO = 'Selected work:';
const ELSEWHERE = `[All publications are on Google Scholar](${PROFILES.scholar}), my author profile is on [ORCID](${PROFILES.orcid}), and [talks and posters](/talks/) have their own page.`;
const CONTACT = `The best way to reach me is [${EMAIL}](mailto:${EMAIL}). I’m also on [LinkedIn](${PROFILES.linkedin}), and here’s my [résumé (PDF)](/resume.pdf).`;

export const LETTER: LetterBlock[] = [
  'I grew up in Dallas, and I’m now a neuroscience senior at Johns Hopkins. In the [Thakor Lab](https://neuroengineering.bme.jhu.edu/), I research whether focused ultrasound can help regulate blood pressure after a spinal cord injury. I also work on AURIS, a sensor that reads an ECG from inside the ear, which is why there’s one at the top of this page.',
  'I play rugby for Hopkins. Three of my teammates and I started [Neuro Safety Systems](https://neurosafetysystems.com/). We’re building wearables that warn drivers before they fall asleep. [Here’s how we started](https://engineering.jhu.edu/magazine/inquiring-minds/change-agents/fighting-fatigue-on-the-road/), written by Johns Hopkins Engineering.',
  'I’m Iranian American, and at Hopkins I helped bring back the Iranian Cultural Society. I also volunteer at Gandomak, a Farsi language school.',
  'In Baltimore County, I’m an EMT with the Arbutus Volunteer Fire Department. I’m applying to medical school because I want to care for patients and let what I learn from them shape what I study and build.',
  {
    intro: WORK_INTRO,
    works: [FIGHTING_SLEEP, NATURE_BME, AURIS, DMD],
  },
  ELSEWHERE,
  CONTACT,
];

export const SIGNATURE = 'Ryan';

/** Closing line under the signature. The build adds the month and year. */
export const FOOTER = 'Written in Dallas, TX';
