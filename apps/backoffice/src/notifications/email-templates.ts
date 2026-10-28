import { Email } from '../mail/mail.service';
import {
  button,
  card,
  cardMeta,
  cardTitle,
  escapeHtml,
  link as anchor,
  note,
  paragraph,
  renderEmail,
  safeLink,
  small,
  strong,
} from './email-layout';

/** The wording of the emails, in the languages the platform ships with. Others fall back to English. */
interface Texts {
  greeting: string;
  regards: string;
  team: string;
  submitter: {
    subject: string;
    intro: string;
    notice: string;
    action: string;
    thanks: string;
  };
  digest: {
    subject: string;
    intro: string;
    today: string;
    learnMore: string;
    thanks: string;
  };
  account: {
    inviteSubject: string;
    inviteIntro: string;
    resetSubject: string;
    resetIntro: string;
    action: string;
    /** Said under the button, before the address it opens */
    fallback: string;
    /** `{{days}}` is the number of days the link works */
    expires: string;
    oneUse: string;
    ignore: string;
  };
}

const TEXTS: Record<string, Texts> = {
  en: {
    greeting: 'Hello,',
    regards: 'Best regards,',
    team: 'The iVerify fact-checking team',
    submitter: {
      subject: 'The content you reported has been fact-checked',
      intro:
        'You recently subscribed to our notification service to be informed whenever content is fact-checked by the iVerify team.',
      notice:
        'We inform you that the content you reported or followed has been fact-checked. You can view the results of our analysis by following the link below:',
      action: 'View the fact-check',
      thanks:
        'We thank you for your commitment to verifying information and encourage you to share these results with your social media contacts to help disseminate reliable information.',
    },
    digest: {
      subject: 'Fact-checked today by iVerify',
      intro:
        'Thank you for subscribing to our notifications service to follow the latest checks carried out by the iVerify team.',
      today: 'Here are the contents that were fact-checked today:',
      learnMore: 'Learn more...',
      thanks:
        'We thank you for your commitment to combating misinformation and invite you to share these results on your social networks to contribute to the dissemination of reliable information.',
    },
    account: {
      inviteSubject: 'Your iVerify Fact-Checking Portal account',
      inviteIntro:
        'An administrator has created an account for you on the iVerify Fact-Checking Portal. Use the link below to choose your password and sign in.',
      resetSubject: 'Choose a new iVerify Fact-Checking Portal password',
      resetIntro:
        'An administrator has reset your iVerify Fact-Checking Portal password. Use the link below to choose a new one and sign in.',
      action: 'Choose my password',
      fallback:
        'If the button does not work, copy this address into your browser:',
      expires: 'The link works once and expires in {{days}} days.',
      oneUse:
        'After you have used it, sign in with your email address and the password you chose.',
      ignore:
        'If you were not expecting this email, you can ignore it: nothing happens until the link is used.',
    },
  },
  fr: {
    greeting: 'Bonjour,',
    regards: 'Cordialement,',
    team: 'L’équipe de vérification des faits iVerify',
    submitter: {
      subject: 'Le contenu que vous avez signalé a été vérifié',
      intro:
        'Vous avez récemment souscrit à notre service de notifications pour être informé lorsque du contenu est vérifié par l’équipe iVerify.',
      notice:
        'Nous vous informons que le contenu que vous aviez signalé ou suivi a été fact-checké. Vous pouvez consulter les résultats de notre analyse en suivant le lien ci-dessous :',
      action: 'Voir la vérification',
      thanks:
        'Nous vous remercions pour votre engagement envers la vérification des informations et vous encourageons à partager ces résultats avec vos contacts sur les réseaux sociaux afin de contribuer à la diffusion d’informations fiables.',
    },
    digest: {
      subject: 'Vérifié aujourd’hui par iVerify',
      intro:
        'Merci de vous être abonné à notre service de notifications pour suivre les dernières vérifications effectuées par l’équipe iVerify.',
      today: 'Voici les contenus qui ont été fact-checkés aujourd’hui :',
      learnMore: 'En savoir plus...',
      thanks:
        'Nous vous remercions pour votre engagement dans la lutte contre la désinformation et vous invitons à partager ces résultats sur vos réseaux sociaux pour contribuer à la diffusion d’informations fiables.',
    },
    account: {
      inviteSubject: 'Votre compte iVerify Fact-Checking Portal',
      inviteIntro:
        'Un administrateur a créé un compte pour vous sur iVerify Fact-Checking Portal. Utilisez le lien ci-dessous pour choisir votre mot de passe et vous connecter.',
      resetSubject:
        'Choisissez un nouveau mot de passe iVerify Fact-Checking Portal',
      resetIntro:
        'Un administrateur a réinitialisé votre mot de passe iVerify Fact-Checking Portal. Utilisez le lien ci-dessous pour en choisir un nouveau et vous connecter.',
      action: 'Choisir mon mot de passe',
      fallback:
        'Si le bouton ne fonctionne pas, copiez cette adresse dans votre navigateur :',
      expires:
        'Le lien ne fonctionne qu’une fois et expire dans {{days}} jours.',
      oneUse:
        'Ensuite, connectez-vous avec votre adresse email et le mot de passe que vous avez choisi.',
      ignore:
        'Si vous n’attendiez pas cet email, vous pouvez l’ignorer : rien ne se passe tant que le lien n’est pas utilisé.',
    },
  },
  es: {
    greeting: 'Hola,',
    regards: 'Saludos cordiales,',
    team: 'El equipo de verificación de hechos de iVerify',
    submitter: {
      subject: 'El contenido que reportaste ha sido verificado',
      intro:
        'Recientemente te suscribiste a nuestro servicio de notificaciones para ser informado cada vez que el equipo de iVerify verifique un contenido.',
      notice:
        'Te informamos que el contenido que reportaste o seguiste ha sido verificado. Puedes ver los resultados de nuestro análisis en el siguiente enlace:',
      action: 'Ver la verificación',
      thanks:
        'Agradecemos tu compromiso con la verificación de la información y te animamos a compartir estos resultados con tus contactos en redes sociales para ayudar a difundir información confiable.',
    },
    digest: {
      subject: 'Verificado hoy por iVerify',
      intro:
        'Gracias por suscribirte a nuestro servicio de notificaciones para seguir las últimas verificaciones realizadas por el equipo de iVerify.',
      today: 'Aquí están los contenidos que fueron verificados hoy:',
      learnMore: 'Saber más...',
      thanks:
        'Agradecemos tu compromiso en la lucha contra la desinformación y te invitamos a compartir estos resultados en tus redes sociales para contribuir a la difusión de información confiable.',
    },
    account: {
      inviteSubject: 'Su cuenta de iVerify Fact-Checking Portal',
      inviteIntro:
        'Un administrador ha creado una cuenta para usted en iVerify Fact-Checking Portal. Use el enlace de abajo para elegir su contraseña e iniciar sesión.',
      resetSubject:
        'Elija una nueva contraseña de iVerify Fact-Checking Portal',
      resetIntro:
        'Un administrador ha restablecido su contraseña de iVerify Fact-Checking Portal. Use el enlace de abajo para elegir una nueva e iniciar sesión.',
      action: 'Elegir mi contraseña',
      fallback:
        'Si el botón no funciona, copie esta dirección en su navegador:',
      expires: 'El enlace funciona una sola vez y caduca en {{days}} días.',
      oneUse:
        'Después, inicie sesión con su correo electrónico y la contraseña que eligió.',
      ignore:
        'Si no esperaba este correo, puede ignorarlo: no pasa nada hasta que se use el enlace.',
    },
  },
};

