import { z } from "zod";

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Use a date like 2027-01-31." })
  .refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), { message: "That date does not exist." });

const link = z
  .string()
  .trim()
  .max(500, { message: "That link is too long." })
  .url({ message: "Enter a full link, starting with https://" })
  .refine((u) => u.toLowerCase().startsWith("https://"), { message: "Enter a link starting with https://" });

export const DeliverySchema = z.object({ delivery: z.enum(["cohort", "self-paced"]) });

export const CohortSchema = z
  .object({
    name: z.string().trim().min(1, { message: "Name the cohort." }).max(80),
    startDate: date,
    endDate: date,
    seats: z.number().int().min(1, { message: "A cohort needs at least one seat." }).max(1000),
    instructorProfileId: z.number().int().positive().nullable().optional(),
  })
  .refine((c) => c.endDate >= c.startDate, { message: "The end date is before the start date." });

export const CohortLearnerSchema = z.object({
  email: z.string().trim().email(),
  cohortId: z.number().int().positive().nullable(),
});

export const AttendanceSchema = z.object({
  marks: z.array(z.object({ email: z.string().trim().email(), present: z.boolean() })).min(1).max(1000),
});

export const ResourceSchema = z.object({
  kind: z.enum(["video", "document", "slides"]),
  title: z.string().trim().min(1, { message: "Give the link a title." }).max(120),
  url: link,
});

export const SubmissionSchema = z.object({
  kind: z.enum(["capstone", "project"]),
  url: link,
  note: z.string().trim().max(1000).optional().default(""),
});

export const GradeSchema = z.object({
  status: z.enum(["passed", "needs_work"]),
  grade: z.number().int().min(0).max(100).nullable().optional(),
  feedback: z.string().trim().max(2000).optional().default(""),
});

export const NotesSchema = z.object({
  body: z.string().trim().min(1, { message: "Write some notes first." }).max(20000),
  published: z.boolean(),
});

export const UploadRequestSchema = z.object({
  kind: z.enum(["video", "file"]),
  title: z.string().trim().min(1, { message: "Give it a title." }).max(120),
  fileName: z.string().trim().min(1).max(255),
  size: z.number().int().positive().max(5 * 1024 * 1024 * 1024),
});

export const MaterialLinkSchema = z.object({
  title: z.string().trim().min(1, { message: "Give the link a title." }).max(120),
  url: link,
  linkType: z.enum(["video", "document", "slides", "other"]).default("document"),
});

export const MaterialUpdateSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  published: z.boolean().optional(),
  move: z.enum(["up", "down"]).optional(),
});

export const ProgressSchema = z.object({
  seconds: z.number().min(0).max(24 * 3600),
  done: z.boolean().optional().default(false),
});
