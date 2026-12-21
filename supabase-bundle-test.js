import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  'https://example.supabase.co',
  'test-key'
);

console.log(Boolean(supabase));
