"use client";

// The life of a screen (docs/PLANO.md 4.4; E8): the firm's private Realtime channel pushes which topics moved, and the
// page re-reads only when one of its topics did. Without the socket, or with an expired token, it asks the marks
// itself: once a minute with the socket and the tab visible, three times a minute without it, never with the tab
// hidden, and once on coming back to the tab, straight from the Data API (schema live), never through the app's host.
// The browser carries only the Realtime client, never the whole Supabase library; the server hands it the session's
// token at every render.
import { RealtimeClient, type RealtimeChannel } from "@supabase/realtime-js";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

export interface LiveMarksProps {
  url: string;
  publishableKey: string;
  token: string | null;
  org: string;
  topics: readonly string[];
  initial: Record<string, number>;
}

export function LiveMarks({ url, publishableKey, token, org, topics, initial }: LiveMarksProps) {
  const router = useRouter();
  const known = useRef<Record<string, number>>(initial);
  useEffect(() => {
    // A new render from the server brings fresher marks: they join what this tab already knows.
    known.current = { ...known.current, ...initial };
  }, [initial]);

  useEffect(() => {
    let stopped = false;
    let socketUp = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const accept = (firm: Record<string, number>) => {
      const moved = topics.some((t) => (firm[t] ?? 0) > (known.current[t] ?? 0));
      known.current = { ...known.current, ...firm };
      if (moved) router.refresh();
    };
    // The marks are read straight from the Data API, where only the schema live is exposed, with the session's token:
    // never through a function of the app's host. Until live is exposed in the project, or with no token, the app's
    // own GET route stands in; an expired token asks the server to render again, which brings a fresh one.
    let direct = Boolean(token);
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      if (direct && token) {
        const response = await fetch(`${url}/rest/v1/rpc/my_marks`, {
          method: "POST",
          headers: {
            apikey: publishableKey,
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
            "content-profile": "live",
            "accept-profile": "live",
          },
          body: "{}",
          cache: "no-store",
        }).catch(() => null);
        if (response?.ok) return accept(((await response.json()) as { firm?: Record<string, number> }).firm ?? {});
        if (response?.status === 401) return router.refresh();
        direct = false;
      }
      const response = await fetch("/api/marcas", { cache: "no-store" }).catch(() => null);
      if (response?.ok) accept(((await response.json()) as { firm?: Record<string, number> }).firm ?? {});
    };
    const schedule = () => {
      clearTimeout(timer);
      if (stopped || document.visibilityState !== "visible") return;
      timer = setTimeout(() => void poll().then(schedule), socketUp ? 60_000 : 20_000);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void poll().then(schedule);
      else clearTimeout(timer);
    };

    let client: RealtimeClient | null = null;
    let channel: RealtimeChannel | null = null;
    if (token) {
      client = new RealtimeClient(`${url.replace(/^http/u, "ws")}/realtime/v1`, { params: { apikey: publishableKey } });
      void client.setAuth(token).then(() => {
        if (stopped || !client) return;
        channel = client
          .channel(`firm:${org}`, { config: { private: true } })
          .on("broadcast", { event: "marks" }, ({ payload }) =>
            accept((payload as { firm?: Record<string, number> }).firm ?? {}),
          )
          .subscribe((status) => {
            socketUp = status === "SUBSCRIBED";
            schedule();
          });
      });
    }
    document.addEventListener("visibilitychange", onVisibility);
    schedule();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      if (channel && client) void client.removeChannel(channel);
      client?.disconnect();
    };
  }, [url, publishableKey, token, org, topics, router]);

  return null;
}
