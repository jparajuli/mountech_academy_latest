// Earlier versions stored made-up ratings, student counts, partners and
// instructor names. Clear them, but only where they are still the originals,
// so that anything an admin typed since then is kept.
const ORIGINALS: Record<string, [instructor: string, title: string, partner: string]> = {
  'build-train-llm-jax': ['Chris Achard', 'Core Systems & Machine Learning Educator', 'Google'],
  'chatgpt-prompt-engineering': ['Instructor 1', 'Core Systems Architect, OpenAI Partner Lab', 'OpenAI'],
  'ai-agentic-design-patterns': ['Instructor 2', 'Principal Systems Architect, Microsoft Research', 'Microsoft'],
  'deep-learning-specialization': ['Instructor 3', 'Distinguished Professor, Machine Learning Lab', 'Mountech Academy'],
  'ai-python-for-beginners': ['Instructor 4', 'Teaching Lead, Code & Scripting School', 'Mountech Academy'],
  'building-systems-chatgpt-api': ['Instructor 5', 'Senior Systems Engineer, OpenAI Integration', 'OpenAI'],
  'practical-rag-vector-databases': ['Instructor 6', 'Lead Developer, LlamaIndex Partner Lab', 'LlamaIndex'],
  'generative-ai-with-llms': ['Instructor 7', 'Principal Developer Advocate & GenAI Specialist', 'AWS'],
};

export function removeInventedContent(db: any) {
  // Nobody can edit these two, so every stored value is made up
  db.prepare("UPDATE courses SET rating = 0, enrolledCount = '' WHERE rating != 0 OR enrolledCount != ''").run();
  db.prepare("UPDATE courses SET partnerName = NULL WHERE partnerName = 'Mountech Academy'").run();

  const clearPartner = db.prepare("UPDATE courses SET partnerName = NULL WHERE id = ? AND partnerName = ?");
  const clearInstructor = db.prepare("UPDATE courses SET instructorName = '', instructorTitle = '' WHERE id = ? AND instructorName = ?");
  for (const [id, [instructor, , partner]] of Object.entries(ORIGINALS)) {
    clearPartner.run(id, partner);
    clearInstructor.run(id, instructor);
  }

  const reword = db.prepare("UPDATE courses SET fullDescription = REPLACE(fullDescription, ?, ?) WHERE instr(fullDescription, ?) > 0");
  reword.run(", created in partnership with Google,", ",", ", created in partnership with Google,");
  reword.run("Guided by AWS and Stanford experts, you will", "You will", "Guided by AWS and Stanford experts");
}
