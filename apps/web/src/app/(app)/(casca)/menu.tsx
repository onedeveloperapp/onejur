// The menu of the logged area (docs/PLANO.md 4.6). An item enters with its page: a link to a page that does not exist
// yet would be a dead end. F1 and the domains after it add theirs (Hoje, Casos, Atendimento, Prazos e audiências,
// Agenda, Configurações, as the approved canvas draws them; F12 its Marketing, which opens on the Funil). The drawer of
// what waits opens over a page at /espera, and the mark stays on the page under it. "Financeiro" only to who reads the
// firm's books (FI-002), "Números" and "Controladoria" only to who reads them (F11, TR-051, TR-054), as the viewer
// says on every request.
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
import { NavLink } from "../../../ui/nav-link.tsx";
import { say } from "../../../ui/words.ts";

const OVER = ["/espera"] as const;

export function Menu({
  books = false,
  numbers = false,
  control = false,
}: {
  books?: boolean;
  numbers?: boolean;
  control?: boolean;
}) {
  return (
    <>
      <li>
        <NavLink href="/inicio" over={OVER}>
          <HouseIcon size={20} aria-hidden />
          {say("frame.menu.inicio")}
        </NavLink>
      </li>
      <li>
        <NavLink href="/casos" over={OVER}>
          <BriefcaseIcon size={20} aria-hidden />
          {say("frame.menu.casos")}
        </NavLink>
      </li>
      <li>
        <NavLink href="/publicacoes" over={OVER}>
          <NewspaperIcon size={20} aria-hidden />
          {say("frame.menu.publicacoes")}
        </NavLink>
      </li>
      <li>
        <NavLink href="/prazos" over={OVER}>
          <ClockIcon size={20} aria-hidden />
          {say("frame.menu.prazos")}
        </NavLink>
      </li>
      <li>
        <NavLink href="/agenda?modo=mes" over={OVER}>
          <CalendarBlankIcon size={20} aria-hidden />
          {say("frame.menu.agenda")}
        </NavLink>
      </li>
      <li>
        <NavLink href="/tarefas" over={OVER}>
          <ListChecksIcon size={20} aria-hidden />
          {say("frame.menu.tarefas")}
        </NavLink>
      </li>
      <li>
        <NavLink href="/protocolo" over={OVER}>
          <StackIcon size={20} aria-hidden />
          {say("frame.menu.protocolo")}
        </NavLink>
      </li>
      <li>
        <NavLink href="/atendimento" over={OVER}>
          <ChatsCircleIcon size={20} aria-hidden />
          {say("frame.menu.atendimento")}
        </NavLink>
      </li>
      <li>
        <NavLink href="/marketing" over={OVER}>
          <MegaphoneIcon size={20} aria-hidden />
          {say("frame.menu.marketing")}
        </NavLink>
      </li>
      <li>
        <NavLink href="/pessoas" over={OVER}>
          <AddressBookIcon size={20} aria-hidden />
          {say("frame.menu.pessoas")}
        </NavLink>
      </li>
      <li>
        <NavLink href="/biblioteca" over={OVER}>
          <BooksIcon size={20} aria-hidden />
          {say("frame.menu.biblioteca")}
        </NavLink>
      </li>
      {books ? (
        <li>
          <NavLink href="/financeiro" over={OVER}>
            <CurrencyCircleDollarIcon size={20} aria-hidden />
            {say("frame.menu.financeiro")}
          </NavLink>
        </li>
      ) : null}
      {numbers ? (
        <li>
          <NavLink href="/numeros" over={OVER}>
            <ChartBarIcon size={20} aria-hidden />
            {say("frame.menu.numeros")}
          </NavLink>
        </li>
      ) : null}
      {control ? (
        <li>
          <NavLink href="/controladoria" over={OVER}>
            <KanbanIcon size={20} aria-hidden />
            {say("frame.menu.controladoria")}
          </NavLink>
        </li>
      ) : null}
      <li>
        <NavLink href="/equipe" over={OVER}>
          <UsersThreeIcon size={20} aria-hidden />
          {say("frame.menu.equipe")}
        </NavLink>
      </li>
      <li>
        <NavLink href="/settings" over={OVER}>
          <GearIcon size={20} aria-hidden />
          {say("frame.menu.configuracoes")}
        </NavLink>
      </li>
    </>
  );
}
