/** JSON column / metadata shape (matches Postgres `json` / `jsonb`). */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]
