// Slideshows kept inside the server are named by a marker in a material's address, not by a web address.
export const SLIDES_PROVIDER = "academy";

/** e.g. "slides:python-first-steps-with-ai-tools:4" is the Module 4 slideshow of that course. */
export const slidesMarker = (courseId: string, module: number) => `slides:${courseId}:${module}`;

export function parseSlidesMarker(url: string | null): { courseId: string; module: number } | null {
  const m = /^slides:([a-z0-9-]+):(\d{1,2})$/.exec(url || "");
  return m ? { courseId: m[1], module: Number(m[2]) } : null;
}
