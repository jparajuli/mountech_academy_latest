// Lecture slides for Python First Steps with AI Tools, one slideshow for each module (Module 0 to Module 7).
// The slideshows are kept inside the academy server (server/slides), so only people who may open the module can see them.
import { slidesMarker } from "../../utils/slidesRules.js";

export const PYTHON_SLIDES_COURSE_ID = "python-first-steps-with-ai-tools";
export const PYTHON_SLIDES: string[] = Array.from({ length: 8 }, (_, n) => slidesMarker(PYTHON_SLIDES_COURSE_ID, n));
export const SLIDES_TITLE = "Lecture slides";

// The first version of these links pointed at shared pages that anyone with the address could open.
// They are only used to move links that were already added over to the protected slideshows.
export const OLD_PUBLIC_SLIDES: string[] = [
  "https://claude.ai/artifact/5VLTLUzZy8LoadzebCSZaq",
  "https://claude.ai/artifact/EhLumESGAadPoEE4gWS614",
  "https://claude.ai/artifact/8HBTiFJLNJWpeW5azTgxv9",
  "https://claude.ai/artifact/KAaAfwTgkZbEcqMzXp2a3U",
  "https://claude.ai/artifact/74zw8mke4HddfzRPcZfc3D",
  "https://claude.ai/artifact/5aijHdQZhF5RAEcsW7ZMQn",
  "https://claude.ai/artifact/AW9yUWeP3EjHqnRFQ6j1wN",
  "https://claude.ai/artifact/6dNxniH3xxKEGv5hH7UjZh",
];
