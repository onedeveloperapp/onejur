// The type an audio is reserved under (parity CA-030): browsers name the same sound in many ways (audio/x-m4a,
// audio/mp3) or not at all, so the file's extension speaks first and the browser's word second. The worker measures
// the bytes anyway: this only has to get the reservation right.
export const AUDIO_ACCEPT = "audio/*,.ogg,.oga,.opus,.mp3,.m4a,.aac,.amr";

const BY_EXTENSION: Readonly<Record<string, string>> = {
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/ogg",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  amr: "audio/amr",
};

const ALIASES: Readonly<Record<string, string>> = {
  "audio/opus": "audio/ogg",
  "audio/mp3": "audio/mpeg",
  "audio/x-m4a": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/x-aac": "audio/aac",
  "audio/vnd.dlna.adts": "audio/aac",
};

export function audioType(name: string, browser: string): string {
  const extension = /\.([a-z0-9]+)$/iu.exec(name)?.[1]?.toLowerCase();
  if (extension && BY_EXTENSION[extension]) return BY_EXTENSION[extension];
  const said = browser.toLowerCase();
  return ALIASES[said] ?? (said || "application/octet-stream");
}
