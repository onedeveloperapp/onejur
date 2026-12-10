"use client";

// A form that keeps what the person typed (the product rule "never lose what the person typed"). A server action given
// to a form's `action` resets the form's uncontrolled fields once it returns, a refusal returned as state included, and
// a select goes back to the option it opened on: a refused e-mail came back blank, and a saved time zone showed the
// old one beside "Salvo.". Here the form is sent from onSubmit inside a transition, which resets nothing; `action`
// stays for a page whose script has not loaded yet, where the browser posts the form itself. A form that is ready for
// the next one once it succeeded (an invitation) says when to clear itself. A one-time code is the exception, cleared
// for a new try, so its form keeps the plain `action`.
import { useActionState, useEffect, useRef, useTransition, type FormEvent } from "react";

export function useKeptForm<S>(
  act: (previous: Awaited<S>, form: FormData) => S | Promise<S>,
  initial: Awaited<S>,
  clearWhen?: (state: Awaited<S>) => boolean,
) {
  const [state, dispatch, pending] = useActionState(act, initial);
  const [, start] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  const seen = useRef(state);
  useEffect(() => {
    if (seen.current === state) return;
    seen.current = state;
    if (clearWhen?.(state)) ref.current?.reset();
  });
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(event.currentTarget, submitter instanceof HTMLElement ? submitter : null);
    start(() => dispatch(data));
  };
  return { state, pending, form: { ref, action: dispatch, onSubmit } };
}
