import { z } from "zod";

// A banner link is either a page on this site or an https address
const link = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || /^\/(?![\/\\])/.test(v) || /^https:\/\//i.test(v), {
    message: "The banner link must start with / or https://",
  });

const ids = (max: number) => z.array(z.string()).max(max, { message: `Choose at most ${max} courses.` });

export const HomeSettingsSchema = z.object({
  banner: z
    .object({ enabled: z.boolean(), text: z.string().trim().max(160), link })
    .refine((b) => !b.enabled || b.text !== "", { message: "Write the banner text before turning it on." }),
  featuredCourseIds: ids(6),
  paths: z.object({ newToAi: ids(8), developer: ids(8), dataMl: ids(8) }),
});
