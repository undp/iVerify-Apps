import { Email } from '../mail/mail.service';

/** The wording of the two emails, in the languages the platform ships with. Others fall back to English. */
interface Texts {
  greeting: string;
  regards: string;
  team: string;
  submitter: {
    subject: string;
    intro: string;
    notice: string;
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
      inviteSubject: 'Your iVerify Back Office account',
      inviteIntro:
        'An administrator has created an account for you on the iVerify Back Office. Use the link below to choose your password and sign in.',
      resetSubject: 'Choose a new iVerify Back Office password',
      resetIntro:
        'An administrator has reset your iVerify Back Office password. Use the link below to choose a new one and sign in.',
      action: 'Choose my password',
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
      inviteSubject: 'Votre compte iVerify Back Office',
      inviteIntro:
        'Un administrateur a créé un compte pour vous sur iVerify Back Office. Utilisez le lien ci-dessous pour choisir votre mot de passe et vous connecter.',
      resetSubject: 'Choisissez un nouveau mot de passe iVerify Back Office',
      resetIntro:
        'Un administrateur a réinitialisé votre mot de passe iVerify Back Office. Utilisez le lien ci-dessous pour en choisir un nouveau et vous connecter.',
      action: 'Choisir mon mot de passe',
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
      inviteSubject: 'Su cuenta de iVerify Back Office',
      inviteIntro:
        'Un administrador ha creado una cuenta para usted en iVerify Back Office. Use el enlace de abajo para elegir su contraseña e iniciar sesión.',
      resetSubject: 'Elija una nueva contraseña de iVerify Back Office',
      resetIntro:
        'Un administrador ha restablecido su contraseña de iVerify Back Office. Use el enlace de abajo para elegir una nueva e iniciar sesión.',
      action: 'Elegir mi contraseña',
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

const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Only web addresses are put in a link; anything else (such as a script address) is left out. */
const safeLink = (address: string): string | null => {
  try {
    const { protocol } = new URL(address);
    return protocol === 'http:' || protocol === 'https:' ? address : null;
  } catch {
    return null;
  }
};

const LINK_STYLE = 'color:#0066cc;text-decoration:none;';

const frame = (
  language: string,
  body: string,
  t: Texts,
): string => `<!DOCTYPE html>
<html lang="${escapeHtml(language)}">
  <body style="margin:0;padding:0;background:#ffffff;">
    <div style="max-width:600px;margin:0 auto;padding:20px;font-family:Arial,sans-serif;color:#333333;line-height:1.5;">
      <div style="background:#f8f8f8;padding:20px;border-radius:10px;">
        <p style="margin-top:0;">${escapeHtml(t.greeting)}</p>
        ${body}
        <p style="margin-bottom:0;">${escapeHtml(t.regards)}<br>${escapeHtml(t.team)}</p>
      </div>
    </div>
  </body>
</html>`;

/** What the person who submitted a claim is told once it has been fact-checked and published. */
export function submitterEmail(input: {
  language: string;
  title: string;
  link: string;
  date: string;
}): Email {
  const t = textsFor(input.language);
  const link = safeLink(input.link);
  const body = `
        <p>${escapeHtml(t.submitter.intro)}</p>
        <p>${escapeHtml(t.submitter.notice)}</p>
        <p><strong>${escapeHtml(input.title)}</strong> <span style="color:#777777;">(${escapeHtml(input.date)})</span></p>
        ${link ? `<p><a href="${escapeHtml(link)}" style="${LINK_STYLE}">${escapeHtml(link)}</a></p>` : ''}
        <p>${escapeHtml(t.submitter.thanks)}</p>`;
  const text = [
    t.greeting,
    '',
    t.submitter.intro,
    t.submitter.notice,
    '',
    `${input.title} (${input.date})`,
    link ?? '',
    '',
    t.submitter.thanks,
    '',
    t.regards,
    t.team,
  ].join('\n');
  return {
    subject: t.submitter.subject,
    html: frame(input.language, body, t),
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
  const link = safeLink(input.link);
  const intro =
    input.purpose === 'invite' ? t.account.inviteIntro : t.account.resetIntro;
  const expires = t.account.expires.replace('{{days}}', String(input.days));
  const body = `
        <p>${escapeHtml(input.name)},</p>
        <p>${escapeHtml(intro)}</p>
        ${link ? `<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#0066cc;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;">${escapeHtml(t.account.action)}</a></p><p style="font-size:13px;color:#555555;word-break:break-all;">${escapeHtml(link)}</p>` : ''}
        <p>${escapeHtml(expires)} ${escapeHtml(t.account.oneUse)}</p>
        <p style="color:#777777;font-size:13px;">${escapeHtml(t.account.ignore)}</p>`;
  const text = [
    `${input.name},`,
    '',
    intro,
    '',
    link ?? '',
    '',
    `${expires} ${t.account.oneUse}`,
    t.account.ignore,
    '',
    t.regards,
    t.team,
  ].join('\n');
  return {
    subject:
      input.purpose === 'invite'
        ? t.account.inviteSubject
        : t.account.resetSubject,
    html: frame(input.language, body, t),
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
  const rows = input.items
    .map((item) => {
      const link = safeLink(item.link);
      const thumb = item.thumbnailUrl ? safeLink(item.thumbnailUrl) : null;
      const title = escapeHtml(item.title);
      return `
        <tr>
          ${thumb ? `<td style="width:120px;padding:0 12px 12px 0;vertical-align:top;"><img src="${escapeHtml(thumb)}" alt="" width="120" style="display:block;width:120px;height:auto;border-radius:6px;"></td>` : ''}
          <td style="padding:0 0 12px 0;vertical-align:top;">
            <div style="font-weight:bold;">${link ? `<a href="${escapeHtml(link)}" style="${LINK_STYLE}">${title}</a>` : title}</div>
            <div style="color:#777777;font-size:13px;">${escapeHtml(item.date)}</div>
            ${link ? `<div><a href="${escapeHtml(link)}" style="${LINK_STYLE}">${escapeHtml(t.digest.learnMore)}</a></div>` : ''}
          </td>
        </tr>`;
    })
    .join('');
  const body = `
        <p>${escapeHtml(t.digest.intro)}</p>
        <p>${escapeHtml(t.digest.today)}</p>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${rows}
        </table>
        <p>${escapeHtml(t.digest.thanks)}</p>`;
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
    html: frame(input.language, body, t),
    text,
  };
}
