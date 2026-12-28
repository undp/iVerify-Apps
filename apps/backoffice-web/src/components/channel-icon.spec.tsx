import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CHANNELS } from '../features/intake/intake-api';
import { MessengerMark } from './brand-marks';
import { ChannelIcon } from './channel-icon';

describe('ChannelIcon', () => {
  const drawn = (channel: string) =>
    render(<ChannelIcon channel={channel} />).container.querySelector('svg');

  it('gives each tipline its own picture in the colour it is known by', () => {
    expect(drawn('whatsapp')).toHaveClass('text-[#25d366]');
    expect(drawn('website')).toHaveClass('lucide-globe', 'text-primary');
    expect(drawn('radio')).toHaveClass('lucide-radio', 'text-orange-500');
    expect(drawn('messenger')).toHaveClass('text-[#0084ff]');
  });

  it('draws the WhatsApp mark itself, not a speech bubble', () => {
    expect(drawn('whatsapp')).not.toHaveClass('lucide-message-circle');
    expect(drawn('whatsapp')?.querySelector('path')).not.toBeNull();
  });

  it('draws the Messenger mark itself, and the cards of the tipline tab use the same marks', () => {
    expect(drawn('messenger')).not.toHaveClass('lucide-message-circle');
    expect(drawn('messenger')?.querySelector('path')).not.toBeNull();
    expect(drawn('messenger')?.innerHTML).toBe(
      render(<MessengerMark />).container.querySelector('svg')?.innerHTML,
    );
  });

  it('falls back to a plain speech bubble for a channel it has no picture for, and hides itself from screen readers', () => {
    const icon = drawn('carrier-pigeon');
    expect(icon).toHaveClass('lucide-message-circle');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
  });

  it('is not offered for Telegram, which is not a tipline', () => {
    expect(CHANNELS).not.toContain('telegram');
    expect(CHANNELS).toEqual(['website', 'whatsapp', 'messenger', 'radio']);
  });
});
