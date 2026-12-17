"use client";

// The acts of the team's rooms (parity AT-055): a room created or changed with who is in, in the kit's side panel, a
// message written citing people of the room, and a room opened read. What is typed stays when the database refuses.
// Archiving with why and bringing back are the room's "⋯" (the page's ActsMenu).
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { Drawer } from "../../../../../ui/drawer.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import { postAction, readRoomAction, saveRoomAction } from "./actions.ts";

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

/**
 * "Nova sala" and "Mudar a sala" (atendimento-24): the room's name and who is in, in the kit's side panel, which asks
 * before closing on what was typed. Saved, the page opens the room and says so above the list (atendimento-25).
 */
export function RoomEditor({
  room,
  people,
  words,
  errors,
  closeIcon,
}: {
  room: { id: string; name: string; members: string[] } | null;
  people: { id: string; name: string }[];
  words: Words;
  errors: Errors;
  /** The panel's "x", drawn on the server. */
  closeIcon: ReactNode;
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
    start(() => router.push(`/atendimento/salas?sala=${done.id}&feito=${room ? "salva" : "criada"}`));
  };
  return (
    <>
      <Button size="sm" variant={room ? "text" : "outline"} onClick={() => setOpen(true)}>
        {room ? words.edit : words.new}
      </Button>
      {open ? (
        <Drawer
          title={room ? words.edit! : words.new!}
          closeLabel={words.close!}
          closeIcon={closeIcon}
          onClose={() => setOpen(false)}
          footer={
            <span className="flex flex-wrap items-center gap-3">
              <Button onClick={() => void save()} disabled={busy || name.trim().length < 2}>
                {busy ? words.saving : words.save}
              </Button>
              {said ? (
                <span role="alert" className="text-text-primary text-sm">
                  {said}
                </span>
              ) : null}
            </span>
          }
        >
          <Field
            name="sala"
            label={words.name!}
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
          />
          <span className="text-text-primary text-sm font-semibold">{words.members}</span>
          <People people={people} chosen={members} setChosen={setMembers} />
        </Drawer>
      ) : null}
    </>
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
