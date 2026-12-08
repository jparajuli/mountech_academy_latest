// answer is the index of the right option; the import moves it so its place gives nothing away
export type Question = [question: string, options: string[], answer: number];

export interface CourseDraft {
  courseId: string;
  title: string;
  modules: {
    title: string; // must match the module it belongs to
    notes: string;
    quiz?: Question[];
  }[];
  finalExam: Question[];
}
