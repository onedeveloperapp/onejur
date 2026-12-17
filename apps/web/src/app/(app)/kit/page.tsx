// The kit's page (docs/PLANO.md F0): only in development, never published (it answers only where KIT_PAGE=on). It
// draws every part of the kit in the states the owner approved on the canvas (D2), inside the frame, with invented
// data and no session, so the CI measures the frame's JavaScript on it. A screen that draws itself again when another
// tab changes the data is the home, in the real frame.
import {
  BellIcon,
  CalendarCheckIcon,
  ChatCircleDotsIcon,
  ChatsCircleIcon,
  ClockIcon,
  FileTextIcon,
  FlagIcon,
  FolderIcon,
  GearIcon,
  HouseIcon,
  PaperPlaneRightIcon,
  SunIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react/ssr";
import { notFound } from "next/navigation";
import { LiveRoot } from "../../../infra/live/live-root.tsx";
import { AttentionList } from "../../../ui/attention-list.tsx";
import { Avatar } from "../../../ui/avatar.tsx";
import { Badge } from "../../../ui/badge.tsx";
import { Button, ButtonLink } from "../../../ui/button.tsx";
import { Card, CardTitle, SectionTitle } from "../../../ui/card.tsx";
import { CardFailed } from "../../../ui/card-failed.tsx";
import { Chip } from "../../../ui/chip.tsx";
import { EmptyState } from "../../../ui/empty-state.tsx";
import { DRAWING_NAMES, Illustration } from "../../../ui/illustrations.tsx";
import { Field } from "../../../ui/field.tsx";
import { LiveLine } from "../../../ui/live-line.tsx";
import { liveWords } from "../../../ui/live-words.ts";
import { Logo } from "../../../ui/logo.tsx";
import { NavLink } from "../../../ui/nav-link.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { NumberCard } from "../../../ui/number-card.tsx";
import { PageHeader } from "../../../ui/page-header.tsx";
import { Shell } from "../../../ui/shell.tsx";
import { CardSkeleton } from "../../../ui/skeleton.tsx";
import { ProgressNow, ProgressSteps, type ProgressStep } from "../../../ui/progress-steps.tsx";
import { StateLine } from "../../../ui/state-line.tsx";
import { renderedNow } from "../../../ui/time.ts";
import { say } from "../../../ui/words.ts";

export const dynamic = "force-dynamic";
export const metadata = { title: "O kit", robots: { index: false } };

const MENU = [
  { href: "/kit", label: "Início", icon: HouseIcon },
  { href: "/kit#hoje", label: "Hoje", icon: SunIcon },
  { href: "/kit#casos", label: "Casos", icon: FolderIcon },
  { href: "/kit#atendimento", label: "Atendimento", icon: ChatsCircleIcon },
  { href: "/kit#prazos", label: "Prazos e audiências", icon: ClockIcon },
  { href: "/kit#agenda", label: "Agenda", icon: CalendarCheckIcon },
  { href: "/kit#configuracoes", label: "Configurações", icon: GearIcon },
];

const KIT_STEPS: ProgressStep[] = [
  { key: "a", label: "Entrada", state: "done", icon: <ChatCircleDotsIcon size={16} /> },
  { key: "b", label: "Documentos", state: "done", icon: <FolderIcon size={16} /> },
  { key: "c", label: "Conferência", state: "current", icon: <FileTextIcon size={16} /> },
  { key: "d", label: "Envio", state: "next", icon: <PaperPlaneRightIcon size={16} /> },
  { key: "e", label: "Encerrado", state: "next", icon: <FlagIcon size={16} /> },
];

export default function Kit() {
  if (process.env.KIT_PAGE !== "on") notFound();
  const now = renderedNow();
  const words = liveWords();
  return (
    <LiveRoot
      url={null}
      publishableKey={null}
      token={null}
      org={null}
      always={[]}
      initial={{ firm: {}, worker_late: false, platform: 0 }}
      renderedAt={now}
    >
      <Shell
        brand={<Logo />}
        menuLabel={say("menu")}
        skipLabel={say("skip")}
        menu={MENU.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <NavLink href={href}>
              <Icon size={20} aria-hidden />
              {label}
            </NavLink>
          </li>
        ))}
        header={
          <header className="border-grey-100 bg-background-paper flex items-center justify-between gap-4 border-b px-4 py-3 md:px-8 md:py-4">
            <span className="text-text-muted min-w-0 truncate text-base">Escritório Exemplo de Advocacia</span>
            <div className="flex shrink-0 items-center gap-3">
              <a
                href="#espera"
                aria-label="O que espera você: 3"
                className="border-grey-200 bg-background-paper text-text-primary hover:bg-grey-25 hover:text-text-primary relative inline-flex size-11 items-center justify-center rounded-md border"
              >
                <BellIcon size={20} aria-hidden />
                <Badge count={3} corner />
              </a>
              <Avatar name="Ana Exemplo" />
            </div>
          </header>
        }
        notices={
          <div className="px-4 pt-4 md:px-8">
            <Notice tone="warning" icon={<ClockIcon size={18} />}>
              {say("worker_late")}
            </Notice>
          </div>
        }
      >
        <PageHeader
          title="O kit"
          hint="Os componentes sobre os tokens de hoje, nos estados que o dono aprovou no canvas. Só existe em desenvolvimento."
          aside={<LiveLine words={words} demo={{ checkedAt: now, failing: false }} />}
        />

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardTitle>PageHeader e InfoHint</CardTitle>
            <PageHeader
              title="Casos"
              hint="Cada caso do escritório, com o que espera de cada pessoa. O OneJur abre o caso quando o cliente diz sim no WhatsApp."
              aside={<Button>Importar carteira</Button>}
            />
          </Card>

          <Card>
            <CardTitle>Button, Field, Chip e Badge</CardTitle>
            <div className="flex flex-wrap gap-3">
              <Button>Salvar</Button>
              <Button variant="outline">Cancelar</Button>
              <ButtonLink href="/kit#casos" variant="text">
                Ver todos
              </ButtonLink>
            </div>
            <Field
              name="cpf"
              label="CPF do cliente"
              defaultValue="529.982.247-25"
              hint="Só os números ou com os pontos."
            />
            <Field name="telefone" label="Telefone" defaultValue="(62) 9" error="O número está incompleto." />
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone="primary">Com o escritório</Chip>
              <Chip tone="warning">Com o cliente</Chip>
              <Chip tone="info">Com o OneJur</Chip>
              <Badge count={3} />
            </div>
          </Card>

          <Card>
            <CardTitle>LiveLine: conferido às</CardTitle>
            <LiveLine words={words} demo={{ checkedAt: now, failing: false }} />
            <LiveLine words={words} demo={{ checkedAt: now - 120_000, failing: true }} />
            <Notice tone="warning" icon={<ClockIcon size={18} />}>
              {say("worker_late")}
            </Notice>
          </Card>

          <Card>
            <CardTitle>StateLine: o OneJur está fazendo</CardTitle>
            <StateLine doing="O OneJur está lendo os documentos que chegaram" progress="2 de 3 lidos" />
            <p className="text-text-secondary-dark text-sm">
              A linha diz o andamento e não segura a tela: o que não mexe nos documentos continua livre.
            </p>
          </Card>
        </div>

        <SectionTitle>O caminho de alguma coisa: as etapas e com quem está agora</SectionTitle>
        <Card>
          <CardTitle>ProgressSteps e ProgressNow</CardTitle>
          <ProgressSteps
            steps={KIT_STEPS}
            words={{
              label: "O caminho do pedido",
              states: { done: "concluída", current: "em andamento", next: "a seguir", stopped: "parou aqui" },
              compact: "Etapa 3 de 5: Conferência",
              show: "Ver as etapas",
            }}
          />
          <ProgressNow
            tone="waiting"
            lead="Com o escritório."
            text="A conferência espera um advogado."
            aside="Desde 10/12/2026"
          />
        </Card>

        <SectionTitle>Um cartão: carregando, lido, falhou, vazio</SectionTitle>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
          <CardSkeleton title="Audiências" />
          <NumberCard title="Prazos desta semana" value={7} line="2 vencem amanhã" />
          <CardFailed title="Prazos desta semana" what="os prazos" />
          <Card className="p-5">
            <EmptyState
              illustration="prazos"
              title="Nenhum prazo nesta semana"
              line="O OneJur conta cada prazo assim que a publicação chega."
              action={
                <ButtonLink href="/kit" variant="outline" size="sm">
                  Ver publicações
                </ButtonLink>
              }
            />
          </Card>
        </div>

        <SectionTitle>Uma seção larga sem nada: o desenho ao lado das palavras</SectionTitle>
        <Card>
          <EmptyState
            illustration="numeros"
            layout="row"
            title="Nenhuma meta para dezembro"
            line="Com uma meta, o OneJur mostra quanto falta a cada dia do mês."
            action={
              <ButtonLink href="/kit" variant="outline" size="sm">
                Definir uma meta
              </ButtonLink>
            }
          />
        </Card>

        <SectionTitle>Os 12 desenhos, um por região da tela</SectionTitle>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
          {DRAWING_NAMES.map((name) => (
            <Card key={name} className="items-center p-5">
              <Illustration name={name} size={96} />
              <p className="text-text-secondary-dark text-sm">{name}</p>
            </Card>
          ))}
        </div>

        <Card id="espera">
          <CardTitle aside="Chega primeiro">AttentionList: o que espera você</CardTitle>
          <AttentionList
            items={[
              {
                id: 1,
                title: "Aprovar a petição de Maria Exemplo",
                line: "Caso 2099-014 · escrita pelo OneJur há 20 minutos",
                due: { label: "Hoje" },
                tone: "warning",
                icon: <FileTextIcon size={18} weight="bold" />,
                href: "/kit#casos",
                action: "Ler a petição",
              },
              {
                id: 2,
                title: "Conferir a procuração recusada pelo cliente",
                line: "Caso 2099-021 · o cliente disse por quê",
                due: { label: "Ontem", late: true },
                tone: "error",
                icon: <WarningCircleIcon size={18} weight="bold" />,
                href: "/kit#casos",
              },
              {
                id: 3,
                title: "Responder a pergunta do cliente que o OneJur não sabe",
                line: "Atendimento · há 1 hora",
                tone: "primary",
                icon: <ChatsCircleIcon size={18} weight="bold" />,
                href: "/kit#atendimento",
                action: "Abrir a conversa",
              },
            ]}
          />
        </Card>
      </Shell>
    </LiveRoot>
  );
}
