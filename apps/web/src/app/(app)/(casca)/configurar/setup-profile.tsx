"use client";

// What the step "Perfil" shows of a version of the firm's profile (parity ID-035): its facts (how the firm treats its
// clients, its tone, the length of its messages, how it presents itself, its words out of hours, what OneJur avoids
// saying), what each area accepts and declines, and the three messages OneJur wrote with it, each under the situation
// it answers, drawn as the client would read them. The texts arrive already kept within the rules of writing.
import type { FirmProfile, ProfileExample } from "@onejur/rules/personality";
import type { ReactNode } from "react";
import type { SetupWord } from "./setup-words.ts";

type Say = (key: SetupWord, values?: Readonly<Record<string, string | number>>) => string;

function Fact({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? "flex flex-col gap-0.5 sm:col-span-3" : "flex flex-col gap-0.5"}>
      <dt className="text-text-muted text-sm">{label}</dt>
      <dd className="text-text-primary">{children}</dd>
    </div>
  );
}

function Heading({ children }: { children: string }) {
  return <h3 className="text-text-primary text-base font-bold">{children}</h3>;
}

export function ProfileView({ profile, examples, w }: { profile: FirmProfile; examples: ProfileExample[]; w: Say }) {
  return (
    <>
      <section className="flex flex-col gap-3" aria-label={w("setup.profile_facts")}>
        <Heading>{w("setup.profile_facts")}</Heading>
        <dl className="grid gap-4 sm:grid-cols-3">
          <Fact label={w("setup.profile_treatment")}>{w(`setup.profile_treatment.${profile.tratamento}`)}</Fact>
          <Fact label={w("setup.profile_tone")}>{w(`setup.profile_tone.${profile.tom}`)}</Fact>
          <Fact label={w("setup.profile_length")}>{w(`setup.profile_length.${profile.tamanho}`)}</Fact>
          {profile.apresentacao.sobre ? (
            <Fact label={w("setup.profile_about")} wide>
              {profile.apresentacao.sobre}
            </Fact>
          ) : null}
          {profile.fora_do_horario ? (
            <Fact label={w("setup.profile_out_of_hours")} wide>
              {profile.fora_do_horario}
            </Fact>
          ) : null}
          {profile.evitar.length > 0 ? (
            <Fact label={w("setup.profile_avoid")} wide>
              {profile.evitar.join(" · ")}
            </Fact>
          ) : null}
        </dl>
        {profile.areas.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {profile.areas.map((area, index) => (
              <li key={index} className="flex flex-col gap-0.5">
                <span className="text-text-primary text-sm font-semibold">{area.area}</span>
                {area.aceita ? (
                  <span className="text-text-secondary-dark text-sm">
                    {w("setup.profile_accepts", { text: area.aceita })}
                  </span>
                ) : null}
                {area.nao_aceita ? (
                  <span className="text-text-secondary-dark text-sm">
                    {w("setup.profile_declines", { text: area.nao_aceita })}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      <section className="flex flex-col gap-3" aria-label={w("setup.profile_examples")}>
        <Heading>{w("setup.profile_examples")}</Heading>
        <ol className="flex flex-col gap-4">
          {examples.map((example, index) => (
            <li key={index} className="flex flex-col gap-1.5">
              <span className="text-text-muted text-sm">{example.situacao}</span>
              <p className="bg-primary-tint text-text-primary max-w-xl self-start rounded-lg rounded-tl-sm px-4 py-3 text-sm whitespace-pre-line">
                {example.mensagem}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
