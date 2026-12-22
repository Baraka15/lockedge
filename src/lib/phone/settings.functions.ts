import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export const registerPhone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        token: z.string().min(20).max(4096),
        valueEnabled: z.boolean(),
        minValueEdge: z.number().finite().min(2).max(20),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Atomically refuse ownership reassignment, including concurrent registrations.
    const { data: accepted, error } = await (supabaseAdmin as any).rpc("register_phone_device", {
      device_token: data.token,
      owner_id: context.userId,
      value_opt_in: data.valueEnabled,
      minimum_edge: data.minValueEdge,
    });
    if (error)
      throw new Error(
        "Phone alerts are not ready on this deployment. Apply the phone-alert schema first.",
      );
    if (!accepted)
      throw new Error(
        "This phone belongs to another account. Disable phone alerts on that account before registering it here.",
      );
    return { ok: true };
  });
export const removePhones = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await (context.supabase as any)
      .from("phone_alert_devices")
      .delete()
      .eq("user_id", context.userId);
    if (error) throw new Error("Could not disable phone alerts. Please retry.");
    return { ok: true };
  });
