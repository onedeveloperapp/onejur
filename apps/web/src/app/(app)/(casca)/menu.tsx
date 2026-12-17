// The menu of the logged area (docs/PLANO.md 4.6). An item enters with its page: a link to a page that does not exist
// yet would be a dead end. F1 and the domains after it add theirs (Hoje, Casos, Atendimento, Prazos e audiências,
// Agenda, Configurações, as the approved canvas draws them; F12 its Marketing, which opens on the Funil). The drawer of
// what waits opens over a page at /espera, and the mark stays on the page under it. "Financeiro" only to who reads the
// firm's books (FI-002), "Números" and "Controladoria" only to who reads them (F11, TR-051, TR-054), as the viewer
// says on every request. The pages are data, so the frame names on a phone's button the page the person is on.
import {
  AddressBookIcon,
  BooksIcon,
  BriefcaseIcon,
  CalendarBlankIcon,
  ChartBarIcon,
  ChatsCircleIcon,
  ClockIcon,
  CurrencyCircleDollarIcon,
  GearIcon,
  HouseIcon,
  KanbanIcon,
  ListChecksIcon,
  MegaphoneIcon,
  NewspaperIcon,
  StackIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react/ssr";
import type { ComponentType } from "react";
import { NavLink } from "../../../ui/nav-link.tsx";
import { say } from "../../../ui/words.ts";

const OVER = ["/espera"] as const;

type Icon = ComponentType<{ size?: number; "aria-hidden"?: boolean }>;

export interface MenuPage {
  href: string;
  label: string;
  icon: Icon;
}

/** The menu's pages, in their order, for who reads: the books, the numbers and the control only to who reads them. */
export function menuPages({
  books = false,
  numbers = false,
  control = false,
}: {
  books?: boolean;
  numbers?: boolean;
  control?: boolean;
}): MenuPage[] {
  const page = (href: string, key: Parameters<typeof say>[0], icon: Icon): MenuPage => ({
    href,
    label: say(key),
    icon,
  });
  return [
    page("/inicio", "frame.menu.inicio", HouseIcon),
    page("/casos", "frame.menu.casos", BriefcaseIcon),
    page("/publicacoes", "frame.menu.publicacoes", NewspaperIcon),
    page("/prazos", "frame.menu.prazos", ClockIcon),
    page("/agenda?modo=mes", "frame.menu.agenda", CalendarBlankIcon),
    page("/tarefas", "frame.menu.tarefas", ListChecksIcon),
    page("/protocolo", "frame.menu.protocolo", StackIcon),
    page("/atendimento", "frame.menu.atendimento", ChatsCircleIcon),
    page("/marketing", "frame.menu.marketing", MegaphoneIcon),
    page("/pessoas", "frame.menu.pessoas", AddressBookIcon),
    page("/biblioteca", "frame.menu.biblioteca", BooksIcon),
    ...(books ? [page("/financeiro", "frame.menu.financeiro", CurrencyCircleDollarIcon)] : []),
    ...(numbers ? [page("/numeros", "frame.menu.numeros", ChartBarIcon)] : []),
    ...(control ? [page("/controladoria", "frame.menu.controladoria", KanbanIcon)] : []),
    page("/equipe", "frame.menu.equipe", UsersThreeIcon),
    page("/settings", "frame.menu.configuracoes", GearIcon),
  ];
}

export function Menu({ pages }: { pages: readonly MenuPage[] }) {
  return (
    <>
      {pages.map(({ href, label, icon: PageIcon }) => (
        <li key={href}>
          <NavLink href={href} over={OVER}>
            <PageIcon size={20} aria-hidden />
            {label}
          </NavLink>
        </li>
      ))}
    </>
  );
}