/** The wording for a language code such as "fr" or "pt-cv"; English when there is none for it. */
export const textsFor = (language: string): Texts =>
  TEXTS[language.toLowerCase().split('-')[0]] ?? TEXTS['en'];

const signatureOf = (t: Texts) => ({ regards: t.regards, team: t.team });

/** What the person who submitted a claim is told once it has been fact-checked and published. */
export function submitterEmail(input: {
  language: string;
  title: string;
  link: string;
  date: string;
}): Email {
  const t = textsFor(input.language);
  const address = safeLink(input.link);
  const body = [
    paragraph(escapeHtml(t.submitter.intro)),
    paragraph(escapeHtml(t.submitter.notice)),
    card({
      accent: true,
      html: `${cardTitle(input.title, address)}${cardMeta(input.date)}`,
    }),
    address ? button(t.submitter.action, address) : '',
    address ? small(anchor(address, address)) : '',
    paragraph(escapeHtml(t.submitter.thanks)),
  ].join('\n');
  const text = [
    t.greeting,
    '',
    t.submitter.intro,
    t.submitter.notice,
    '',
    `${input.title} (${input.date})`,
    address ?? '',
    '',
    t.submitter.thanks,
    '',
    t.regards,
    t.team,
  ].join('\n');
  return {
    subject: t.submitter.subject,
    html: renderEmail({
      language: input.language,
      title: t.submitter.subject,
      preheader: `${input.title} (${input.date})`,
      greeting: t.greeting,
      body,
      signature: signatureOf(t),
    }),
    text,
  };
}

