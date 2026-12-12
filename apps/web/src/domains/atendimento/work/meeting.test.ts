// The words of a meeting with a lawyer (parity AT-032): the times as the system listed them, numbered with another time
// last; the confirmation with whom, when and how; the reminder and the word after the meeting in the client's name.
import { describe, expect, it } from "vitest";
import { bookedText, cancelledText, offerAsk, wordOf, type MeetingJson } from "./meeting.ts";

const FRI_14 = "2030-12-06T17:00:00+00:00";
const times = [{ startsAt: FRI_14, endsAt: "2030-12-06T17:30:00+00:00" }];
const meeting: MeetingJson = {
  id: "m1",
  status: "scheduled",
  blocks: true,
  case_id: "c1",
  lawyer: "Caio Rocha",
  offered: [],
  starts_at: FRI_14,
  mode: "video",
  video_link: "https://sala.exemplo.test/caio",
  paused: true,
};

describe("the words of a meeting", () => {
  it("offer the free times numbered, another time last, saying the case stops", () => {
    const text = offerAsk(times, "Caio Rocha", true, true);
    expect(text).toContain("O seu caso fica parado até essa conversa");
    expect(text).toContain("Caio Rocha, que cuida do seu caso,");
    expect(text).toMatch(/1\. Sex, 6\/12, 14:00\n2\. Outro horário$/u);
  });

  it("confirm with whom, when and how", () => {
    const text = bookedText(
      { startsAt: FRI_14, lawyer: "Caio Rocha", mode: "video", link: meeting.video_link, paused: true },
      true,
      new Date("2030-12-01T12:00:00Z"),
    );
    expect(text).toContain(
      "Marcado: sexta, 6 de dezembro, às 14:00, com Caio Rocha, pela sala de vídeo https://sala.exemplo.test/caio.",
    );
    expect(text).toContain("Um dia antes eu lembro você.");
    expect(text).toContain("o escritório diz por aqui como o caso segue");
  });

  it("remind, say the case goes on, and call off", () => {
    const target = {
      ...meeting,
      org_id: "o",
      first_name: "Maria",
      window_open: true,
      is_case_lawyer: true,
      previous: null,
    };
    expect(wordOf(target, "reminder")).toBe(
      "Oi, Maria. Lembrete da sua conversa com Caio Rocha: sexta, 6 de dezembro, às 14:00, pela sala de vídeo https://sala.exemplo.test/caio.",
    );
    expect(wordOf(target, "go_on")).toBe(
      "Oi, Maria. Depois da conversa com Caio Rocha, o seu caso segue de onde parou.",
    );
    expect(cancelledText(meeting)).toContain("O seu caso segue parado");
  });
});
