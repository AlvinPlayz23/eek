import { useCallback, useEffect, useState } from "react";
import { Icon, Add, Bell, Edit, Pause, Play, Close } from "@/components/glaze/icon";
import { Button } from "@/components/glaze/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/glaze/ui/alert";
import { Badge } from "@/components/glaze/ui/badge";
import { Dialog, DialogAction, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/glaze/ui/dialog";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/glaze/ui/empty-state";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/glaze/ui/item";
import { Progress, ProgressLabel, ProgressValue } from "@/components/glaze/ui/progress";
import { Skeleton } from "@/components/glaze/ui/skeleton";
import { Tabs, TabsCount, TabsList, TabsTrigger } from "@/components/glaze/ui/tabs";
import { ReminderDialog } from "@/components/reminder-dialog";
import { api, errorMessage, type Reminder, type RemindersResponse, type SettingsResponse } from "@/lib/api";
import { platformName, shortDate, shortTime } from "@/lib/format";

const TABS = ["upcoming", "paused", "past"] as const;
type Tab = (typeof TABS)[number];
const EMPTY: Record<Tab, {title:string;body:string}> = {
  upcoming: {title:"Nothing coming up",body:"One-offs and repeating series you create show up here."},
  paused: {title:"No paused reminders",body:"Pause a reminder to keep it without delivering it."},
  past: {title:"Nothing in the past yet",body:"Sent, canceled and failed reminders collect here."},
};

export function RemindersPage({openNew,onNewHandled}:{openNew:boolean;onNewHandled:()=>void}) {
  const [tab,setTab]=useState<Tab>("upcoming");
  const [data,setData]=useState<RemindersResponse|null>(null);
  const [config,setConfig]=useState<SettingsResponse|null>(null);
  const [error,setError]=useState<string|null>(null);
  const [loading,setLoading]=useState(true);
  const [dialogOpen,setDialogOpen]=useState(false);
  const [editing,setEditing]=useState<Reminder|null>(null);
  const [cancelTarget,setCancelTarget]=useState<Reminder|null>(null);
  const [busy,setBusy]=useState<string|null>(null);
  const load=useCallback(async(which:Tab)=>{setLoading(true);try{const [list,settings]=await Promise.all([api.reminders(which),api.settings()]);setData(list);setConfig(settings);setError(null);}catch(reason){setError(errorMessage(reason));}finally{setLoading(false);}},[]);
  useEffect(()=>{void load(tab);},[load,tab]);
  useEffect(()=>{if(openNew){setEditing(null);setDialogOpen(true);onNewHandled();}},[openNew,onNewHandled]);
  const action=async(reminder:Reminder,kind:"pause"|"resume")=>{setBusy(`${reminder.id}:${kind}`);try{await (kind==="pause"?api.pauseReminder(reminder.id):api.resumeReminder(reminder.id));await load(tab);}catch(reason){setError(errorMessage(reason));}finally{setBusy(null);}};
  const cancel=async()=>{if(!cancelTarget)return;setBusy(`${cancelTarget.id}:cancel`);try{await api.cancelReminder(cancelTarget.id);setCancelTarget(null);await load(tab);}catch(reason){setError(errorMessage(reason));}finally{setBusy(null);}};
  const counts=data?.counts??{upcoming:0,paused:0,past:0};
  return <div className="flex flex-col gap-6">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="type-title">Reminders</h1><p className="mt-2 max-w-measure-hint type-body-sm text-text-2">One-offs and repeating series, shown in the timezone they were created in.</p></div><Button onClick={()=>{setEditing(null);setDialogOpen(true);}}><Icon icon={Add}/>New reminder</Button></header>
    {error&&<Alert status="fail"><AlertTitle>Could not update reminders</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
    <div className="flex flex-wrap items-center justify-between gap-3"><Tabs value={tab} onValueChange={(value)=>setTab(value as Tab)}><TabsList>{TABS.map((key)=><TabsTrigger key={key} value={key}>{key[0]!.toUpperCase()+key.slice(1)}<TabsCount>{counts[key]}</TabsCount></TabsTrigger>)}</TabsList></Tabs><p className="type-caption text-text-2">{data?.quota.used??0}/{data?.quota.limit??50} active</p></div>
    <Progress mode="meter" className="max-w-sm" value={data?.quota.used??0} max={data?.quota.limit??50}><ProgressLabel>Active reminders</ProgressLabel><ProgressValue>{(_,value)=>`${value}/${data?.quota.limit??50}`}</ProgressValue></Progress>
    <div className="shell"><div className="panel p-0">
      {loading&&!data?<div className="flex flex-col gap-3 p-4"><Skeleton className="h-12"/><Skeleton className="h-12"/><Skeleton className="h-12"/></div>:data?.reminders.length?<ItemGroup variant="plain">{data.reminders.map((reminder)=>{
        const at=tab==="past"?(reminder.lastSentAt??reminder.dueAt):reminder.dueAt;
        return <Item key={reminder.id} className="flex-wrap py-3">
          <ItemMedia variant="icon"><Icon icon={Bell}/></ItemMedia>
          <ItemContent><ItemTitle>{reminder.text}</ItemTitle><ItemDescription>{shortDate(at,reminder.timezone)} · {reminder.lastSentAt&&tab==="past"?shortTime(reminder.lastSentAt,reminder.timezone):shortTime(reminder.dueAt,reminder.timezone)} · {platformName(reminder.platform)}{reminder.repeat?` · ${reminder.repeat}`:""}{!config?.timezone||reminder.timezone!==config.timezone?` · ${reminder.timezone}`:""}</ItemDescription></ItemContent>
          {reminder.status!=="pending"&&<Badge variant={reminder.status==="failed"?"fail":"neutral"}>{reminder.status==="paused"?"Paused":reminder.status==="sent"?"Sent":reminder.status==="canceled"?"Canceled":"Failed"}</Badge>}
          {tab!=="past"&&<ItemActions><Button size="icon-sm" variant="ghost" aria-label="Edit reminder" onClick={()=>{setEditing(reminder);setDialogOpen(true);}}><Icon icon={Edit}/></Button><Button size="icon-sm" variant="ghost" aria-label={reminder.status==="paused"?"Resume reminder":"Pause reminder"} pending={busy===`${reminder.id}:${reminder.status==="paused"?"resume":"pause"}`} onClick={()=>void action(reminder,reminder.status==="paused"?"resume":"pause")}><Icon icon={reminder.status==="paused"?Play:Pause}/></Button><Button size="icon-sm" variant="ghost" aria-label="Cancel reminder" onClick={()=>setCancelTarget(reminder)}><Icon icon={Close}/></Button></ItemActions>}
        </Item>})}</ItemGroup>:<Empty><EmptyHeader><EmptyTitle icon={Bell}>{EMPTY[tab].title}</EmptyTitle><EmptyDescription>{EMPTY[tab].body}</EmptyDescription></EmptyHeader>{tab==="upcoming"&&<EmptyContent><Button size="sm" onClick={()=>setDialogOpen(true)}><Icon icon={Add}/>New reminder</Button></EmptyContent>}</Empty>}
    </div></div>
    <ReminderDialog open={dialogOpen} onOpenChange={(open)=>{setDialogOpen(open);if(!open)setEditing(null);}} editing={editing} channels={config?.channels??[]} timezone={config?.timezone??null} onSaved={()=>{const next=editing?.status==="paused"?"paused":"upcoming";setDialogOpen(false);setEditing(null);if(next===tab)void load(next);else setTab(next);}}/>
    <Dialog open={cancelTarget!==null} onOpenChange={(open)=>{if(!open)setCancelTarget(null);}} role="alertdialog"><DialogContent><DialogHeader><DialogTitle>Cancel this reminder?</DialogTitle><DialogDescription>“{cancelTarget?.text}” will stop for good and move to Past. This cannot be undone.</DialogDescription></DialogHeader><DialogBody/><DialogFooter><DialogClose>Keep it</DialogClose><DialogAction variant="destructive" pending={busy===`${cancelTarget?.id}:cancel`} onAction={cancel}>Cancel reminder</DialogAction></DialogFooter></DialogContent></Dialog>
  </div>;
}
