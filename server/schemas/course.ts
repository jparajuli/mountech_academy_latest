import { z } from "zod";
import { MEETING_LINK_HELP, providerOf } from "../utils/meetings.js";

export const EnrollSchema = z.object({
  courseId: z
    .string()
    .trim()
    .min(1, { message: "courseId is required to enroll." }),
  courseTitle: z
    .string()
    .trim()
    .min(1, { message: "courseTitle is required to enroll." }),
});

export const RatingSchema = z.object({
  courseId: z
    .string()
    .trim()
    .min(1, { message: "courseId is required to submit a rating." }),
  rating: z
    .union([z.number(), z.string()])
    .transform((val) => Number(val))
    .refine((num) => num >= 1 && num <= 5, {
      message: "Rating score must be a number between 1 and 5.",
    }),
  review: z
    .string()
    .trim()
    .optional()
    .default(""),
});

export const SyllabusItemSchema = z.object({
  chapter: z.string().trim().min(1, { message: "Syllabus chapter label is required." }),
  title: z.string().trim().min(1, { message: "Syllabus chapter title is required." }),
  description: z.string().trim().min(1, { message: "Syllabus chapter description is required." }),
});

export const AdminCourseSchema = z.object({
  title: z.string().trim().min(1, { message: "Course title is required." }),
  type: z.enum(['Short Course', 'Course', 'Professional Certificate', 'Masterclass', 'Professional Programme']).default('Short Course'),
  difficulty: z.enum(['', 'Beginner', 'Intermediate', 'Advanced']).default('Beginner'),
  topic: z.string().trim().min(1, { message: "Topic is required." }),
  description: z.string().trim().min(1, { message: "Description is required." }),
  fullDescription: z.string().trim().min(1, { message: "Full description is required." }),
  instructorName: z.string().trim().optional().default(""),
  instructorTitle: z.string().trim().optional().default(""),
  duration: z.string().trim().min(1, { message: "Duration is required." }),
  lessonCount: z.string().trim().min(1, { message: "Lesson count is required." }),
  partnerName: z.string().trim().optional().nullable(),
  skillsAcquired: z.array(z.string()).default([]),
  requirements: z.array(z.string()).default([]),
  syllabus: z.array(SyllabusItemSchema).min(1, { message: "At least one syllabus item is required." }),
  thumbnailBg: z.string().trim().default("bg-slate-900 text-slate-100"),
  thumbnailIconCode: z.string().trim().default("default"),
  isPaid: z.boolean().default(false),
  price: z.number().default(0),
  priceLabel: z.string().trim().max(60).optional(),
  instructor_ids: z.array(z.union([z.string(), z.number()])).max(3).optional().nullable(),
});

// A meeting link from a tool we know, or empty to use the academy's own room
const meetingLink = z
  .string()
  .trim()
  .max(500, { message: "That link is too long." })
  .refine((u) => u === "" || providerOf(u) !== null, { message: MEETING_LINK_HELP });

export const ClassDetailsSchema = z.object({
  meeting_url: meetingLink.optional().default(""),
  notes: z.string().trim().max(300, { message: "Keep the note under 300 characters." }).optional().default(""),
  recording_url: z
    .string()
    .trim()
    .max(500, { message: "That link is too long." })
    .refine((u) => u === "" || /^https:\/\/[^\s]+$/i.test(u), { message: "Enter a full link, starting with https://" })
    .optional()
    .default(""),
});

export const LiveSessionSchema = z.object({
  title: z.string().trim().min(1, { message: "Session title is required." }),
  start_time: z.string().trim().min(1, { message: "Start time is required." }),
  end_time: z.string().trim().min(1, { message: "End time is required." }),
  scheduled_start_time: z.string().trim().optional().nullable(),
  is_live_scheduled: z.boolean().optional().default(true),
  cohortId: z.number().int().positive().nullable().optional(),
  meeting_url: meetingLink.optional().default(""),
  notes: z.string().trim().max(300, { message: "Keep the note under 300 characters." }).optional().default(""),
});


