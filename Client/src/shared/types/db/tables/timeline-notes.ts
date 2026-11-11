export type TimelineNoteRow = {
  content: string
  created_at: string | null
  created_by: string
  event_id: string
  id: string
  is_private: boolean | null
  updated_at: string | null
}

export type TimelineNoteInsert = {
  content: string
  created_at?: string | null
  created_by: string
  event_id: string
  id?: string
  is_private?: boolean | null
  updated_at?: string | null
}

export type TimelineNoteUpdate = {
  content?: string
  created_at?: string | null
  created_by?: string
  event_id?: string
  id?: string
  is_private?: boolean | null
  updated_at?: string | null
}
