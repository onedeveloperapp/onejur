"use client";

// The vacancy's public page when it could not be drawn (docs/PLANO.md 4.6: a page by token has its own error boundary):
// it says so, never in the platform's name, and tries again in place.
import { useBrokenWords } from "./words.tsx";

export default function VacancyError({ reset }: { error: Error; reset: () => void }) {
  const words = useBrokenWords();
  return (
    <main className="mx-auto flex max-w-md flex-col gap-3 px-4 py-8">
      <h1 className="text-text-primary m-0 text-xl font-extrabold">{words?.title ?? ""}</h1>
      <p className="text-text-secondary-dark m-0 text-base">{words?.line ?? ""}</p>
      <button
        type="button"
        onClick={reset}
        className="border-grey-200 text-text-primary h-12 self-start rounded-lg border px-5 text-base font-bold"
      >
        {words?.retry ?? ""}
      </button>
    </main>
  );
}
