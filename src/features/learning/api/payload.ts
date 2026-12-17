import type { z } from 'zod';

import { ApiError } from './client';

/**
 * Validate an untrusted LMS payload against its schema. A mismatch is a
 * response-contract failure, not a crash, so it maps to `invalid_response`.
 */
export const parsePayload = <S extends z.ZodType>(schema: S, payload: unknown): z.infer<S> => {
  const result = schema.safeParse(payload);
  if (!result.success) {
    throw new ApiError({
      status: null,
      code: 'invalid_response',
      message: 'The LMS response did not match the expected format.',
    });
  }
  return result.data;
};
