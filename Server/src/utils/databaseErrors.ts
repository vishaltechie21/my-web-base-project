/** Database errors, in words the person at the screen can act on. */

import { ServiceError } from './serviceHelpers.js';

export interface DatabaseError {
  code?: string;
  message: string;
}

/** A table, column or function that does not exist yet. */
const NOT_SET_UP = new Set(['PGRST200', 'PGRST202', 'PGRST204', 'PGRST205', '42703', '42883', '42P01']);

/** `migration`: the file to run when the database has not been updated yet. */
export function toServiceError(error: DatabaseError, migration: string): unknown {
  // Raised by our own functions, worded for whoever is using the screen.
  if (error.code === 'P0001') return new ServiceError(error.message, 409);
  if (NOT_SET_UP.has(error.code ?? '')) {
    return new ServiceError(`This needs a database update first: run ${migration} in Supabase.`, 503);
  }
  if (error.code === '22P02' || error.code === '23514') {
    return new ServiceError('One of the values is not valid', 400);
  }
  return error;
}
