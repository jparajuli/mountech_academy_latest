// Instructor profiles added by the academy itself. Text comes from the instructor's public page and was
// approved by the academy. No phone, address or email is shown. The photo is added later by the instructor or an admin.
export interface InstructorSeed {
  key: string;
  email: string;
  fullName: string;
  academicTitle: string;
  shortBio: string;
  courseIds: string[];
}

export const INSTRUCTOR_SEEDS: InstructorSeed[] = [
  {
    key: "sarbagya-shakya",
    email: "sarbagya.shakya85@gmail.com",
    fullName: "Dr. Sarbagya R. Shakya",
    academicTitle: "Assistant Professor of Electronics Engineering Technology, Eastern New Mexico University. Senior Member, IEEE.",
    shortBio:
      "Dr. Sarbagya Ratna Shakya is an Assistant Professor of Electronics Engineering Technology at Eastern New Mexico University in the United States and a Senior Member of IEEE. " +
      "He holds a Ph.D. in Computational Science (Computer Science) from the University of Southern Mississippi. " +
      "His research covers machine learning, deep learning, edge AI and the Internet of Things.",
    courseIds: ["agentic-ai-multi-agent-systems", "agentic-systems-multi-agent-systems", "deep-learning-computer-vision", "blockchain-distributed-systems"],
  },
];
