import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { describeError } from '../../api/errors';
import { useToast } from '../../components/toast-context';
import { graphql } from '../../gql';
import type {
  TiplineMenuQuery,
  TiplineMessagesQuery,
  TiplineWhatsappQuery,
} from '../../gql/graphql';
import { execute } from '../../graphql/execute';

export type TiplineMenuItem = TiplineMenuQuery['tiplineMenu'][number];
export type TiplineMessage = TiplineMessagesQuery['tiplineMessages'][number];
export type TiplinePlatform = TiplineWhatsappQuery['tiplineWhatsapp'];
export type MenuKind = 'SUBMIT_CLAIM' | 'REPLY';
export type TiplineChannel = 'WHATSAPP' | 'MESSENGER';

const TiplineSettingsDocument = graphql(`
  query TiplineSettings {
    tiplineSettings {
      whatsappEnabled
      messengerEnabled
    }
  }
`);

const TiplineWhatsappDocument = graphql(`
  query TiplineWhatsapp {
    tiplineWhatsapp {
      configured
      online
      displayPhoneNumber
      verifiedName
      entryPoint
      error
      checkedAt
      webhookPath
    }
  }
`);

const TiplineMessengerDocument = graphql(`
  query TiplineMessenger {
    tiplineMessenger {
      configured
      online
      displayPhoneNumber
      verifiedName
      entryPoint
      error
      checkedAt
      webhookPath
    }
  }
`);

const TiplineMenuDocument = graphql(`
  query TiplineMenu {
    tiplineMenu {
      id
      position
      kind
      label
      reply
      translations {
        languageCode
        label
        labelInherited
        reply
        replyInherited
      }
    }
  }
`);

const TiplineMessagesDocument = graphql(`
  query TiplineMessages {
    tiplineMessages {
      id
      key
      text
      translations {
        languageCode
        text
        inherited
      }
      defaults {
        languageCode
        text
      }
    }
  }
`);

const SetChannelEnabledDocument = graphql(`
  mutation SetTiplineChannelEnabled(
    $channel: TiplineChannel!
    $enabled: Boolean!
  ) {
    setTiplineChannelEnabled(channel: $channel, enabled: $enabled) {
      whatsappEnabled
      messengerEnabled
    }
  }
`);

const CreateMenuItemDocument = graphql(`
  mutation CreateTiplineMenuItem($input: CreateTiplineMenuItemInput!) {
    createTiplineMenuItem(input: $input) {
      id
      label
    }
  }
`);

const UpdateMenuItemDocument = graphql(`
  mutation UpdateTiplineMenuItem($input: UpdateTiplineMenuItemInput!) {
    updateTiplineMenuItem(input: $input) {
      id
      label
    }
  }
`);

const DeleteMenuItemDocument = graphql(`
  mutation DeleteTiplineMenuItem($id: ID!) {
    deleteTiplineMenuItem(id: $id)
  }
`);

const ReorderMenuDocument = graphql(`
  mutation ReorderTiplineMenu($ids: [ID!]!) {
    reorderTiplineMenu(ids: $ids) {
      id
    }
  }
`);

const UpdateMessageDocument = graphql(`
  mutation UpdateTiplineMessage($input: UpdateTiplineMessageInput!) {
    updateTiplineMessage(input: $input) {
      id
      key
    }
  }
`);

export function useTiplineSettings() {
  return useQuery({
    queryKey: ['tipline', 'settings'],
    queryFn: async () =>
      (await execute(TiplineSettingsDocument)).tiplineSettings,
  });
}

/** Whether WhatsApp works, as the triage service (which runs the bots) last found it; it checks every few minutes. */
export function useTiplineWhatsapp() {
  return useQuery({
    queryKey: ['tipline', 'whatsapp'],
    queryFn: async () =>
      (await execute(TiplineWhatsappDocument)).tiplineWhatsapp,
    staleTime: 60_000,
    retry: false,
  });
}

/** The same for the Messenger Page. */
export function useTiplineMessenger() {
  return useQuery({
    queryKey: ['tipline', 'messenger'],
    queryFn: async () =>
      (await execute(TiplineMessengerDocument)).tiplineMessenger,
    staleTime: 60_000,
    retry: false,
  });
}

export function useTiplineMenu() {
  return useQuery({
    queryKey: ['tipline', 'menu'],
    queryFn: async () => (await execute(TiplineMenuDocument)).tiplineMenu,
  });
}

export function useTiplineMessages() {
  return useQuery({
    queryKey: ['tipline', 'messages'],
    queryFn: async () =>
      (await execute(TiplineMessagesDocument)).tiplineMessages,
  });
}

const refresh = (queryClient: QueryClient, keys: string[]) =>
  Promise.all(
    keys.map((key) =>
      queryClient.invalidateQueries({ queryKey: ['tipline', key] }),
    ),
  );

export interface MenuTexts {
  languageCode: string;
  label?: string | null;
  reply?: string | null;
}

export function useTiplineActions() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const failed = (error: unknown) => toast.error(describeError(error, t));

  return {
    setChannelEnabled: useMutation({
      mutationFn: (input: { channel: TiplineChannel; enabled: boolean }) =>
        execute(SetChannelEnabledDocument, input),
      onSuccess: () => refresh(queryClient, ['settings']),
      onError: failed,
    }),
    createMenuItem: useMutation({
      mutationFn: (input: { kind: MenuKind; translations: MenuTexts[] }) =>
        execute(CreateMenuItemDocument, { input }),
      onSuccess: () => refresh(queryClient, ['menu']),
    }),
    updateMenuItem: useMutation({
      mutationFn: (input: { id: string; translations: MenuTexts[] }) =>
        execute(UpdateMenuItemDocument, { input }),
      onSuccess: () => refresh(queryClient, ['menu']),
    }),
    removeMenuItem: useMutation({
      mutationFn: (id: string) => execute(DeleteMenuItemDocument, { id }),
      onSuccess: () => refresh(queryClient, ['menu']),
      onError: failed,
    }),
    reorderMenu: useMutation({
      mutationFn: (ids: string[]) => execute(ReorderMenuDocument, { ids }),
      onSettled: () => refresh(queryClient, ['menu']),
      onError: failed,
    }),
    updateMessage: useMutation({
      mutationFn: (input: {
        id: string;
        translations: { languageCode: string; text?: string | null }[];
      }) => execute(UpdateMessageDocument, { input }),
      onSuccess: () => refresh(queryClient, ['messages']),
    }),
    /** Reads again what the triage service last found out about WhatsApp */
    checkWhatsapp: () => refresh(queryClient, ['whatsapp']),
    checkMessenger: () => refresh(queryClient, ['messenger']),
  };
}
