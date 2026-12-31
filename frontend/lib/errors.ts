export class PlainError extends Error {}

export const TRY_AGAIN = "That didn’t work. Please try again.";

export function plainly(error: unknown, fallback = TRY_AGAIN): string {
  if (error instanceof PlainError) return error.message;
  console.error(error);
  return fallback;
}
