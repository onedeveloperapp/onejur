// The words a LiveLine shows, said on the server for the island (words.ts).
import type { LiveLineWords } from "./live-line.tsx";
import { template } from "./words.ts";

export function liveWords(): LiveLineWords {
  return {
    checked: template("live.checked"),
    failing: template("live.failing"),
    retry: template("retry"),
    busy: template("retry.busy"),
  };
}
