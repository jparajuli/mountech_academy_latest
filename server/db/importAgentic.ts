// Adds the 8-module course "Agentic Systems & Multi-Agent Systems" as a course of its own, once.
// The first 4-module course (agentic-ai-multi-agent-systems) is not touched: its owner can delete it when ready.
import { agenticCourseFields, AGENTIC_COURSE_ID, AGENTIC_COURSE_TITLE, AGENTIC_FIRST_COURSE_ID } from "../data/drafts/agenticAi";
import { importNewCourse } from "./importNewCourse";

export const AGENTIC_SETTING = "agentic-new-course";

export function importAgentic(db: any) {
  importNewCourse(db, { setting: AGENTIC_SETTING, firstId: AGENTIC_FIRST_COURSE_ID, id: AGENTIC_COURSE_ID, title: AGENTIC_COURSE_TITLE, fields: agenticCourseFields });
}
