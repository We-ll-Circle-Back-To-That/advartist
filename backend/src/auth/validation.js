import { z } from 'zod';

// .strict() rejects any field we did not list, so nobody can sneak in extra
// fields such as "status" or "role: admin".
export const registerSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .email({ error: 'Enter a valid email address' }),
    password: z
      .string()
      .min(10, { error: 'Password must be at least 10 characters' })
      .max(128, { error: 'Password must be at most 128 characters' }),
    role: z.enum(['artist', 'organiser'], {
      error: 'Role must be artist or organiser',
    }),
    over18: z.literal(true, { error: 'You must confirm you are 18 or over' }),
    acceptedTerms: z.literal(true, { error: 'You must accept the terms' }),
  })
  .strict();

export const verifyEmailSchema = z
  .object({ token: z.string().min(20).max(200) })
  .strict();

// Turns validation errors into a short list for the client.
export function formatIssues(error) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().min(3).max(254),
    password: z.string().min(1).max(128),
  })
  .strict();
