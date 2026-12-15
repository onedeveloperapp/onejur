import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  addDays,
  afterOutcome,
  reminderDays,
  reminderLine,
  reminderPlan,
  skipReasonOf,
  stepStates,
  type KeptStep,
  type ReminderBill,
} from "./cobranca.ts";

const bill = (over: Partial<ReminderBill> = {}): ReminderBill => ({
  direction: "receive",
  status: "open",
  dueOn: "2099-03-10",
  restCents: 85000,
  off: false,
  ...over,
});

const kept = (step: KeptStep["step"], state: KeptStep["state"], reason: string | null = null): KeptStep => ({
  step,
  state,
  reason,
  at: `2099-03-0${step === "before" ? 7 : 9}T11:00:00Z`,
});

describe("the days of the ladder", () => {
  it("falls three days before, on the day and seven after", () => {
    assert.deepEqual(reminderDays("2099-03-10"), { before: "2099-03-07", due: "2099-03-10", after: "2099-03-17" });
    assert.deepEqual(reminderDays("2099-03-02"), { before: "2099-02-27", due: "2099-03-02", after: "2099-03-09" });
    assert.equal(addDays("2099-12-30", 3), "2100-01-02");
  });
});

describe("what a bill owes on a day", () => {
  it("owes nothing before its first day, and says when it comes", () => {
    assert.deepEqual(reminderPlan(bill(), [], "2099-03-01", true), { now: null, nextDay: "2099-03-07" });
  });
  it("owes the first from three days before, then the due day", () => {
    assert.deepEqual(reminderPlan(bill(), [], "2099-03-07", true), { now: "before", nextDay: "2099-03-10" });
    assert.deepEqual(reminderPlan(bill(), [], "2099-03-09", true), { now: "before", nextDay: "2099-03-10" });
    assert.deepEqual(reminderPlan(bill(), [kept("before", "sent")], "2099-03-08", true), {
      now: null,
      nextDay: "2099-03-10",
    });
  });
  it("owes the due day's on it, and then the end of the ladder", () => {
    assert.deepEqual(reminderPlan(bill(), [kept("before", "sent")], "2099-03-10", true), {
      now: "due",
      nextDay: "2099-03-17",
    });
    assert.deepEqual(reminderPlan(bill(), [kept("before", "sent"), kept("due", "sent")], "2099-03-12", true), {
      now: null,
      nextDay: "2099-03-17",
    });
  });
  it("never owes the first once the due day came", () => {
    assert.deepEqual(reminderPlan(bill(), [], "2099-03-10", true), { now: "due", nextDay: "2099-03-17" });
    assert.deepEqual(reminderPlan(bill(), [], "2099-03-11", true), { now: null, nextDay: "2099-03-17" });
  });
  it("ends seven days after, also for a bill whose days passed", () => {
    assert.deepEqual(reminderPlan(bill(), [kept("due", "sent")], "2099-03-17", true), { now: "after", nextDay: null });
    assert.deepEqual(reminderPlan(bill({ dueOn: "2098-01-10" }), [], "2099-03-17", true), {
      now: "after",
      nextDay: null,
    });
    assert.deepEqual(reminderPlan(bill(), [kept("after", "sent")], "2099-03-20", true), { now: null, nextDay: null });
  });
  it("owes nothing paid, closed, to pay, set aside or with the firm's reminders off", () => {
    const none = { now: null, nextDay: null };
    assert.deepEqual(reminderPlan(bill({ status: "paid" }), [], "2099-03-07", true), none);
    assert.deepEqual(reminderPlan(bill({ restCents: 0 }), [], "2099-03-07", true), none);
    assert.deepEqual(reminderPlan(bill({ direction: "pay" }), [], "2099-03-07", true), none);
    assert.deepEqual(reminderPlan(bill({ off: true }), [], "2099-03-07", true), none);
    assert.deepEqual(reminderPlan(bill(), [], "2099-03-07", false), none);
  });
});

describe("the end of the ladder", () => {
  it("tells who decides only when something went to the client", () => {
    assert.equal(afterOutcome([kept("before", "sent")]), "told");
    assert.equal(afterOutcome([kept("due", "unconfirmed")]), "told");
    assert.equal(afterOutcome([kept("before", "skipped", "no_phone"), kept("due", "failed")]), "quiet");
    assert.equal(afterOutcome([]), "quiet");
  });
});

describe("the line of a bill", () => {
  const line = (steps: KeptStep[], today: string, over: Partial<ReminderBill> = {}, client = true) =>
    reminderLine({ ...bill(over), offReason: over.off ? "Combinado por telefone" : null }, steps, today, true, client);

  it("says when the first goes", () => {
    assert.deepEqual(line([], "2099-03-01"), { kind: "first", day: "2099-03-07" });
  });
  it("says the last sent and the next", () => {
    assert.deepEqual(line([kept("before", "sent")], "2099-03-08"), {
      kind: "sent",
      at: "2099-03-07T11:00:00Z",
      next: "due",
      nextDay: "2099-03-10",
    });
  });
  it("says a step that did not go, never as gone", () => {
    assert.deepEqual(line([kept("before", "failed", "rate_limited")], "2099-03-08"), {
      kind: "skipped",
      reason: "failed",
      next: "due",
      nextDay: "2099-03-10",
    });
  });
  it("says it waits for a client, then forgets the step skipped for want of one", () => {
    assert.deepEqual(line([], "2099-03-01", {}, false), { kind: "no_client" });
    assert.deepEqual(line([kept("before", "skipped", "no_client")], "2099-03-08"), {
      kind: "first",
      day: "2099-03-10",
    });
  });
  it("says it ended, stopped by the payment, or set aside", () => {
    assert.deepEqual(
      line([kept("due", "sent"), { ...kept("after", "sent"), at: "2099-03-17T11:00:00Z" }], "2099-03-18"),
      {
        kind: "ended",
        at: "2099-03-17T11:00:00Z",
        told: true,
      },
    );
    assert.deepEqual(line([kept("due", "sent")], "2099-03-12", { status: "paid", restCents: 0 }), {
      kind: "stopped_by_payment",
    });
    assert.equal(line([], "2099-03-12", { status: "paid", restCents: 0 }), null);
    assert.deepEqual(line([], "2099-03-01", { off: true }), { kind: "off", reason: "Combinado por telefone" });
  });
  it("says nothing of a bill to pay or with the firm's reminders off", () => {
    assert.equal(line([], "2099-03-01", { direction: "pay" }), null);
    assert.equal(reminderLine({ ...bill(), offReason: null }, [], "2099-03-01", false, true), null);
  });
});

describe("the steps of a bill", () => {
  it("say each step's state", () => {
    const states = stepStates(bill(), [kept("before", "sent")], "2099-03-08", true, true);
    assert.deepEqual(states.before, { kind: "sent", at: "2099-03-07T11:00:00Z" });
    assert.deepEqual(states.due, { kind: "coming", day: "2099-03-10" });
    assert.deepEqual(states.after, { kind: "coming", day: "2099-03-17" });
  });
  it("say a step to the client waits for one", () => {
    assert.deepEqual(stepStates(bill(), [], "2099-03-01", true, false).before, {
      kind: "waits_client",
      day: "2099-03-07",
    });
  });
  it("know only the reasons they can say", () => {
    assert.equal(skipReasonOf("no_phone"), "no_phone");
    assert.equal(skipReasonOf("something_else"), "failed");
    assert.equal(skipReasonOf(null), "failed");
  });
});
