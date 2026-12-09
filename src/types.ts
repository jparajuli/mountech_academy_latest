export interface SyllabusItem {
  chapter: string;
  title: string;
  description: string;
  duration?: string;
}

export interface Course {
  id: string;
  title: string;
  type: 'Short Course' | 'Course' | 'Professional Certificate' | 'Masterclass' | 'Professional Programme';
  difficulty: '' | 'Beginner' | 'Intermediate' | 'Advanced';
  topic: string;
  description: string;
  fullDescription: string;
  instructorName: string;
  instructorTitle: string;
  instructorImage?: string;
  duration: string;
  lessonCount: string;
  rating: number;
  enrolledCount: string;
  partnerName?: string;
  partnerLogo?: string;
  skillsAcquired: string[];
  syllabus: SyllabusItem[];
  requirements: string[];
  thumbnailBg: string; // Tailwind bg class for card top banner
  thumbnailIconCode: string; // identifier for which graphic to display
  isPaid?: boolean;
  priceLabel?: string;
  hasContent?: boolean;
  delivery?: 'cohort' | 'self-paced';
  nextCohort?: { startDate: string; endDate: string; full: boolean } | null;
  price?: number;
  isLocked?: boolean;
  syllabus_content?: string;
  syllabus_last_updated_at?: string;
  syllabus_last_updated_by?: number;
  syllabus_last_updated_by_name?: string;
  instructor_profile_id?: number | null;
  instructor?: {
    name: string;
    title: string;
    avatar?: string;
  } | null;
  instructors?: {
    id?: string | number;
    name: string;
    title: string;
    avatar?: string;
  }[];
  instructor_ids?: (string | number)[];
}

export const LEARNING_PATHS = [
  { key: 'newToAi', title: 'New to AI', text: 'Start here if you are new to programming or AI.' },
  { key: 'developer', title: 'Software Developer', text: 'Add AI features to the software you build.' },
  { key: 'dataMl', title: 'Data and ML', text: 'Go deeper into models, data and training.' },
] as const;

export type PathKey = (typeof LEARNING_PATHS)[number]['key'];

export interface HomeSettings {
  banner: { enabled: boolean; text: string; link: string };
  featuredCourseIds: string[];
  paths: Record<PathKey, string[]>;
}

export interface User {
  email: string;
  name: string;
  role: 'admin' | 'instructor' | 'student';
}

export interface LiveSession {
  id: number;
  course_id: string;
  title: string;
  start_time: string;
  end_time: string;
  scheduled_start_time?: string;
  is_live_scheduled?: boolean;
}

export interface InstructorProfile {
  id: number;
  user_email?: string; // sent to admins and to the instructor
  courseIds?: string[]; // sent to admins
  full_name: string;
  academic_title: string;
  short_bio: string;
  linkedin_url?: string;
  avatar_url?: string;
}

export interface ExamQuestion {
  id?: number;
  exam_id?: number;
  question_text: string;
  question_type: 'multiple_choice' | 'true_false' | 'short_answer';
  options: string[];
  correct_answer: string;
  points: number;
}

export interface Exam {
  id?: number;
  course_id: string;
  chapter_id?: string;
  title: string;
  description?: string;
  is_published: boolean;
  questions?: ExamQuestion[];
  questions_to_display?: number;
  passing_score_percentage?: number;
  duration_minutes?: number;
  exam_type?: 'lesson' | 'final';
  lesson_reference?: string | null;
  lesson_id?: number | null;
  quiz_data?: string | any[] | null;
  isLocked?: boolean;
  max_attempts?: number | null;
  opens_at?: string | null;
  closes_at?: string | null;
  availability?: 'open' | 'not_open' | 'closed';
  attemptsLeft?: number | null;
}

export interface Lesson {
  id: number;
  course_id: string;
  chapter: string;
  title: string;
  description?: string;
  order_index: number;
  isLocked?: boolean;
  youtube_channel_id?: string | null;
  is_chosen_for_recording?: number | boolean;
  document_key?: string | null;
  video_playback_id?: string | null;
}



export interface DraftInfo {
  updatedAt: string;
  updatedByName: string;
  outdated: boolean;
}

export interface LearningCourse {
  id: string;
  title: string;
  completed: boolean;
  certificate: { code: string; issuedAt: string; url: string } | null;
  lessons: { title: string; done: boolean }[];
  lastOpenedAt: string | null;
}

export interface TeachingCourse {
  id: string;
  title: string;
  published: boolean;
  lessonCount: number;
  nextSession: { title: string; start: string; end: string } | null;
  hiddenMaterials: number;
  students: { name: string; email: string; completed: boolean; lessonsDone: number; bestScore: number | null; passed: boolean }[];
  draft: DraftInfo | null;
}

export interface DashboardData {
  role: 'admin' | 'instructor' | 'student';
  learning: {
    courses: LearningCourse[];
    pendingPayments: { courseId: string; title: string; reference: string | null; since: string }[];
    continueCourseId: string | null;
    nextSession: { courseId: string; courseTitle: string; title: string; start: string; end: string } | null;
  };
  teaching?: TeachingCourse[];
  missingProfile?: string[];
  overview?: {
    users: number;
    enrolments: number;
    pendingPayments: number;
    courses: number;
    drafts: (DraftInfo & { courseId: string; title: string })[];
    changes: { actor: string; action: string; subject: string | null; at: string }[];
    courseList: { id: string; title: string; learners: number; cohorts: number }[];
  };
}

export interface Announcement {
  id: number;
  body: string;
  author: string;
  createdAt: string;
}
