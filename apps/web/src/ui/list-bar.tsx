// The bar of every registration list (the product rule "every list has the same bar"; app-ux.md "Every registration is
// managed the same way"): the ready views and their counts, pills that scroll sideways on a phone instead of breaking
// into two lines; the search, sent in the request's body (a server action), never in the address, with no "Buscar"
// button apart from the field; "Filtrar" and "Ordenar", each a short list the page fills; "Exportar" only where the
// list exports; "Mais ações"; the filters in force as chips, each with its way out; and the "Novo" on the right, a
// button for one kind and a menu for several. A server component: a page draws it, and each list opens and closes on
// its own (MenuButton).
import {
  ArrowsDownUpIcon,
  CaretDownIcon,
  CheckIcon,
  DotsThreeIcon,
  DownloadSimpleIcon,
  FunnelIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  XIcon,
} from "@phosphor-icons/react/ssr";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClass } from "./button.tsx";
import { cn } from "./cn.ts";
import { MenuButton } from "./menu-button.tsx";
import { say } from "./words.ts";

/** A ready view of the list: its name, how many it holds and its address. */
export interface ListView {
  key: string;
  label: string;
  href: string;
  count?: number;
  current?: boolean;
}

/** A filter in force: what it says and the address of the list without it. */
export interface ListFilter {
  key: string;
  label: string;
  clearHref: string;
}

/** A way out of the list's page: a sort order, an export, a kind of "Novo". */
export interface ListLink {
  label: string;
  href: string;
  current?: boolean;
}

/** The "Novo": one kind is a button; several are a menu under the same label. */
export type ListNew = { label: string; href: string } | { label: string; items: ListLink[] };

export interface ListSearch {
  /** A server action: what is searched goes in the request's body, never in the address. */
  action: (data: FormData) => void | Promise<void>;
  /** The field's name, `q` when left out. */
  name?: string;
  /** What is being searched now, back in the field. */
  value?: string;
  placeholder?: string;
  /** What the search keeps of the list (the view, the page size), sent with it. */
  keep?: Readonly<Record<string, string>>;
}

const TOOL = "border-grey-200 bg-background-paper text-text-primary hover:bg-grey-25 h-11 gap-2 rounded-md border px-3";
const ITEM =
  "text-text-primary hover:bg-grey-25 flex min-h-11 items-center gap-2 rounded-md px-3 text-sm no-underline hover:text-text-primary";

