"use client";

// The life of a screen (docs/PLANO.md 4.4; E8), one island for the whole logged area: the firm's private Realtime
// channel pushes which topics moved, and the page is read again only when a topic that some part of it follows did,
// when the worker's lateness changed, or when the platform's own data did (a notice of OneJur to the firms). Without
// the socket, or with an expired token, it asks the marks itself: once a minute with the socket and the tab visible,
// three times a minute without it, never with the tab hidden, and once on coming back to the tab, straight from the
// Data API (schema live), never through the app's host. The browser carries only the Realtime client, never the whole
// Supabase library; the server hands it the session's token at every render. What it knows of the check is what
// LiveLine says (D2, approved): "Conferido às" and, when a check fails, since when.
import { RealtimeClient, type RealtimeChannel } from "@supabase/realtime-js";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export interface LiveStatus {
  /** When the screen was last confirmed current, in milliseconds. */
  checkedAt: number;
  /** When checking began to fail (the last good check), or null while it works. */
  failingSince: number | null;
  /** A check asked by the person is running. */
  checking: boolean;
  /** Checks now ("Tentar de novo"), and reads the page again when it answers. */
  check: () => void;
  /** The topics a part of the page follows; the returned function stops following them. */
  follow: (topics: readonly string[]) => () => void;
}

const LiveContext = createContext<LiveStatus | null>(null);

/** The screen's live status, or null outside the logged area's island. */
export function useLive(): LiveStatus | null {
  return useContext(LiveContext);
}

interface MarksPayload {
  firm?: Record<string, number>;
  worker_late?: boolean;
  platform?: number;
}

export interface LiveRootProps {
  /** The project's address and publishable key; with none, the island only keeps the render's time. */
  url: string | null;
  publishableKey: string | null;
  token: string | null;
  org: string | null;
  /** The topics the frame itself shows (the bell's count, the firm's and the person's names). */
  always: readonly string[];
  /** The marks the server rendered with, and when. */
  initial: { firm: Record<string, number>; worker_late: boolean; platform: number };
  renderedAt: number;
  children: ReactNode;
}

export function LiveRoot({ url, publishableKey, token, org, always, initial, renderedAt, children }: LiveRootProps) {
  const router = useRouter();
  const known = useRef<Record<string, number>>(initial.firm);
  const late = useRef(initial.worker_late);
  const platform = useRef(initial.platform);
  const followed = useRef(new Map<string, number>());
  const pollNow = useRef<() => Promise<boolean>>(async () => true);
  const [checkedAt, setCheckedAt] = useState(renderedAt);
  const [failingSince, setFailingSince] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  // The frame passes its topics as a new array on every render: the socket follows their words, not the array.
  const alwaysKey = always.join(",");

  // A new render from the server is itself a check that worked (React's "adjusting state when a prop changes").
  const [seenRender, setSeenRender] = useState(renderedAt);
  if (renderedAt !== seenRender) {
    setSeenRender(renderedAt);
    setCheckedAt((before) => Math.max(before, renderedAt));
    setFailingSince(null);
  }
  useEffect(() => {
    // And it brings fresher marks, which join what this tab already knows.
    known.current = { ...known.current, ...initial.firm };
    late.current = initial.worker_late;
    platform.current = Math.max(platform.current, initial.platform);
  }, [initial]);

  useEffect(() => {
    if (!url || !publishableKey) return;
    let stopped = false;
    let socketUp = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const accept = (payload: MarksPayload) => {
      const firm = payload.firm ?? {};
      const topics = new Set([...alwaysKey.split(","), ...followed.current.keys()]);
      let moved = [...topics].some((t) => (firm[t] ?? 0) > (known.current[t] ?? 0));
      known.current = { ...known.current, ...firm };
      if (typeof payload.worker_late === "boolean" && payload.worker_late !== late.current) {
        late.current = payload.worker_late;
        moved = true;
      }
      if (typeof payload.platform === "number" && payload.platform > platform.current) {
        platform.current = payload.platform;
        moved = true;
      }
      setCheckedAt(Date.now());
      setFailingSince(null);
      if (moved) router.refresh();
    };
    const failed = () => {
      if (!stopped) setFailingSince((since) => since ?? Date.now());
    };

    // The marks straight from the Data API, where only the schema live is exposed, with the session's token. Until
    // live is exposed in the project, or with no token, the app's own GET route stands in; an expired token asks the
    // server to render again, which brings a fresh one.
    let direct = Boolean(token);
    const poll = async (): Promise<boolean> => {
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
        if (response?.ok) {
          accept((await response.json()) as MarksPayload);
          return true;
        }
        if (response?.status === 401) {
          router.refresh();
          return true;
        }
        direct = false;
      }
      const response = await fetch("/api/marcas", { cache: "no-store" }).catch(() => null);
      if (response?.ok) {
        accept((await response.json()) as MarksPayload);
        return true;
      }
      failed();
      return false;
    };
    pollNow.current = poll;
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
    if (token && org) {
      client = new RealtimeClient(`${url.replace(/^http/u, "ws")}/realtime/v1`, { params: { apikey: publishableKey } });
      void client.setAuth(token).then(() => {
        if (stopped || !client) return;
        channel = client
          .channel(`firm:${org}`, { config: { private: true } })
          .on("broadcast", { event: "marks" }, ({ payload }) => accept(payload as MarksPayload))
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
      pollNow.current = async () => true;
      document.removeEventListener("visibilitychange", onVisibility);
      if (channel && client) void client.removeChannel(channel);
      client?.disconnect();
    };
  }, [url, publishableKey, token, org, alwaysKey, router]);

  const check = useCallback(() => {
    setChecking(true);
    void pollNow.current().then((ok) => {
      setChecking(false);
      if (ok) router.refresh();
    });
  }, [router]);
  const follow = useCallback((topics: readonly string[]) => {
    for (const t of topics) followed.current.set(t, (followed.current.get(t) ?? 0) + 1);
    return () => {
      for (const t of topics) {
        const left = (followed.current.get(t) ?? 1) - 1;
        if (left > 0) followed.current.set(t, left);
        else followed.current.delete(t);
      }
    };
  }, []);
  const status = useMemo<LiveStatus>(
    () => ({ checkedAt, failingSince, checking, check, follow }),
    [checkedAt, failingSince, checking, check, follow],
  );

  return <LiveContext value={status}>{children}</LiveContext>;
}

/** The topics a part of a page follows, while it is on the screen: when one moves, the page is read again. */
export function LiveTopics({ topics }: { topics: readonly string[] }) {
  const follow = useLive()?.follow;
  const key = topics.join(",");
  useEffect(() => follow?.(key ? key.split(",") : []), [follow, key]);
  return null;
}
