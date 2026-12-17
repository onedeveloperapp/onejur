"use client";

// The change of the firm's profile in force, from the Atendente's tab "Perfil" (parity ID-035; the review of
// 2026-12-17, atendimento-7): who manages the firm account writes over it in a side panel, with the setup step's own
// editor, whose texts OneJur checks as they are typed (the marks and the promise, named in their field), and it becomes
// the profile in force at once (api.save_personality, which checks them again). Never "ask OneJur for a change": the
// owner's word of 2026-12-17. What was typed is kept by the panel's guard; what came of the save is said beside the button.
import type { FirmProfile } from "@onejur/rules/personality";
import { PencilSimpleIcon, XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "../../../../../ui/button.tsx";
import { Drawer, PanelCancel } from "../../../../../ui/drawer.tsx";
import { fillTemplate } from "../../../../../ui/fill-template.ts";
import { Notice } from "../../../../../ui/notice.tsx";
import {
  draftOf,
  profileChanged,
  profileFrom,
  profileProblems,
  ProfileEditor,
  type ProfileDraft,
} from "../../configurar/setup-profile.tsx";
import type { SetupWord } from "../../configurar/setup-words.ts";
import { saveProfileAction } from "./actions.ts";

export interface ProfileChangeWords {
  /** The editor's words, from the setup's catalog. */
  say: Partial<Record<SetupWord, string>>;
  errors: Record<string, string>;
  failed: string;
  change: string;
  lead: string;
  save: string;
  saving: string;
  saved: string;
  cancel: string;
  close: string;
}

export function ProfileChange({
  version,
  profile,
  words,
}: {
  version: string;
  profile: FirmProfile;
  words: ProfileChangeWords;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const w = (key: SetupWord, values?: Readonly<Record<string, string | number>>) =>
    fillTemplate(words.say[key] ?? "", values ?? {});
  const changed = draft !== null && profileChanged(profile, draft);
  const problems = draft && changed ? profileProblems(draft, w) : {};

  const close = () => {
    setDraft(null);
    setError(null);
  };

  async function save() {
    if (!draft) return;
    if (Object.keys(problems).length > 0) {
      setError(w("setup.profile_problems"));
      return;
    }
    setBusy(true);
    setError(null);
    const done = await saveProfileAction(version, profileFrom(profile, draft)).catch(() => ({
      ok: false as const,
      code: "failed",
    }));
    setBusy(false);
    if (!done.ok) {
      setError(words.errors[done.code] ?? words.failed);
      return;
    }
    setDraft(null);
    setSaved(true);
    router.refresh();
  }

  return (
    <>
      <span className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
        {saved ? (
          <span role="status" className="text-text-secondary-dark text-sm">
            {words.saved}
          </span>
        ) : null}
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setSaved(false);
            setDraft(draftOf(profile));
          }}
        >
          <PencilSimpleIcon size={16} aria-hidden />
          {words.change}
        </Button>
      </span>
      {/* Out of the card's head, where it is opened: a panel is no part of a title's line. */}
      {draft
        ? createPortal(
            <Drawer
              wide
              title={words.change}
              closeLabel={words.close}
              closeIcon={<XIcon size={20} aria-hidden />}
              onClose={busy ? () => {} : close}
              footer={
                <>
                  {error ? <Notice tone="error">{error}</Notice> : null}
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => void save()} disabled={busy || !changed}>
                      {busy ? words.saving : words.save}
                    </Button>
                    <PanelCancel disabled={busy}>{words.cancel}</PanelCancel>
                  </div>
                </>
              }
            >
              <p className="text-text-secondary-dark m-0 text-sm">{words.lead}</p>
              <ProfileEditor base={profile} draft={draft} examples={[]} problems={problems} onChange={setDraft} w={w} />
            </Drawer>,
            document.body,
          )
        : null}
    </>
  );
}
