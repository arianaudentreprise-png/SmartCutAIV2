import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.warn("Supabase credentials missing. Database operations will fail until SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set in settings.");
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseKey || 'placeholder-key'
);

export interface JobRecord {
  id: string;
  status: string;
  progress: number;
  result_path?: string;
  error_message?: string;
}

export async function createJob(id: string) {
  const { error } = await supabase
    .from('jobs')
    .insert([{ id, status: 'analyzing', progress: 0 }]);
  
  if (error) {
    console.error('Error creating job in Supabase:', error);
    throw error;
  }
}

export async function updateJob(id: string, updates: Partial<JobRecord>) {
  const { error } = await supabase
    .from('jobs')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id);

  if (error) {
    console.error('Error updating job in Supabase:', error);
  }
}

export async function getJob(id: string): Promise<JobRecord | undefined> {
  const { data, error } = await supabase
    .from('jobs')
    .select('id, status, progress, result_path, error_message')
    .eq('id', id)
    .single();

  if (error) {
    if (error.code !== 'PGRST116') { // Not found
      console.error('Error fetching job from Supabase:', error);
    }
    return undefined;
  }

  return data as JobRecord;
}
