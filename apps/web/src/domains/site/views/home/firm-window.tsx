// The whole system at a glance, the figure of the home's top (parity SP-001, SP-015): the firm's menu as a rail of
// icons with the mark on top (D12), the search, the numbers of the month, the cases on the board by step, each with who
// has it, and beside them only what waits for a person today. Every part stands for a screen the product has, and
// nothing here is to be read closely: the board is seen, not read. A picture: one name for a screen reader, nothing
// inside it to focus and no heading in the page's outline. On a phone the window has a drawing of its own: no rail, two
// columns of the board and no panel beside it. Server component.
import {
  AddressBookIcon,
  BellIcon,
  BooksIcon,
  BriefcaseIcon,
  CalendarBlankIcon,
  ChatsCircleIcon,
  ClockIcon,
  HouseIcon,
  MagnifyingGlassIcon,
  NewspaperIcon,
  PlusIcon,
  StackIcon,
} from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import { cn } from "../../../../ui/cn.ts";
import { Logo } from "../../../../ui/logo.tsx";
import { ProductFrame } from "./composition.tsx";
import { HUE, type Hue } from "./tone.ts";

export interface WindowNumber {
  icon: ReactNode;
  hue: Hue;
  label: string;
  value: string;
  delta?: string;
}

export interface WindowCase {
  seq: number;
  client: string;
  days: string;
  holder: string;
  holderHue: Hue;
}

export interface WindowColumn {
  key: string;
  label: string;
  total: string;
  cases: WindowCase[];
}

export interface WindowWaitingGroup {
  title: string;
  items: { icon: ReactNode; hue: Hue; text: string }[];
}

/** The menu of the logged area as the product draws it, in its own order, the cases' page marked. */
const RAIL = [
  { key: "inicio", icon: <HouseIcon size={18} /> },
  { key: "casos", icon: <BriefcaseIcon size={18} />, current: true },
  { key: "publicacoes", icon: <NewspaperIcon size={18} /> },
  { key: "prazos", icon: <ClockIcon size={18} /> },
  { key: "agenda", icon: <CalendarBlankIcon size={18} /> },
  { key: "protocolo", icon: <StackIcon size={18} /> },
  { key: "atendimento", icon: <ChatsCircleIcon size={18} /> },
  { key: "pessoas", icon: <AddressBookIcon size={18} /> },
  { key: "biblioteca", icon: <BooksIcon size={18} /> },
];

