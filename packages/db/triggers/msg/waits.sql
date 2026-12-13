-- The client's waits follow the messages, who holds the conversation, OneJur calling a person and the client asking to
-- stop (parity AT-052; private.waits_*), and each message of the firm says whether it answers (private.messages_reply).
drop trigger if exists messages_reply on msg.messages;
create trigger messages_reply before insert on msg.messages
  for each row execute function private.messages_reply();
drop trigger if exists messages_waits on msg.messages;
create trigger messages_waits after insert on msg.messages
  for each row execute function private.waits_message();
drop trigger if exists conversations_waits on msg.conversations;
create trigger conversations_waits after update of holder on msg.conversations
  for each row execute function private.waits_holder();
drop trigger if exists flow_waits on msg.conversation_flow;
create trigger flow_waits after insert or update of waits_team_since on msg.conversation_flow
  for each row execute function private.waits_called();
drop trigger if exists stops_waits on msg.stops;
create trigger stops_waits after insert on msg.stops
  for each row execute function private.waits_stopped();
drop trigger if exists waits_attention on msg.waits;
create trigger waits_attention after insert or update on msg.waits
  for each row execute function private.waits_attention();
