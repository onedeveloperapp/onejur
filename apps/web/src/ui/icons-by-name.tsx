// The icons whose name is data (.claude/rules/icons.md): a kind of attention names its icon in the database
// (ref.attention_kinds.icon), so the name is looked up here, on the server only. A client component never imports this
// file, since it would ship every icon below; an icon a screen draws by itself is imported by name where it is drawn.
// A domain that adds a kind with a new icon adds its name here.
import {
  ArticleIcon,
  BellIcon,
  CalendarCheckIcon,
  ChatCircleIcon,
  CheckSquareIcon,
  ClockIcon,
  CurrencyCircleDollarIcon,
  DotOutlineIcon,
  FileTextIcon,
  FunnelIcon,
  GavelIcon,
  GearIcon,
  GlobeIcon,
  LifebuoyIcon,
  NewspaperIcon,
  UserIcon,
  UsersIcon,
} from "@phosphor-icons/react/ssr";
import type { ComponentType } from "react";

type IconComponent = ComponentType<{ size?: number; weight?: "regular" | "bold" | "fill"; "aria-hidden"?: boolean }>;

const BY_NAME: Readonly<Record<string, IconComponent>> = {
  aviso: BellIcon,
  audiencia: GavelIcon,
  agenda: CalendarCheckIcon,
  configuracao: GearIcon,
  conversa: ChatCircleIcon,
  dinheiro: CurrencyCircleDollarIcon,
  documento: FileTextIcon,
  equipe: UsersIcon,
  funil: FunnelIcon,
  peca: ArticleIcon,
  pessoa: UserIcon,
  publicacao: NewspaperIcon,
  prazo: ClockIcon,
  site: GlobeIcon,
  suporte: LifebuoyIcon,
  tarefa: CheckSquareIcon,
};

export const ICON_NAMES = Object.keys(BY_NAME);

/** The icon a name in the data stands for, or a neutral dot when the name is not known yet. */
export function IconByName({ name, size = 18 }: { name: string; size?: number }) {
  const Icon = BY_NAME[name] ?? DotOutlineIcon;
  return <Icon size={size} weight="bold" aria-hidden />;
}
