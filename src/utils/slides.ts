export interface LectureSlide {
  t: string;
  d: string;
  code: string;
  lang?: string;
}

/**
 * Converts Markdown into lecture slides. Slides are separated by `---` lines,
 * or by `## ` headings when no separators are present.
 */
export function parseMarkdownToSlides(mdText: string): LectureSlide[] {
  let blocks: string[] = [];
  const normalizedText = mdText.replace(/\r\n/g, '\n');

  if (normalizedText.includes('\n---')) {
    blocks = normalizedText.split(/\n---\s*\n/);
  } else if (normalizedText.includes('## ')) {
    const parts = normalizedText.split(/\n(?=##\s)/);
    blocks = parts.map(p => p.trim()).filter(Boolean);
  } else {
    blocks = [normalizedText];
  }

  const slidesList: LectureSlide[] = [];

  for (let block of blocks) {
    block = block.trim();
    if (!block) continue;

    const titleMatch = block.match(/^(?:#+\s*)(.*)$/m);
    const title = titleMatch ? titleMatch[1].trim() : "Untitled Slide";

    const codeMatch = block.match(/```([a-zA-Z0-9-]*)\n([\s\S]*?)```/);
    const lang = codeMatch ? codeMatch[1].trim() : "";
    const code = codeMatch ? codeMatch[2].trim() : "";

    let description = block;
    if (titleMatch) {
      description = description.replace(titleMatch[0], "");
    }
    if (codeMatch) {
      description = description.replace(codeMatch[0], "");
    }

    description = description
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/\*([^*]+)\*/g, "$1")
      .replace(/_([^_]+)_/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/^\s*[\r\n]/gm, "")
      .trim();

    slidesList.push({
      t: title,
      d: description || "No further details provided for this slide segment.",
      code: code,
      lang: lang
    });
  }

  return slidesList;
}
