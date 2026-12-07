import { z } from "zod";

export const ProgressSchema = z.object({
  completed: z.array(z.number().int().min(0).max(499)).max(500).optional(),
});

export const AnnouncementSchema = z.object({
  body: z.string().trim().min(1, { message: "Write something to announce." }).max(2000, { message: "Keep announcements under 2000 characters." }),
});
