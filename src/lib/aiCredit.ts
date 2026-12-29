import { supabase } from "@/integrations/supabase/client";

/** Counts one AI generation against the organisation's monthly allowance. Throws a friendly error when the allowance is used up. */
export async function consumeAiCredit(kind = "generation"): Promise<void> {
  const { data, error } = await (supabase as any).rpc("consume_ai_credit", { p_kind: kind });
  if (error) throw new Error(error.message);
  if (data && data.ok === false) {
    throw new Error(`Your organisation has used all ${data.limit} AI generations for this month. Please contact the platform team to raise the limit.`);
  }
}
