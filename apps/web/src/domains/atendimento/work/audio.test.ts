import { describe, expect, it } from "vitest";
import { audioMime } from "./audio.ts";

describe("the type of an audio the model hears", () => {
  it("leaves out the parameters a voice message of the WhatsApp carries", () => {
    expect(audioMime("audio/ogg; codecs=opus")).toBe("audio/ogg");
    expect(audioMime("Audio/MPEG")).toBe("audio/mpeg");
    expect(audioMime("")).toBe("audio/ogg");
  });
});
