import { useEffect, useState } from "react";
import { Icon, ArrowUpRight, Check } from "@/components/glaze/icon";
import { Button } from "@/components/glaze/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/glaze/ui/card";
import { Badge } from "@/components/glaze/ui/badge";
import { Skeleton } from "@/components/glaze/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/glaze/ui/alert";
import { api, errorMessage, type Billing } from "@/lib/api";

const FEATURES = {
  Free: ["Reminders, channels and settings", "Up to 50 active reminders", "Pause, edit and reschedule any series"],
  Pro: ["Everything in Free", "Chat with the assistant on the web, Telegram or iMessage", "Web browsing and a cloud computer"],
};

export function BillingPage() {
  const [billing, setBilling] = useState<Billing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    api.billing().then((result) => { if (alive) { setBilling(result); setError(null); } })
      .catch((reason) => { if (alive) setError(errorMessage(reason)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);
  const pro = billing?.pro ?? null;
  return <div className="flex flex-col gap-6">
    <header className="flex flex-col gap-2"><h1 className="type-title">Billing</h1><p className="max-w-measure-hint type-body-sm text-text-2">Your plan, your reminder quota, and where to change either. Payment and invoices live in the Clerk billing portal.</p></header>
    {error && <Alert status="fail"><AlertTitle>Billing could not load</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
    <Card>
      <CardHeader><CardTitle>Current plan</CardTitle><CardDescription>Plan changes, receipts and cancellation are handled by Clerk Billing.</CardDescription></CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-4">
        {loading ? <Skeleton className="h-(--control) w-24" /> : <p className="type-heading">{pro === null ? "Unavailable" : pro ? "Pro" : "Free"}</p>}
        {billing?.portalUrl && <Button render={<a href={billing.portalUrl} target="_blank" rel="noreferrer" />}>Open billing portal <Icon icon={ArrowUpRight} /></Button>}
      </CardContent>
    </Card>
    <div className="grid gap-4 lg:grid-cols-2">
      {(["Free", "Pro"] as const).map((plan) => <Card key={plan}>
        <CardHeader><CardTitle>{plan}</CardTitle>{((plan === "Pro" && pro) || (plan === "Free" && pro === false)) && <Badge variant="neutral">Current</Badge>}</CardHeader>
        <CardContent className="flex flex-col gap-3">
          <CardDescription>{plan === "Free" ? "The web dashboard, without chat." : "Chat with your assistant, from any linked channel."}</CardDescription>
          <ul className="flex flex-col gap-2">{FEATURES[plan].map((feature) => <li key={feature} className="flex items-start gap-2 type-body-sm text-text-2"><Icon icon={Check} />{feature}</li>)}</ul>
          {plan === "Pro" && billing?.portalUrl && <Button className="mt-2" variant={pro ? "secondary" : "primary"} render={<a href={billing.portalUrl} target="_blank" rel="noreferrer" />}>{pro ? "Manage plan" : "Upgrade to Pro"}<Icon icon={ArrowUpRight} /></Button>}
        </CardContent>
      </Card>)}
    </div>
    <p className="type-caption text-text-2">The assistant checks your plan when you message it, so a change can take a moment to apply in chat.</p>
  </div>;
}
