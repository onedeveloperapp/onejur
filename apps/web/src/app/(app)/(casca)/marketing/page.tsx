// Marketing opens on the Funil (docs/PLANO.md F12): the menu's link names the whole area, so each page under it keeps
// the mark, and the Funil is its first page.
import { redirect } from "next/navigation";

export default function MarketingPage(): never {
  redirect("/marketing/funil");
}
