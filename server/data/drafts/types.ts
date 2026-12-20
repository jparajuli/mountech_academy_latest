// answer is the index of the right option; the import moves it so its place gives nothing away
export type Question = [question: string, options: string[], answer: number];

// Only for a course that does not exist yet. It is created hidden from learners, with no
// price, no instructor, no rating and no learner count; an admin fills those in and shows it.
export interface NewCourse {
  type: string;
  difficulty: string;
  topic: string;
  description: string;
  fullDescription: string;
  duration: string;
  lessonCount: string;
  skills: string[];
  requirements: string[];
}

export interface CourseDraft {
  courseId: string;
  title: string;
  course?: NewCourse;
  modules: {
    chapter?: string; // for a new course; the heading above the module, such as "Module 0"
    title: string; // must match the module it belongs to
    summary?: string; // for a new course; the line under the module in the syllabus
    notes: string;
    links?: { title: string; url: string }[]; // shown under the module once published
    quiz?: Question[];
  }[];
  finalExam?: Question[];
}
