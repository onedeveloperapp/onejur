"use client";

// The key of a new authenticator, as the person can take it where they are (parity ID-007, ID-040): on a computer, the
// code to read with the phone and the key to type; on a phone, where the code cannot be read by the phone that shows
// it, the link that opens the key in the authenticator app of the same phone and the key to copy, the code one press
// away for another device. The key is shown in groups of four to be read, and copied whole.
import { BRAND } from "@onejur/content";
import { useState } from "react";
import { Button, buttonClass } from "../../ui/button.tsx";

export interface FactorKeyWords {
  /** On a computer: read the code with the phone. */
  scan: string;
  /** On a computer: the key, for an app with no camera. */
  key: string;
  qrAlt: string;
  /** On a phone: what the two buttons do. */
  phoneLead: string;
  open: string;
  copy: string;
  copied: string;
  otherDevice: string;
}

/** The address an authenticator app opens (the format every app reads: otpauth://totp/issuer:account). */
function otpauth(secret: string, account: string): string {
  const issuer = encodeURIComponent(BRAND.name);
  const label = account ? `${issuer}:${encodeURIComponent(account)}` : issuer;
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secret)}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

export function FactorKey({
  qr,
  secret,
  account,
  words,
}: {
  qr: string;
  secret: string;
  /** The person's e-mail, the name the app shows beside the code. */
  account: string;
  words: FactorKeyWords;
}) {
  const [showQr, setShowQr] = useState(false);
  const [copied, setCopied] = useState(false);
  const grouped = secret.replace(/(.{4})(?=.)/gu, "$1 ");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:hidden">
        <p>{words.phoneLead}</p>
        <a href={otpauth(secret, account)} className={buttonClass("outline", "md", "self-start")}>
          {words.open}
        </a>
      </div>
      <div className={showQr ? "flex flex-col gap-3" : "hidden flex-col gap-3 sm:flex"}>
        <p>{words.scan}</p>
        {/* The service draws the code as an SVG in a data address: an image of the page, never a request. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt={words.qrAlt} width={176} height={176} className="rounded-md bg-white p-2" />
      </div>
      <p className="text-text-muted hidden text-sm sm:block">{words.key}</p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="bg-grey-50 text-text-primary rounded-md px-3 py-2 font-mono text-sm break-words">
          {grouped}
        </code>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void navigator.clipboard?.writeText(secret).then(() => setCopied(true))}
        >
          {copied ? words.copied : words.copy}
        </Button>
      </div>
      {showQr ? null : (
        <Button variant="text" size="sm" className="self-start sm:hidden" onClick={() => setShowQr(true)}>
          {words.otherDevice}
        </Button>
      )}
    </div>
  );
}
