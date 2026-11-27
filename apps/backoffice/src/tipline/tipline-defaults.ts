/**
 * The texts the bot starts with, per message and language. They are what "Customized" is measured against in
 * Configurations (a message is customized when an admin has changed its text), and what the admin can compare with and
 * go back to. Languages an admin adds have none of their own: they use their base language's.
 */
export const MESSAGE_DEFAULTS: Record<string, Record<string, string>> = {
  welcome: {
    en: 'Welcome to the iVerify tipline. Send us a claim you would like fact-checked.',
    fr: 'Bienvenue sur la ligne d’alerte iVerify. Envoyez-nous une affirmation que vous souhaitez faire vérifier.',
    es: 'Bienvenido a la línea de denuncia de iVerify. Envíenos una afirmación que le gustaría que se verificara.',
  },
  menu_prompt: {
    en: 'What would you like to do?',
    fr: 'Que souhaitez-vous faire ?',
    es: '¿Qué le gustaría hacer?',
  },
  menu_button: {
    en: 'Options',
    fr: 'Options',
    es: 'Opciones',
  },
  claim_prompt: {
    en: 'Please send the claim now: a text, a link, a photo, a video or a voice message.',
    fr: 'Envoyez maintenant l’affirmation : un texte, un lien, une photo, une vidéo ou un message vocal.',
    es: 'Envíe ahora la afirmación: un texto, un enlace, una foto, un video o un mensaje de voz.',
  },
  acknowledgement: {
    en: 'Thank you. We have received your claim and our fact-checkers will look at it.',
    fr: 'Merci. Nous avons bien reçu votre demande et nos vérificateurs vont l’examiner.',
    es: 'Gracias. Hemos recibido su solicitud y nuestros verificadores la revisarán.',
  },
  inactive: {
    en: 'The tipline is not receiving claims at the moment. Please try again later.',
    fr: 'La ligne d’alerte ne reçoit pas de demandes pour le moment. Veuillez réessayer plus tard.',
    es: 'La línea de denuncia no recibe solicitudes por el momento. Inténtelo de nuevo más tarde.',
  },
};
