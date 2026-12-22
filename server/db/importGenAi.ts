// Adds the 8-module course "Generative AI & LLM Engineering: From First Principles to Production Systems" as a course
// of its own, once. The existing 4-module course (generative-ai-llm-engineering) is not touched.
import { genaiCourseFields, GENAI_COURSE_ID, GENAI_COURSE_TITLE, GENAI_FIRST_COURSE_ID } from "../data/drafts/genaiProduction";
import { importNewCourse } from "./importNewCourse";

export const GENAI_SETTING = "genai-production-new-course";

export function importGenAi(db: any) {
  importNewCourse(db, { setting: GENAI_SETTING, firstId: GENAI_FIRST_COURSE_ID, id: GENAI_COURSE_ID, title: GENAI_COURSE_TITLE, fields: genaiCourseFields });
}
