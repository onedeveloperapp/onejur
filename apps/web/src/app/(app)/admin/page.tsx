// The console opens on the firms (parity OP-002); the overview of the platform's numbers (OP-004) takes this address
// when billing gives it numbers to show.
import { redirect } from "next/navigation";

export default function AdminHome() {
  redirect("/admin/escritorios");
}