export function FirmWindow({
  label,
  sample,
  search,
  add,
  numbers,
  boardTitle,
  columns,
  waitingTitle,
  waiting,
}: {
  label: string;
  /** The tag on the window's own address bar: the data are invented. */
  sample: string;
  search: string;
  add: string;
  numbers: readonly WindowNumber[];
  boardTitle: string;
  columns: readonly WindowColumn[];
  waitingTitle: string;
  waiting: readonly WindowWaitingGroup[];
}) {
  return (
    <div data-figura="janela-do-sistema" role="img" aria-label={label} className="text-left">
      <ProductFrame address={sample}>
        <div className="bg-background flex">
          <div className="border-grey-100 bg-background-paper hidden w-14 flex-none flex-col items-center gap-1 border-r py-3 md:flex">
            <span className="mb-2 flex h-9 items-center">
              <Logo variant="mark" className="size-7" />
            </span>
            {RAIL.map((item) => (
              <span
                key={item.key}
                className={cn(
                  "flex size-9 items-center justify-center rounded-lg",
                  item.current ? "bg-primary/10 text-primary" : "text-text-secondary",
                )}
              >
                {item.icon}
              </span>
            ))}
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-3 p-3 sm:gap-4 sm:p-4 md:p-5 md:pb-7">
            <div className="flex items-center gap-2">
              <span className="border-grey-100 bg-background-paper text-text-secondary flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border px-3 text-xs md:max-w-sm">
                <MagnifyingGlassIcon size={16} className="flex-none" />
                <span className="truncate">{search}</span>
              </span>
              <span className="flex-1 max-md:hidden" />
              <span className="bg-primary-fill text-text-contrast flex h-9 flex-none items-center gap-1.5 rounded-lg px-3 text-xs font-bold max-sm:hidden">
                <PlusIcon size={14} weight="bold" />
                {add}
              </span>
              <span className="border-grey-100 bg-background-paper text-text-secondary relative flex size-9 flex-none items-center justify-center rounded-lg border">
                <BellIcon size={16} />
                <span className="bg-accent-4 absolute top-1.5 right-1.5 size-2 rounded-full" />
              </span>
            </div>

            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
              {numbers.map((number) => (
                <li
                  key={number.label}
                  className="border-grey-100 bg-background-paper flex min-w-0 flex-col gap-1 rounded-xl border p-2.5 sm:p-3"
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        "flex size-7 flex-none items-center justify-center rounded-lg max-sm:hidden",
                        HUE[number.hue].soft,
                        HUE[number.hue].text,
                      )}
                    >
                      {number.icon}
                    </span>
                    <span className="text-text-secondary truncate text-xs font-semibold">{number.label}</span>
                  </span>
                  <span className="flex items-baseline gap-2">
                    <span className="text-text-primary text-xl font-bold tabular-nums sm:text-2xl">{number.value}</span>
                    {number.delta ? (
                      <span className="bg-success-tint text-text-primary rounded-full px-1.5 py-0.5 text-xs font-semibold">
                        {number.delta}
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>

            <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_14.5rem] lg:gap-4">
              <div className="flex min-w-0 flex-col gap-2">
                <span className="text-text-primary text-sm font-bold">{boardTitle}</span>
                <ul className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {columns.map((column, index) => (
                    <li
                      key={column.key}
                      className={cn(
                        "bg-grey-25 flex min-w-0 flex-col gap-1.5 rounded-xl p-1.5",
                        // A phone holds two columns, a tablet three, and the rest of the way shows from a laptop on.
                        index >= 2 && "max-sm:hidden",
                        index >= 3 && "max-md:hidden",
                        index >= 4 && "max-lg:hidden",
                      )}
                    >
                      <span className="flex items-center justify-between gap-1 px-1 pt-0.5 text-xs font-bold">
                        <span className="text-text-primary truncate">{column.label}</span>
                        <span className="text-text-secondary tabular-nums">{column.total}</span>
                      </span>
                      {column.cases.map((item, position) => (
                        <span
                          key={item.seq}
                          className={cn(
                            "border-grey-100 bg-background-paper flex min-w-0 flex-col gap-0.5 rounded-lg border p-2",
                            position === 2 && "max-sm:hidden",
                          )}
                        >
                          <span className="text-text-secondary flex justify-between gap-1 text-xs tabular-nums">
                            <span>#{item.seq}</span>
                            <span className="truncate">{item.days}</span>
                          </span>
                          <span className="text-text-primary truncate text-xs font-bold">{item.client}</span>
                          <span className="text-text-secondary flex min-w-0 items-center gap-1.5 text-xs">
                            <span className={cn("size-1.5 flex-none rounded-full", HUE[item.holderHue].dot)} />
                            <span className="truncate">{item.holder}</span>
                          </span>
                        </span>
                      ))}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-grey-100 bg-background-paper hidden flex-col gap-3 self-start rounded-xl border p-3 lg:flex">
                <span className="text-text-primary flex items-center gap-1.5 text-sm font-bold">
                  <BellIcon size={16} className="text-text-secondary" />
                  {waitingTitle}
                </span>
                {waiting.map((group) => (
                  <div key={group.title} className="flex flex-col gap-1.5">
                    <span className="text-text-secondary text-xs font-semibold">{group.title}</span>
                    {group.items.map((item) => (
                      <span key={item.text} className="flex items-center gap-2">
                        <span
                          className={cn(
                            "flex size-6 flex-none items-center justify-center rounded-md",
                            HUE[item.hue].soft,
                            HUE[item.hue].text,
                          )}
                        >
                          {item.icon}
                        </span>
                        <span className="text-text-primary min-w-0 text-xs leading-4 font-semibold">{item.text}</span>
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </ProductFrame>
    </div>
  );
}
