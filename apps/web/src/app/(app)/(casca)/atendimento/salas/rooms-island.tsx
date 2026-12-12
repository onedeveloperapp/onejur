"use client";

// The acts of the team's rooms (parity AT-055): a room created or changed with who is in, archived with why or brought
// back, a message written citing people of the room, and a room opened read. What is typed stays when the database
// refuses.
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { Field } from "../../../../../ui/field.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import { archiveRoomAction, postAction, readRoomAction, saveRoomAction } from "./actions.ts";

type Words = Record<string, string> & { errors?: never };
type Errors = Record<string, string>;

function People({
  people,
  chosen,
  setChosen,
}: {
  people: { id: string; name: string }[];
  chosen: string[];
  setChosen: (ids: string[]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {people.map((person) => {
        const on = chosen.includes(person.id);
        return (
          <button
            key={person.id}
            type="button"
            aria-pressed={on}
            onClick={() => setChosen(on ? chosen.filter((id) => id !== person.id) : [...chosen, person.id])}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-xs font-semibold",
              on ? "border-primary bg-primary-tint text-text-primary" : "border-grey-200 text-text-secondary-dark",
            )}
          >
            {person.name}
          </button>
        );
      })}
    </div>
  );
}

export function RoomEditor({
  room,
  people,
  words,
  errors,
}: {
  room: { id: string; name: string; members: string[] } | null;
  people: { id: string; name: string }[];
  words: Words;
  errors: Errors;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(room?.name ?? "");
  const [members, setMembers] = useState<string[]>(room?.members ?? []);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const save = async () => {
    setBusy(true);
    setSaid(null);
    const done = await saveRoomAction(room?.id ?? null, name, members).catch(() => null);
    setBusy(false);
    if (!done || !done.ok) return setSaid(done && !done.ok ? (errors[done.code] ?? words.failed!) : words.failed!);
    setOpen(false);
    start(() => router.refresh());
  };
  if (open === false) {
    return (
      <Button size="sm" variant={room ? "text" : "outline"} onClick={() => setOpen(true)}>
        {room ? words.edit : words.new}
      </Button>
    );
  }
  return (
    <div className="flex w-full flex-col gap-3">
      <Field name="sala" label={words.name!} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      <span className="text-text-primary text-sm font-semibold">{words.members}</span>
      <People people={people} chosen={members} setChosen={setMembers} />
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => void save()} disabled={busy || name.trim().length < 2}>
          {busy ? words.saving : words.save}
        </Button>
        <Button variant="text" onClick={() => setOpen(false)} disabled={busy}>
          {words.cancel}
        </Button>
      </div>
      {said ? <p className="text-text-primary m-0 text-sm">{said}</p> : null}
    </div>
  );
}

export function RoomArchive({
  room,
  archived,
  words,
  errors,
}: {
  room: string;
  archived: boolean;
  words: Words;
  errors: Errors;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const act = async (archive: boolean) => {
    setBusy(true);
    setSaid(null);
    const done = await archiveRoomAction(room, archive, reason).catch(() => null);
    setBusy(false);
    if (!done || !done.ok) return setSaid(done && !done.ok ? (errors[done.code] ?? words.failed!) : words.failed!);
    setOpen(false);
    start(() => router.refresh());
  };
  if (archived) {
    return (
      <Button size="sm" variant="text" onClick={() => void act(false)} disabled={busy}>
        {words.restore}
      </Button>
    );
  }
  if (open === false) {
    return (
      <Button size="sm" variant="text" onClick={() => setOpen(true)}>
        {words.archive}
      </Button>
    );
  }
  return (
    <div className="flex w-full flex-col gap-2">
      <p className="text-text-secondary-dark m-0 text-sm">{words.archiveLine}</p>
      <Field
        name="motivo"
        label={words.reason!}
        value={reason}
        maxLength={300}
        onChange={(e) => setReason(e.target.value)}
      />
      <div className="flex flex-wrap gap-3">
        <Button size="sm" onClick={() => void act(true)} disabled={busy || reason.trim().length < 3}>
          {words.archive}
        </Button>
        <Button size="sm" variant="text" onClick={() => setOpen(false)} disabled={busy}>
          {words.cancel}
        </Button>
      </div>
      {said ? <p className="text-text-primary m-0 text-sm">{said}</p> : null}
    </div>
  );
}

export function RoomPoster({
  room,
  waiting,
  people,
  words,
  errors,
}: {
  room: string;
  waiting: number;
  people: { id: string; name: string }[];
  words: Words;
  errors: Errors;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [cited, setCited] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  useEffect(() => {
    if (waiting > 0) void readRoomAction(room).then(() => router.refresh());
  }, [room, waiting, router]);
  const send = async () => {
    setBusy(true);
    setSaid(null);
    const done = await postAction(room, text, cited).catch(() => null);
    setBusy(false);
    if (!done || !done.ok) return setSaid(done && !done.ok ? (errors[done.code] ?? words.failed!) : words.failed!);
    setText("");
    setCited([]);
    start(() => router.refresh());
  };
  return (
    <div className="border-grey-100 flex flex-col gap-2 border-t pt-3">
      <TextAreaField
        name="mensagem-sala"
        label={words.write!}
        value={text}
        rows={2}
        maxLength={4000}
        onChange={(e) => setText(e.target.value)}
      />
      {people.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-text-muted text-xs">{words.cite}</span>
          <People people={people} chosen={cited} setChosen={setCited} />
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void send()} disabled={busy || text.trim().length === 0}>
          {words.send}
        </Button>
        {said ? <p className="text-text-primary m-0 text-sm">{said}</p> : null}
      </div>
    </div>
  );
}