export function ListBar({
  label,
  views,
  search,
  filter,
  sort,
  exports,
  more,
  filters,
  clearHref,
  create,
}: {
  /** The views' name to a reader ("As visões dos casos"). */
  label: string;
  views?: readonly ListView[];
  search?: ListSearch;
  /** What "Filtrar" opens: the page's own fields, in a form of its own. */
  filter?: ReactNode;
  sort?: readonly ListLink[];
  /** Where the list exports; left out, no "Exportar". */
  exports?: readonly ListLink[];
  /** What "Mais ações" opens. */
  more?: ReactNode;
  filters?: readonly ListFilter[];
  /** The list with no filter at all; shown beside the chips when more than one is in force. */
  clearHref?: string;
  create?: ListNew;
}) {
  const inForce = filters ?? [];
  return (
    <div className="flex flex-col gap-3">
      {views && views.length > 0 ? (
        <nav aria-label={label} className="-mx-1 overflow-x-auto px-1 pb-1">
          <ul className="flex w-max gap-2">
            {views.map((view) => (
              <li key={view.key}>
                <Link
                  href={view.href}
                  aria-current={view.current ? "page" : undefined}
                  className={cn(
                    "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap no-underline",
                    view.current
                      ? "border-primary bg-primary-tint text-text-primary"
                      : "border-grey-100 text-text-secondary-dark hover:bg-grey-25",
                  )}
                >
                  {view.label}
                  {view.count === undefined ? null : <span className="text-text-muted font-normal">{view.count}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {search ? (
          <form action={search.action} role="search" className="relative flex min-w-0 basis-full sm:flex-1 sm:basis-72">
            {Object.entries(search.keep ?? {}).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            <label className="contents">
              <span className="sr-only">{say("list.search")}</span>
              <input
                type="search"
                name={search.name ?? "q"}
                defaultValue={search.value}
                placeholder={search.placeholder}
                enterKeyHint="search"
                autoComplete="off"
                className="border-grey-200 bg-background-paper h-11 w-full min-w-0 rounded-md border pr-12 pl-3 text-base"
              />
            </label>
            <button
              type="submit"
              aria-label={say("list.search")}
              className="text-text-secondary-dark hover:text-text-primary absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center"
            >
              <MagnifyingGlassIcon size={18} aria-hidden />
            </button>
          </form>
        ) : null}
        {filter ? (
          <MenuButton
            label={inForce.length > 0 ? say("list.filter_count", { count: inForce.length }) : undefined}
            trigger={
              <>
                <FunnelIcon size={18} aria-hidden />
                <span className="sr-only sm:not-sr-only">{say("list.filter")}</span>
                {inForce.length > 0 ? (
                  <span aria-hidden className="bg-primary-tint rounded-full px-2 text-xs font-semibold">
                    {inForce.length}
                  </span>
                ) : null}
              </>
            }
            buttonClassName={TOOL}
            panelClassName="left-0 mt-2 w-80 max-w-[calc(100vw-2rem)] gap-3 p-4"
          >
            {filter}
          </MenuButton>
        ) : null}
        {sort && sort.length > 0 ? (
          <MenuButton
            trigger={
              <>
                <ArrowsDownUpIcon size={18} aria-hidden />
                <span className="sr-only sm:not-sr-only">{say("list.sort")}</span>
              </>
            }
            buttonClassName={TOOL}
            panelClassName="left-0 mt-2 w-60 p-1.5"
          >
            {sort.map((option) => (
              <Link
                key={option.href}
                href={option.href}
                aria-current={option.current ? "true" : undefined}
                className={ITEM}
              >
                <span className="flex-1">{option.label}</span>
                {option.current ? <CheckIcon size={16} aria-hidden className="text-primary" /> : null}
              </Link>
            ))}
          </MenuButton>
        ) : null}
        {exports?.length === 1 && exports[0] ? (
          <a href={exports[0].href} download className={cn("flex items-center", TOOL)}>
            <DownloadSimpleIcon size={18} aria-hidden />
            <span className="sr-only sm:not-sr-only">{say("list.export")}</span>
          </a>
        ) : null}
        {exports && exports.length > 1 ? (
          <MenuButton
            trigger={
              <>
                <DownloadSimpleIcon size={18} aria-hidden />
                <span className="sr-only sm:not-sr-only">{say("list.export")}</span>
              </>
            }
            buttonClassName={TOOL}
            panelClassName="left-0 mt-2 w-60 p-1.5"
          >
            {exports.map((option) => (
              <a key={option.href} href={option.href} download className={ITEM}>
                {option.label}
              </a>
            ))}
          </MenuButton>
        ) : null}
        {more ? (
          <MenuButton
            label={say("list.more")}
            trigger={<DotsThreeIcon size={20} weight="bold" aria-hidden />}
            buttonClassName={cn(TOOL, "w-11 justify-center px-0")}
            panelClassName="left-0 mt-2 w-64 p-1.5"
          >
            {more}
          </MenuButton>
        ) : null}
        {create ? <New create={create} /> : null}
      </div>
      {inForce.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-text-secondary-dark text-sm">{say("list.active")}</span>
          <ul className="flex flex-wrap gap-2">
            {inForce.map((f) => (
              <li key={f.key}>
                <Link
                  href={f.clearHref}
                  aria-label={say("list.remove", { label: f.label })}
                  className="bg-grey-50 text-text-primary hover:bg-grey-100 inline-flex h-9 items-center gap-1.5 rounded-full pr-2.5 pl-3 text-xs font-semibold no-underline"
                >
                  {f.label}
                  <XIcon size={12} aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          {inForce.length > 1 && clearHref ? (
            <Link href={clearHref} className="text-primary text-sm">
              {say("list.clear")}
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The "Novo" on the right of the bar: a button for one kind, a menu for several. */
function New({ create }: { create: ListNew }) {
  if ("href" in create) {
    return (
      <Link href={create.href} className={buttonClass("primary", "md", "ml-auto")}>
        <PlusIcon size={18} aria-hidden />
        {create.label}
      </Link>
    );
  }
  return (
    <div className="ml-auto">
      <MenuButton
        trigger={
          <>
            <PlusIcon size={18} aria-hidden />
            {create.label}
            <CaretDownIcon size={14} aria-hidden />
          </>
        }
        buttonClassName={buttonClass("primary")}
        panelClassName="right-0 mt-2 w-64 p-1.5"
      >
        {create.items.map((item) => (
          <Link key={item.href} href={item.href} className={ITEM}>
            {item.label}
          </Link>
        ))}
      </MenuButton>
    </div>
  );
}
