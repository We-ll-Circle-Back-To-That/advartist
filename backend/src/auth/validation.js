import { z } from 'zod';

// .strict() rejects any field we did not list, so nobody can sneak in extra
// fields such as "status" or "role: admin".
export const registerSchema = z
  .object({
    email: z.string().trim().toLowerCase().max(254).email('Enter a valid email address'),
    password: z
      .string()
      .min(10, 'Password must be at least 10 characters')
      .max(128, 'Password must be at most 128 characters'),
    role: z.enum(['artist', 'organiser'], {
      errorMap: () => ({ message: 'Role must be artist or organiser' }),
    }),
    over18: z.literal(true, {
      errorMap: () => ({ message: 'You must confirm you are 18 or over' }),
    }),
    acceptedTerms: z.literal(true, {
      errorMap: () => ({ message: 'You must accept the terms' }),
    }),
  })
  .strict();

export const verifyEmailSchema = z.object({ token: z.string().min(20).max(200) }).strict();

// Turns validation errors into a short list for the client.
export function formatIssues(error) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}
