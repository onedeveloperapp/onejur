"use server";

// The acts of the Conteúdo (parity MK-039, MK-045 to MK-047, MK-052): the settings, the "Agora não" of the first time,
// a piece approved, changed, published, its art asked now or again, or out of the board, and the theme of the firm's
// arts, each through the marketing domain's commands, which the database checks again. The page, the home and the agenda read again after one, and the live mark
// `conteudo` moves the others' screens.
import { revalidatePath } from "next/cache";
import {
  approveContentPiece,
  askContentArt,
  changeContentPiece,
  declineContent,
  dropContentPiece,
  publishContentPiece,
  saveArtTheme,
  saveContentSettings,
} from "../../../../../domains/marketing/index.ts";

type Settled = { code: string | null };

function settled(result: { ok: true } | { ok: false; code: string }): Settled {
  if (!result.ok) return { code: result.code };
  revalidatePath("/marketing/conteudo");
  revalidatePath("/inicio");
  revalidatePath("/agenda");
  return { code: null };
}

export async function saveSettingsAction(input: {
  instagram: string | null;
  linkedin: string | null;
  youtube: string | null;
  perWeek: number;
  approvers: "any_lawyer" | "listed";
  approverIds: string[];
  areaIds: string[] | null;
}): Promise<Settled> {
  return settled(await saveContentSettings(input));
}

export async function declineContentAction(): Promise<Settled> {
  return settled(await declineContent({}));
}

export async function approvePieceAction(piece: string, hash: string): Promise<Settled> {
  return settled(await approveContentPiece({ piece, hash }));
}

export async function changePieceAction(piece: string, _value?: string, note?: string): Promise<Settled> {
  return settled(await changeContentPiece({ piece, note: note ?? "" }));
}

export async function publishPieceAction(piece: string, link: string): Promise<Settled> {
  return settled(await publishContentPiece({ piece, link }));
}

export async function askArtAction(piece: string): Promise<Settled> {
  return settled(await askContentArt({ piece }));
}

export async function artThemeAction(piece: string, theme: "claro" | "escuro" | "marca" | null): Promise<Settled> {
  return settled(await saveArtTheme({ theme, piece }));
}

export async function dropPieceAction(piece: string): Promise<Settled> {
  return settled(await dropContentPiece({ piece }));
}
