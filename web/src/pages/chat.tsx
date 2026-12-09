import { useCallback, useEffect, useRef, useState } from "react";
import { Icon, Sparkle, ArrowDown } from "@/components/glaze/icon";
import { PromptInput, type PromptInputHandle } from "@/components/glaze/ai/prompt-input";
import { Message, MessageContent, MessageBubble, MessageBubbleContent, MessageDivider } from "@/components/glaze/ai/message";
import { Conversation, ConversationViewport, ConversationContent } from "@/components/glaze/ai/conversation";
import { Button } from "@/components/glaze/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/glaze/ui/card";
import { Skeleton } from "@/components/glaze/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/glaze/ui/alert";
import { api, ApiError, errorMessage, type ChatBootstrap, type ChatMessage } from "@/lib/api";

const POLL_MS = 2000;
const PAGE_SIZE = 50;
const SUGGESTIONS = ["Remind me to stretch in 30 minutes", "What's on my calendar this week?", "Draft a reply to my latest email"];
const dayKey = (iso: string) => new Date(iso).toDateString();
const dayLabel = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
const mergeMessages = (current: ChatMessage[], incoming: ChatMessage[]) => {
  const known = new Set(current.map((message) => message.id));
  return [...current, ...incoming.filter((message) => !known.has(message.id))].sort((a, b) => a.seq - b.seq);
};

