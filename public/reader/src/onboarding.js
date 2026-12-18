// Instruction screen content and the anonymous session ID. No DOM at import time.

// 16 random bytes as 32 hex chars.
export function newSessionId(crypto = globalThis.crypto) {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const TIME_ESTIMATE = "about 6 minutes";

export const INSTRUCTIONS = {
  title: "Eye tracking check",
  steps: [
    "Measure your screen with a credit card (30 seconds).",
    "Look at 9 dots, one at a time (about 20 seconds).",
    "Look at 5 more dots so we can measure accuracy (about 10 seconds).",
    "See a live dot follow your gaze, then read two short passages, one with a moving highlight and one at your own pace (about 2 minutes).",
    "Download one file.",
  ],
  privacy: [
    "Your camera is processed on this device. Nothing is sent anywhere.",
    "No images or video are saved. Only numbers are kept.",
    "Data leaves your device only as a file you choose to download.",
    "You are identified only by a random ID made in this browser. No name or email.",
  ],
  tips: [
    "Sit at arm's length, about 45 to 60 cm from the screen.",
    "Face a light, not a window behind you. Keep your face lit evenly.",
    "Keep your head fairly still and your whole face in view.",
    "Glasses are fine, but avoid glare from the screen on the lenses.",
  ],
};

// List mode: the same privacy and tips, steps for the letter-string lists.
export const LIST_TIME_ESTIMATE = "about 10 minutes";

export const LIST_INSTRUCTIONS = {
  title: "Eye tracking: word lists",
  steps: [
    "Measure your screen with a credit card (30 seconds).",
    "Look at 9 dots, one at a time, then 5 more so we can measure accuracy (about 30 seconds).",
    "Look at a grid of letter strings, page by page: a guided pass with a moving highlight for pilot lists, then a free pass at your own pace.",
    "Say how many items were not real words.",
    "Download one file.",
  ],
  privacy: INSTRUCTIONS.privacy,
  tips: INSTRUCTIONS.tips,
};
