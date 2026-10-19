import { useTranslation } from 'react-i18next';

/** The name of a channel in the interface language; one the system has no word for is shown as it was sent. */
export function useChannelLabel(): (channel: string) => string {
  const { t } = useTranslation();
  return (channel) =>
    t(`intake.channels.${channel}`, {
      defaultValue: channel.charAt(0).toUpperCase() + channel.slice(1),
    });
}