export function ChatPage() {
  const [bootstrap, setBootstrap] = useState<ChatBootstrap | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState<Array<{clientId:string;text:string}>>([]);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const cursor = useRef(0);
  const prompt = useRef<PromptInputHandle>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  const load = useCallback(async () => {
    try {
      const boot = await api.chatBootstrap();
      setBootstrap(boot);
      if (boot.pro !== true) return;
      const history = await api.chatHistory();
      setMessages(history.messages);
      setHasOlder(history.messages.length === PAGE_SIZE);
      cursor.current = history.messages.at(-1)?.seq ?? 0;
      const sync = await api.chatSync(cursor.current);
      setMessages((current) => mergeMessages(current, sync.messages));
      cursor.current = Math.max(cursor.current, sync.latest);
      setWorking(sync.working);
    } catch (reason) { setBootError(errorMessage(reason)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (bootstrap?.pro !== true) return;
    let cancelled = false;
    let timer = 0;
    const poll = async () => {
      if (!document.hidden) {
        try {
          const result = await api.chatSync(cursor.current);
          if (cancelled) return;
          setMessages((current) => mergeMessages(current, result.messages));
          if (result.messages.length) cursor.current = Math.max(cursor.current, result.latest);
          const delivered = new Set(result.messages.flatMap((message) => message.clientId ? [message.clientId] : []));
          setPending((items) => items.filter((item) => !delivered.has(item.clientId)));
          setWorking(result.working);
        } catch (reason) {
          if (reason instanceof ApiError && reason.status === 401) { setBootError("Your session expired. Refresh to sign in again."); cancelled = true; return; }
        }
      }
      if (!cancelled) timer = window.setTimeout(() => void poll(), POLL_MS);
    };
    const onVisibility = () => { if (!document.hidden) { window.clearTimeout(timer); void poll(); } };
    void poll();
    document.addEventListener("visibilitychange", onVisibility);
    return () => { cancelled = true; window.clearTimeout(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, [bootstrap?.pro]);

  useEffect(() => { if (stick.current && viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight; }, [messages, pending, working]);

  const loadOlder = async () => {
    const first = messages[0];
    const node = viewport.current;
    if (!first || !node || loadingOlder || !hasOlder) return;
    setLoadingOlder(true);
    const height = node.scrollHeight;
    const top = node.scrollTop;
    try {
      const older = await api.chatHistory(first.seq);
      setMessages((current) => mergeMessages(older.messages, current));
      setHasOlder(older.messages.length === PAGE_SIZE);
      requestAnimationFrame(() => { if (viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight - height + top; });
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setLoadingOlder(false); }
  };

  const send = async (value: {text: string}) => {
    const text = value.text.trim().slice(0, 4000);
    if (!text || bootstrap?.pro !== true) return;
    const clientId = crypto.randomUUID();
    setError(null);
    setPending((items) => [...items, {clientId, text}]);
    setWorking(true);
    stick.current = true;
    try {
      const result = await api.sendChatMessage(text, clientId);
      if (result.message) {
        setMessages((items) => mergeMessages(items, [result.message!]));
        cursor.current = Math.max(cursor.current, result.message.seq);
        setPending((items) => items.filter((item) => item.clientId !== clientId));
      }
    } catch (reason) {
      setPending((items) => items.filter((item) => item.clientId !== clientId));
      prompt.current?.insert(text);
      setError(errorMessage(reason));
    }
  };

  if (loading) return <Card className="flex min-h-0 flex-1 flex-col"><CardHeader><CardTitle>Chat</CardTitle></CardHeader><CardContent className="flex flex-col gap-3"><Skeleton className="h-10 w-3/5"/><Skeleton className="h-10 w-2/5 self-end"/></CardContent></Card>;
  if (bootError) return <Alert status="fail"><AlertTitle>Chat could not load</AlertTitle><AlertDescription>{bootError}</AlertDescription><Button variant="secondary" onClick={() => window.location.reload()}>Try again</Button></Alert>;
  if (!bootstrap) return null;
  if (bootstrap.pro !== true) return <Card><CardHeader><CardTitle>{bootstrap.pro === null ? "Couldn't check your plan" : "Chat is part of Pro"}</CardTitle></CardHeader><CardContent className="flex flex-col items-start gap-3"><p className="type-body-sm text-text-2">{bootstrap.pro === null ? "Billing is unreachable right now. Refresh to try again." : "Upgrade to message the assistant here, or keep talking on Telegram and iMessage."}</p><div className="flex gap-2">{bootstrap.pro === null ? <Button onClick={() => window.location.reload()}>Refresh</Button> : <Button render={<a href={bootstrap.portalUrl} target="_blank" rel="noreferrer"/>}>Upgrade to Pro</Button>}<Button variant="secondary" render={<a href="#/billing"/>}>Billing details</Button></div></CardContent></Card>;
  return <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
    <CardHeader><CardTitle><span className="inline-flex items-center gap-2"><Icon icon={Sparkle}/>Assistant</span></CardTitle></CardHeader>
    <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
      {error && <Alert status="fail"><AlertTitle>Message not sent</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      {messages.length === 0 && <div className="flex flex-wrap gap-2">{SUGGESTIONS.map((suggestion) => <Button key={suggestion} size="sm" variant="secondary" onClick={() => { prompt.current?.insert(suggestion); prompt.current?.focus(); }}>{suggestion}</Button>)}</div>}
      <Conversation className="min-h-0 flex-1" status={working ? "streaming" : "idle"}>
        <ConversationViewport ref={viewport} onScroll={(event) => { const node = event.currentTarget; const atEnd = node.scrollHeight - node.scrollTop - node.clientHeight < 80; stick.current = atEnd; setAtBottom(atEnd); if (node.scrollTop < 48) void loadOlder(); }}>
          <ConversationContent className="mx-auto max-w-measure gap-3 py-3">
            {loadingOlder && <MessageDivider variant="separator">Loading earlier messages</MessageDivider>}
            {messages.map((message, index) => <div key={message.id} className="flex flex-col gap-2">
              {(index === 0 || dayKey(messages[index - 1]!.at) !== dayKey(message.at)) && <MessageDivider variant="separator">{dayLabel(message.at)}</MessageDivider>}
              <Message from={message.role === "user" ? "user" : "agent"}><MessageContent><MessageBubble><MessageBubbleContent>{message.text}</MessageBubbleContent></MessageBubble></MessageContent></Message>
            </div>)}
            {pending.map((message) => <Message key={message.clientId} from="user"><MessageContent><MessageBubble><MessageBubbleContent>{message.text}</MessageBubbleContent></MessageBubble></MessageContent></Message>)}
            {working && <Message><MessageContent><p className="type-body-sm text-text-2" role="status">Assistant is working</p></MessageContent></Message>}
          </ConversationContent>
        </ConversationViewport>
      </Conversation>
    {!atBottom && <Button size="icon-sm" variant="secondary" aria-label="Jump to latest message" onClick={() => { if (viewport.current) viewport.current.scrollTo({top:viewport.current.scrollHeight,behavior:"smooth"}); stick.current=true; setAtBottom(true); }}><Icon icon={ArrowDown}/></Button>}
      <PromptInput ref={prompt} layout="inline" maxLength={4000} label="Message the assistant" placeholder="Message the assistant" onSubmit={(value) => void send(value)} />
      <p className="text-center type-caption text-text-2">Enter to send · Shift + Enter for a new line</p>
    </CardContent>
  </Card>;
}
