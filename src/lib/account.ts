import { supabase, configured } from './supabase';
import { createInitialDemoState, saveDemoState } from './demoStore';

export async function deleteOwnAccount(confirmUsername: string): Promise<void> {
  if (!configured) {
    saveDemoState(createInitialDemoState());
    return;
  }
  const { error } = await supabase.rpc('delete_own_account', { p_confirm: confirmUsername });
  if (error) throw new Error(error.message);
}
