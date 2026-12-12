"use client";

// The browser's notices on this device (parity AT-054): the person turns them on (the service worker registered, the
// browser's permission asked, the subscription kept as theirs) or off, here only; the outcome said in place, and what
// the browser does not allow said with what to do.
import { useEffect, useState } from "react";
import { Button } from "../../../../ui/button.tsx";
import { pushDeviceAction } from "./actions.ts";

type Words = Record<"on" | "off" | "turnOn" | "turnOff" | "working" | "denied" | "unsupported" | "failed", string>;

const keyBytes = (key: string): Uint8Array => {
  const padded = key
    .replace(/-/gu, "+")
    .replace(/_/gu, "/")
    .padEnd(Math.ceil(key.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
};

/** Where this device stands: what the browser allows, and whether it is subscribed. */
async function stateOfDevice(): Promise<"on" | "off" | "denied" | "unsupported"> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window))
    return "unsupported";
  if (Notification.permission === "denied") return "denied";
  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    return (await registration?.pushManager.getSubscription()) ? "on" : "off";
  } catch {
    return "off";
  }
}

export function PushDevice({ publicKey, words }: { publicKey: string; words: Words }) {
  const [state, setState] = useState<"reading" | "on" | "off" | "denied" | "unsupported">("reading");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    void stateOfDevice().then((found) => {
      if (!gone) setState(found);
    });
    return () => {
      gone = true;
    };
  }, []);

  const turnOn = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes(publicKey) as BufferSource,
        }));
      const json = subscription.toJSON();
      const done = await pushDeviceAction({
        on: true,
        endpoint: subscription.endpoint,
        p256dh: json.keys?.p256dh ?? "",
        auth: json.keys?.auth ?? "",
        label: navigator.userAgent.slice(0, 80),
      });
      if (!done.ok) {
        setFailed(true);
        return;
      }
      setState("on");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await pushDeviceAction({ on: false, endpoint: subscription.endpoint, p256dh: "", auth: "", label: "" });
        await subscription.unsubscribe();
      }
      setState("off");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  if (state === "reading") return null;
  if (state === "unsupported") return <p className="text-text-muted m-0 text-sm">{words.unsupported}</p>;
  if (state === "denied") return <p className="text-text-primary m-0 text-sm">{words.denied}</p>;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-text-secondary-dark m-0 text-sm">{state === "on" ? words.on : words.off}</p>
      <Button
        variant={state === "on" ? "text" : "outline"}
        className="self-start"
        disabled={busy}
        onClick={() => void (state === "on" ? turnOff() : turnOn())}
      >
        {busy ? words.working : state === "on" ? words.turnOff : words.turnOn}
      </Button>
      {failed ? (
        <p role="alert" className="text-text-primary m-0 flex items-center gap-2 text-sm">
          <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          {words.failed}
        </p>
      ) : null}
    </div>
  );
}
