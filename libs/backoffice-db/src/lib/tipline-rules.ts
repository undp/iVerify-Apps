/** The tipline channels the backoffice can switch on and off. Only WhatsApp has a bot so far. */
export const TIPLINE_CHANNELS = ['whatsapp', 'messenger'] as const;
export type TiplineChannel = (typeof TIPLINE_CHANNELS)[number];

/** WhatsApp's own limits on a list message, which the menu is sent as. */
export const MENU_LIMITS = { rows: 10, title: 24, button: 20, body: 1024 };

/** The `entityType` of the tipline texts in the backoffice's translations table. */
export const TIPLINE_TEXTS = {
  menuItem: 'tipline_menu_item',
  message: 'tipline_message',
} as const;

/** What triage last found out about a channel's account, shown in the backoffice's tipline settings. */
export interface TiplineChannelStatus {
  /** The deployment of triage has the settings (token, number, secrets) for the channel */
  configured: boolean;
  /** The platform answered for the account with the token that is set */
  online: boolean;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  /** The address that opens a conversation with the tipline */
  entryPoint: string | null;
  /** Why it is not online, when it is configured and not online */
  error: string | null;
}
