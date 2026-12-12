// The one door of the attendance (docs/PLANO.md 5.1): another domain, a page or a route imports only this.
export {
  connectWhatsappSimulator,
  disconnectWhatsapp,
  holdConversation,
  receiveDelivery,
  sendMessage,
  simulateClient,
} from "./commands.ts";
export {
  INBOX_VIEWS,
  readInbox,
  readWhatsapp,
  readWhatsappSimulator,
  type ConversationRow,
  type InboxView,
  type SimulatorThread,
  type Thread,
  type ThreadMessage,
  type WhatsAppNumber,
  type WhatsAppView,
} from "./queries.ts";
export {
  has as atendimentoHas,
  hour as atendimentoHour,
  phone as atendimentoPhone,
  refusals as atendimentoRefusals,
  t as atendimentoWords,
  when as atendimentoWhen,
} from "./views/words.ts";
