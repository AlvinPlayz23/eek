import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { SignIn } from "@/components/sign-in";
import { Status } from "@/components/glaze/ui/status";
import { BillingPage } from "@/pages/billing";
import { ChatPage } from "@/pages/chat";
import { ConnectionsPage } from "@/pages/connections";
import { OverviewPage } from "@/pages/overview";
import { RemindersPage } from "@/pages/reminders";
import { SettingsPage } from "@/pages/settings";
import { api } from "@/lib/api";
import { navigate, useRoute } from "@/lib/route";

type Auth =
  | { status: "loading" }
  | { status: "out" }
  | { status: "in"; email: string | null };

export function App() {
  const [auth, setAuth] = useState<Auth>({ status: "loading" });
  const [newReminder, setNewReminder] = useState(false);
  const route = useRoute();

  useEffect(() => {
    let alive = true;
    api
      .me()
      .then((me) => {
        if (alive) setAuth({ status: "in", email: me.user.email });
      })
      .catch(() => {
        if (alive) setAuth({ status: "out" });
      });
    return () => {
      alive = false;
    };
  }, []);

  const signOut = async () => {
    await api.signOut().catch(() => {});
    setAuth({ status: "out" });
  };

  if (auth.status === "loading") {
    return (
      <div className="grid min-h-dvh place-items-center bg-page">
        <Status status="running">Loading your dashboard</Status>
      </div>
    );
  }

  if (auth.status === "out") {
    return (
      <SignIn
        onSignedIn={(email) => {
          setAuth({ status: "in", email });
          navigate("overview");
        }}
      />
    );
  }

  return (
    <AppShell
      route={route}
      email={auth.email}
      onSignOut={() => {
        void signOut();
      }}
    >
      {route === "chat" ? <ChatPage /> : null}

      {route === "overview" ? (
        <OverviewPage
          onNewReminder={() => {
            setNewReminder(true);
            navigate("reminders");
          }}
        />
      ) : null}

      {route === "reminders" ? (
        <RemindersPage
          openNew={newReminder}
          onNewHandled={() => setNewReminder(false)}
        />
      ) : null}

      {route === "billing" ? <BillingPage /> : null}

      {route === "connections" ? <ConnectionsPage /> : null}

      {route === "settings" ? (
        <SettingsPage
          onSignOut={() => {
            void signOut();
          }}
          onSignedOut={() => setAuth({ status: "out" })}
        />
      ) : null}
    </AppShell>
  );
}
