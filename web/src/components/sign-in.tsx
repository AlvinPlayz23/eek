import { useEffect, useState } from "react";
import { Icon, Bell, Locked, Sparkle, Time } from "@/components/glaze/icon";
import { Button } from "@/components/glaze/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/glaze/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/glaze/ui/alert";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/glaze/ui/item";
import { Status } from "@/components/glaze/ui/status";
import { ThemeToggle } from "@/components/theme-toggle";
import { api, errorMessage, type DeviceStart } from "@/lib/api";

type Phase="idle"|"waiting"|"denied"|"expired"|"failed";
const FEATURES=[{icon:Bell,title:"Reminders that stay put",body:"Pause, resume or reschedule a series without re-explaining it."},{icon:Time,title:"Your timezone, not ours",body:"Every occurrence is shown in the zone it was created in."},{icon:Locked,title:"The same account as chat",body:"Sign-in goes through Clerk; this browser only gets a signed cookie."}];

export function SignIn({onSignedIn}:{onSignedIn:(email:string|null)=>void}) {
  const [phase,setPhase]=useState<Phase>("idle");const [device,setDevice]=useState<DeviceStart|null>(null);const [error,setError]=useState<string|null>(null);const [busy,setBusy]=useState(false);const [copied,setCopied]=useState(false);
  const start=async()=>{setBusy(true);setError(null);try{const result=await api.startSignIn();setDevice(result);setPhase("waiting");setCopied(false);}catch(reason){setError(errorMessage(reason));setPhase("failed");}finally{setBusy(false);}};
  useEffect(()=>{if(phase!=="waiting"||!device)return;let cancelled=false;let timer=0;let delay=Math.max(device.interval,5)*1000;const tick=async()=>{try{const result=await api.pollSignIn();if(cancelled)return;if(result.status==="linked"){onSignedIn(result.email);return;}if(result.status==="denied"){setPhase("denied");return;}if(result.status==="expired"){setPhase("expired");return;}if(result.status==="slow_down")delay+=5000;}catch(reason){if(cancelled)return;if(reason instanceof Error&&"status" in reason&&reason.status===401){setPhase("expired");return;}setError(errorMessage(reason));}timer=window.setTimeout(tick,delay);};timer=window.setTimeout(tick,delay);return()=>{cancelled=true;window.clearTimeout(timer);};},[device,onSignedIn,phase]);
  const copy=async()=>{if(!device)return;try{await navigator.clipboard.writeText(device.userCode);setCopied(true);window.setTimeout(()=>setCopied(false),2000);}catch{/* The code remains available to type. */}};
  const reset=()=>{setDevice(null);setError(null);setPhase("idle");};
  return <main className="mx-auto flex min-h-dvh w-full max-w-measure flex-col px-4 py-4 md:px-8 md:py-6">
    <header className="flex items-center justify-between"><a href="#/overview" className="inline-flex items-center gap-2 type-label"><Icon icon={Sparkle} size={16}/>Assistant</a><ThemeToggle/></header>
    <div className="grid flex-1 items-center gap-8 py-10 lg:grid-cols-2 lg:gap-12">
      <section className="flex flex-col gap-5"><h1 className="type-title">Your assistant, on the web.</h1><p className="max-w-measure-hint type-body text-text-2">Reminders, plan and linked channels in one place. Sign in with the same account your chat is already connected to.</p><ItemGroup>{FEATURES.map((feature)=><Item key={feature.title} className="px-0"><ItemMedia variant="icon"><Icon icon={feature.icon}/></ItemMedia><ItemContent><ItemTitle>{feature.title}</ItemTitle><ItemDescription>{feature.body}</ItemDescription></ItemContent></Item>)}</ItemGroup></section>
      <section className="w-full max-w-sm md:justify-self-end"><Card><CardHeader><CardTitle>{phase==="waiting"?"Approve the sign-in":phase==="denied"?"Sign-in cancelled":phase==="expired"?"That code expired":"Sign in"}</CardTitle><CardDescription>{phase==="waiting"?"Open the sign-in page, confirm the code, then come back to this tab.":phase==="denied"?"Nothing changed. Start again whenever you're ready.":phase==="expired"?"Codes are short-lived. Get a fresh one to continue.":"Approve this browser with a short code. You will finish on Clerk's page."}</CardDescription></CardHeader><CardContent className="flex flex-col gap-4">
        {(phase==="idle"||phase==="failed")&&<Button className="w-full" size="lg" pending={busy} onClick={()=>void start()}>Continue with Clerk</Button>}
        {phase==="waiting"&&device&&<><div className="flex items-center justify-between gap-3 rounded-pill border border-line-control bg-paper px-4 py-2"><span className="data type-heading-sm">{device.userCode}</span><Button variant="secondary" size="sm" onClick={()=>void copy()}>{copied?"Copied":"Copy code"}</Button></div><Button variant="secondary" className="w-full" size="lg" render={<a href={device.verificationUriComplete} target="_blank" rel="noreferrer"/>}>Open sign-in page</Button><Status status="running">Waiting for approval</Status><Button variant="ghost" size="sm" className="self-start" onClick={reset}>Use a different account</Button></>}
        {(phase==="denied"||phase==="expired")&&<Button variant="secondary" className="w-full" size="lg" pending={busy} onClick={()=>void start()}>Try again</Button>}
        {error&&<Alert status="fail"><AlertTitle>Sign-in issue</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      </CardContent></Card><p className="mt-3 text-center type-caption text-text-2">Signed in with Clerk. This browser gets its own session cookie.</p></section>
    </div>
  </main>;
}
