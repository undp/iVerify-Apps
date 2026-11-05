import { Globe, MessageCircle, Radio } from 'lucide-react';
import { MessengerMark, WhatsAppMark } from './brand-marks';
import { cx } from './cx';

/** The colour each tipline is known by: WhatsApp green, Messenger blue, and the iVerify blue and a warm orange for the others. */
const COLORS: Record<string, string> = {
  whatsapp: 'text-[#25d366]',
  messenger: 'text-[#0084ff]',
  website: 'text-primary',
  radio: 'text-orange-500',
};

/**
 * The icon of a tipline (the way an intake came in), in the colour that tipline is known by: the WhatsApp mark, the
 * Messenger mark, a globe for the website form and a radio for the radio feed. A channel the system has no
 * picture for gets a plain speech bubble. It is decoration: the name of the tipline is written beside it.
 */
export function ChannelIcon({
  channel,
  className = 'size-3.5',
}: {
  channel: string;
  className?: string;
}) {
  const color = cx(COLORS[channel] ?? 'text-text-muted', className);
  switch (channel) {
    case 'whatsapp':
      return <WhatsAppMark className={color} />;
    case 'messenger':
      return <MessengerMark className={color} />;
    case 'website':
      return <Globe aria-hidden="true" className={color} />;
    case 'radio':
      return <Radio aria-hidden="true" className={color} />;
    default:
      return <MessageCircle aria-hidden="true" className={color} />;
  }
}
