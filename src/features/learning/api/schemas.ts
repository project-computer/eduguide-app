/**
 * Zod schemas for the LMS payloads.
 *
 * Everything that crosses the network boundary is validated here before it is
 * mapped into the domain types in `types.ts`. The fixtures in `__fixtures__`
 * are synthetic and exist to keep these schemas honest.
 */

import { z } from 'zod';

export const userPayloadSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  email: z.string().min(1),
  role: z.string().min(1).optional(),
});

/** `expiresAt` is unix seconds on login and an RFC3339 string on register. */
export const expiresAtPayloadSchema = z.union([
  z.number().int().positive(),
  z.string().min(1).refine((value) => !Number.isNaN(Date.parse(value)), 'Expected a timestamp'),
]);

export const signInPayloadSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().optional(),
  expiresAt: expiresAtPayloadSchema,
  user: userPayloadSchema,
});

export const coursePayloadSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().nullable().optional(),
  image_url: z.string().nullable().optional(),
});

export const coursesPayloadSchema = z.object({
  courses: z.array(coursePayloadSchema),
  next_cursor: z.string().min(1).nullable().optional(),
});

export const modulePayloadSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  position: z.number().int().nonnegative(),
});

export const coursePayloadSchemaWithModules = z.object({
  course: coursePayloadSchema,
  modules: z.array(modulePayloadSchema),
});

export const lessonSummaryPayloadSchema = z.object({
  id: z.string().min(1),
  module_id: z.string().min(1),
  course_id: z.string().min(1),
  title: z.string().min(1),
  position: z.number().int().nonnegative(),
});

export const lessonsPayloadSchema = z.object({
  lessons: z.array(lessonSummaryPayloadSchema),
});

export const lessonPayloadSchema = z.object({
  id: z.string().min(1),
  module_id: z.string().min(1),
  course_id: z.string().min(1),
  title: z.string().min(1),
  position: z.number().int().nonnegative(),
  body: z.string().nullable().optional(),
});

export const lessonPayloadEnvelopeSchema = z.object({
  lesson: lessonPayloadSchema,
});

export const materialPayloadSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  kind: z.enum(['document', 'video', 'link', 'text']),
  url: z.string().nullable().optional(),
  text: z.string().nullable().optional(),
});

export const materialsPayloadSchema = z.object({
  materials: z.array(materialPayloadSchema),
});

/** Error body the LMS is expected to return for HTTP failures. */
export const apiErrorPayloadSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
  }),
});

/** Shape persisted in secure storage between app launches. */
export const sessionSchema = z.object({
  token: z.string().min(1),
  user: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    email: z.string().min(1),
    role: z.string().min(1).optional(),
  }),
  expiresAt: z.string().min(1),
});

export type UserPayload = z.infer<typeof userPayloadSchema>;
export type SignInPayload = z.infer<typeof signInPayloadSchema>;
export type CoursePayload = z.infer<typeof coursePayloadSchema>;
export type CoursesPayload = z.infer<typeof coursesPayloadSchema>;
export type ModulePayload = z.infer<typeof modulePayloadSchema>;
export type CoursePayloadWithModules = z.infer<typeof coursePayloadSchemaWithModules>;
export type LessonSummaryPayload = z.infer<typeof lessonSummaryPayloadSchema>;
export type LessonsPayload = z.infer<typeof lessonsPayloadSchema>;
export type LessonPayload = z.infer<typeof lessonPayloadSchema>;
export type MaterialPayload = z.infer<typeof materialPayloadSchema>;
export type MaterialsPayload = z.infer<typeof materialsPayloadSchema>;
export type ApiErrorPayload = z.infer<typeof apiErrorPayloadSchema>;
