import { useEffect, useState } from "react";
import { Icon, Add, Bell, ChevronRight, Send, Sparkle, Time } from "@/components/glaze/icon";
import { Button } from "@/components/glaze/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/glaze/ui/card";
import { Badge } from "@/components/glaze/ui/badge";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/glaze/ui/item";
import { Progress, ProgressLabel, ProgressValue } from "@/components/glaze/ui/progress";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle, EmptyContent } from "@/components/glaze/ui/empty-state";
import { Skeleton } from "@/components/glaze/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/glaze/ui/alert";
import { api, errorMessage, type Billing, type Overview } from "@/lib/api";
import { linkedOn, localNowLabel, maskHandle, platformName, relativeTime, shortDate, shortTime } from "@/lib/format";

export function OverviewPage({ onNewReminder }: { onNewReminder: () => void }) {
  const [data, setData] = useState<Overview | null>(null);
  const [billing, setBilling] = useState<Billing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let alive = true;
    Promise.all([api.overview(), api.billing().catch(() => null)]).then(([overview, plan]) => {
      if (alive) { setData(overview); setBilling(plan); setError(null); }
    }).catch((reason) => { if (alive) setError(errorMessage(reason)); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);
  useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 30_000); return () => window.clearInterval(timer); }, []);
  const next = data?.reminders[0];
  return <div className="flex flex-col gap-5">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="type-title">Overview</h1><p className="mt-2 type-body-sm text-text-2">{localNowLabel(data?.timezone, now)}</p></div><Button onClick={onNewReminder}><Icon icon={Add} />New reminder</Button></header>
    {error && <Alert status="fail"><AlertTitle>Overview could not load</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
    {loading && !data && <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-48"/><Skeleton className="h-48"/></div>}
    {data && <>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card><CardHeader><CardTitle>Next reminder</CardTitle>{next && <Badge variant="outline">{platformName(next.platform)}</Badge>}</CardHeader><CardContent className="flex flex-col gap-3">
          {next ? <><p className="type-heading">{shortTime(next.dueAt, next.timezone)}</p><p className="type-caption text-text-2">{shortDate(next.dueAt, next.timezone)}{next.timezone !== data.timezone ? ` · ${next.timezone}` : ""}</p><p className="type-body">{next.text}</p>{next.repeat && <Badge variant="neutral">{next.repeat}</Badge>}</> : <><p className="type-body">Nothing scheduled.</p><CardDescription>Create one here, or ask the assistant in chat.</CardDescription><Button variant="secondary" size="sm" onClick={onNewReminder}><Icon icon={Add} />Create the first one</Button></>}
          <a href="#/reminders" className="inline-flex items-center gap-1 type-label-sm text-text-2 focus-visible:focus-ring">View all reminders <Icon icon={ChevronRight} size={12}/></a>
        </CardContent></Card>
        <Card><CardHeader><CardTitle>Plan</CardTitle><Badge variant={data.pro ? "ok" : "neutral"}>{data.pro === null ? "Unavailable" : data.pro ? "Pro" : "Free"}</Badge></CardHeader><CardContent className="flex flex-col gap-4"><p className="type-heading">{data.pro === null ? "Unavailable" : data.pro ? "Pro" : "Free"}</p><CardDescription>{data.pro ? "Chat, reminders and your linked channels are unlocked." : "The dashboard is yours. Chatting with the assistant needs Pro."}</CardDescription><Progress mode="meter" value={data.quota.used} max={data.quota.limit}><ProgressLabel>Active reminders</ProgressLabel><ProgressValue>{(_, value) => `${value}/${data.quota.limit}`}</ProgressValue></Progress><div className="flex flex-wrap gap-2">{billing?.portalUrl && <Button size="sm" variant={data.pro ? "secondary" : "primary"} render={<a href={billing.portalUrl} target="_blank" rel="noreferrer"/>}>{data.pro ? "Manage plan" : "Upgrade to Pro"}</Button>}<Button size="sm" variant="secondary" render={<a href="#/billing"/>}>Billing details</Button></div></CardContent></Card>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card><CardHeader><CardTitle>Linked channels</CardTitle><CardAction><a href="#/settings" className="type-label-sm text-text-2">Manage</a></CardAction></CardHeader><CardContent flush><ItemGroup variant="plain">{data.channels.length ? data.channels.map((channel) => <Item key={channel.id}><ItemMedia variant="icon"><Icon icon={channel.platform === "telegram" ? Send : Sparkle}/></ItemMedia><ItemContent><ItemTitle>{platformName(channel.platform)}</ItemTitle><ItemDescription>{maskHandle(channel.handle, channel.platform)} · linked {linkedOn(channel.linkedAt)}</ItemDescription></ItemContent><Badge variant={channel.ready ? "ok" : "neutral"}>{channel.ready ? "Ready" : "Message first"}</Badge></Item>) : <Item><ItemContent><ItemDescription>No channel linked yet. Start a chat here, or message the assistant on Telegram.</ItemDescription></ItemContent></Item>}</ItemGroup></CardContent></Card>
        <Card><CardHeader><CardTitle>Reminders</CardTitle></CardHeader><CardContent className="grid grid-cols-3 gap-3">{[{label:"Upcoming",value:data.counts.upcoming},{label:"Paused",value:data.counts.paused},{label:"Past",value:data.counts.past}].map((stat)=><div key={stat.label}><p className="type-heading">{stat.value}</p><p className="type-caption text-text-2">{stat.label}</p></div>)}</CardContent><CardContent><p className="type-label">Timezone</p><p className="mt-1 type-body-sm">{data.timezone ?? "Not set"}</p><CardDescription className="mt-1">New reminders use this zone. Existing ones keep theirs.</CardDescription></CardContent></Card>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card><CardHeader><CardTitle>Coming up</CardTitle><CardAction><a href="#/reminders" className="type-label-sm text-text-2">All</a></CardAction></CardHeader><CardContent flush>{data.reminders.length ? <ItemGroup variant="plain">{data.reminders.map((r)=><Item key={r.id}><ItemMedia variant="icon"><Icon icon={Time}/></ItemMedia><ItemContent><ItemTitle>{r.text}</ItemTitle><ItemDescription>{shortDate(r.dueAt,r.timezone)} · {shortTime(r.dueAt,r.timezone)}{r.repeat ? ` · ${r.repeat}` : ""}</ItemDescription></ItemContent></Item>)}</ItemGroup> : <Empty variant="plain" size="sm"><EmptyHeader><EmptyTitle icon={Bell}>No reminders scheduled</EmptyTitle><EmptyDescription>Ask the assistant, or add one here.</EmptyDescription></EmptyHeader><EmptyContent><Button size="sm" onClick={onNewReminder}><Icon icon={Add}/>New reminder</Button></EmptyContent></Empty>}</CardContent></Card>
        <Card><CardHeader><CardTitle>Recent activity</CardTitle></CardHeader><CardContent flush>{data.activity.length ? <ItemGroup variant="plain">{data.activity.map((item)=><Item key={`${item.kind}-${item.id}`}><ItemMedia variant="icon"><Icon icon={item.kind === "reminder" ? Bell : Sparkle}/></ItemMedia><ItemContent><ItemTitle>{item.title}</ItemTitle><ItemDescription>{platformName(item.platform)} · {relativeTime(item.at)}</ItemDescription></ItemContent></Item>)}</ItemGroup> : <Empty variant="plain" size="sm"><EmptyHeader><EmptyTitle icon={Sparkle}>Nothing yet</EmptyTitle><EmptyDescription>Messages and delivered reminders show up here.</EmptyDescription></EmptyHeader></Empty>}</CardContent></Card>
      </div>
    </>}
  </div>;
}
