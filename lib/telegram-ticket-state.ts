/**
 * connect – not connected yet: connect so the ticket arrives automatically
 * waiting – connected, booking not paid yet: the ticket will arrive after payment
 * sending – paid, connected, not delivered yet
 * sent    – delivered
 */
export type TelegramTicketState = "connect" | "waiting" | "sending" | "sent";

/** Picks the Telegram ticket card state from what the server knows. */
export function telegramTicketState(input: { paid: boolean; connected: boolean; sentAt: Date | null }): TelegramTicketState {
  if (!input.connected) return "connect";
  if (!input.paid) return "waiting";
  return input.sentAt ? "sent" : "sending";
}
