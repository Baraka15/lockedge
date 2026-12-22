import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { enablePhone } from "@/lib/phone/register";
import { registerPhone, removePhones } from "@/lib/phone/settings.functions";

const messages = {
  "not-configured":
    "Phone push is not configured. Update the Firebase connection and select Include web push.",
  unsupported:
    "This browser cannot receive web push. On iPhone, add this app to your Home Screen first (iOS 16.4 or later), then open it there.",
  "open-in-new-tab":
    "Open the app in its own tab or use the published app to enable phone notifications.",
  denied:
    "Notifications were not allowed. Enable them in your browser’s site settings and try again.",
};
export function PhoneAlerts() {
  const [value, setValue] = useState(false);
  const [min, setMin] = useState(3);
  const [message, setMessage] = useState("");
  const register = useServerFn(registerPhone);
  const remove = useServerFn(removePhones);
  const cache = useQueryClient();
  const status = useQuery({
    queryKey: ["phone-devices"],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("phone_alert_devices")
        .select("enabled,value_enabled,min_value_edge,last_error");
      if (error) throw new Error("Phone alerts await activation on this deployment.");
      return data as {
        enabled: boolean;
        value_enabled: boolean;
        min_value_edge: number;
        last_error: string | null;
      }[];
    },
    retry: false,
  });
  useEffect(() => {
    const d = status.data?.find((d) => d.enabled);
    if (d) {
      setValue(d.value_enabled);
      setMin(Number(d.min_value_edge));
    }
  }, [status.data]);
  const save = useMutation({
    mutationFn: async () => {
      const result = await enablePhone();
      if (result.status !== "registered") {
        setMessage(messages[result.status]);
        return;
      }
      await register({ data: { token: result.token, valueEnabled: value, minValueEdge: min } });
      setMessage(
        "Phone registered. Alerts can appear in your notification bar; delivery depends on your phone and network settings.",
      );
    },
    onSuccess: () => void cache.invalidateQueries({ queryKey: ["phone-devices"] }),
    onError: (e) =>
      setMessage(e instanceof Error ? e.message : "Phone registration failed. Please retry."),
  });
  const disable = useMutation({
    mutationFn: () => remove(),
    onSuccess: () => {
      setMessage("Phone alerts disabled for all your registered devices.");
      void cache.invalidateQueries({ queryKey: ["phone-devices"] });
    },
    onError: () => setMessage("Could not disable phone alerts. Please retry."),
  });
  return (
    <section
      className="space-y-4 rounded-lg border border-border bg-card p-5"
      aria-label="Phone notifications"
    >
      <h2 className="text-lg font-semibold">Phone notifications</h2>
      <p className="text-sm text-muted-foreground">
        Android: use your browser menu → Install app or Add to Home Screen. iPhone: Safari → Share →
        Add to Home Screen, then open that icon. Allow notifications after signing in. Keep Telegram
        as a backup.
      </p>
      <p className="text-xs text-muted-foreground">
        {status.error
          ? "Phone-alert storage is not activated on this deployment yet."
          : status.data?.some((d) => d.enabled)
            ? "Phone alerts enabled on your account."
            : "No phone registered yet."}
      </p>
      <label className="flex items-center gap-3 text-sm">
        <Switch checked={value} onCheckedChange={setValue} /> Also notify me about value bets — not
        sure bets
      </label>
      <p className="text-xs text-muted-foreground">
        Value bets can lose your full stake. Market probability is an estimate, not a guarantee.
      </p>
      <div className="space-y-1">
        <Label htmlFor="phone-value-edge">Minimum value edge (%)</Label>
        <Input
          id="phone-value-edge"
          type="number"
          min={2}
          max={20}
          step={0.5}
          value={min}
          onChange={(e) => setMin(Number(e.target.value))}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={save.isPending || !Number.isFinite(min) || min < 2 || min > 20}
          onClick={() => save.mutate()}
        >
          {save.isPending ? "Registering…" : "Enable / update phone alerts"}
        </Button>
        <Button variant="outline" disabled={disable.isPending} onClick={() => disable.mutate()}>
          Disable all my phone alerts
        </Button>
      </div>
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      {status.data?.some((d) => d.last_error) && (
        <p role="alert" className="text-sm text-destructive">
          A recent phone alert could not be delivered. Re-register this phone.
        </p>
      )}
    </section>
  );
}
