import { createClient } from '@supabase/supabase-js';

const url = 'https://example.supabase.co';
const key = 'test-key';

const supabase = createClient(url, key);

console.log(Boolean(supabase));
