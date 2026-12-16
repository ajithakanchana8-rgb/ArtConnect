import { createClient } from '@supabase/supabase-js'

// These values come from the .env file (see .env.example).
// The "anon" key is designed to be public; your data is protected by the
// Row Level Security rules in supabase/schema.sql.
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const isConfigured = Boolean(url && key)
export const supabase = isConfigured ? createClient(url, key) : null
supabase.auth.getSession().then(({ data, error }) => {
  console.log('Supabase connection:', {
    connected: !error,
    session: data?.session
  })
})