/** The email that gives a person the one-time link to choose their password: a new user's first, or after an admin's reset. */
export function accountLinkEmail(input: {
  language: string;
  purpose: 'invite' | 'reset';
  name: string;
  link: string;
  days: number;
}): Email {
  const t = textsFor(input.language);
  const address = safeLink(input.link);
  const intro =
    input.purpose === 'invite' ? t.account.inviteIntro : t.account.resetIntro;
  const subject =
    input.purpose === 'invite'
      ? t.account.inviteSubject
      : t.account.resetSubject;
  const expires = t.account.expires.replace('{{days}}', String(input.days));
  const body = [
    paragraph(strong(input.name)),
    paragraph(escapeHtml(intro)),
    address ? button(t.account.action, address) : '',
    note(`${escapeHtml(expires)} ${escapeHtml(t.account.oneUse)}`),
    address
      ? small(
          `${escapeHtml(t.account.fallback)}<br>${anchor(address, address)}`,
        )
      : '',
    small(escapeHtml(t.account.ignore)),
  ].join('\n');
  const text = [
    `${input.name},`,
    '',
    intro,
    '',
    address ?? '',
    '',
    `${expires} ${t.account.oneUse}`,
    t.account.ignore,
    '',
    t.regards,
    t.team,
  ].join('\n');
  return {
    subject,
    html: renderEmail({
      language: input.language,
      title: subject,
      preheader: intro,
      body,
      signature: signatureOf(t),
    }),
    text,
  };
}

export interface DigestEntry {
  title: string;
  link: string;
  thumbnailUrl: string | null;
  date: string;
}

/** The daily list of what was fact-checked, for subscribers. */
export function digestEmail(input: {
  language: string;
  items: DigestEntry[];
}): Email {
  const t = textsFor(input.language);
  const cards = input.items
    .map((item) =>
      card({
        imageUrl: item.thumbnailUrl,
        html: `${cardTitle(item.title, item.link)}${cardMeta(item.date)}${
          safeLink(item.link)
            ? `<div style="font-size:14px;line-height:20px;">${anchor(t.digest.learnMore, item.link, true)}</div>`
            : ''
        }`,
      }),
    )
    .join('\n');
  const body = [
    paragraph(escapeHtml(t.digest.intro)),
    paragraph(strong(t.digest.today)),
    cards,
    paragraph(escapeHtml(t.digest.thanks)),
  ].join('\n');
  const text = [
    t.greeting,
    '',
    t.digest.intro,
    t.digest.today,
    '',
    ...input.items.flatMap((item) => [
      `${item.title} (${item.date})`,
      safeLink(item.link) ?? '',
      '',
    ]),
    t.digest.thanks,
    '',
    t.regards,
    t.team,
  ].join('\n');
  return {
    subject: t.digest.subject,
    html: renderEmail({
      language: input.language,
      title: t.digest.subject,
      preheader: t.digest.intro,
      greeting: t.greeting,
      body,
      signature: signatureOf(t),
    }),
    text,
  };
}
