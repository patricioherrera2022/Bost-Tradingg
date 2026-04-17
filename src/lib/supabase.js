import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://prdhuidatojyynzrnzwv.supabase.co';
const supabaseAnonKey = 'sb_publishable_ULUyDiomdSTtBe1xOlLeCA_0vK2KHyh';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
