import {
  accountLinkEmail,
  digestEmail,
  submitterEmail,
  textsFor,
} from './email-templates';

describe('textsFor', () => {
  it('gives the wording of a language and of its regional forms', () => {
    expect(textsFor('fr').greeting).toBe('Bonjour,');
    expect(textsFor('es').greeting).toBe('Hola,');
    expect(textsFor('pt-cv').greeting).toBe('Hello,');
    expect(textsFor('FR-ca').greeting).toBe('Bonjour,');
  });

  it('falls back to English for a language it has no wording for', () => {
    expect(textsFor('sw').greeting).toBe('Hello,');
  });
});

describe('submitterEmail', () => {
  const input = {
    language: 'en',
    title: 'Water safety',
    link: 'https://example.org/p/1',
    date: 'October 15, 2026',
  };

  it('names the story, links to the result and thanks the sender, in HTML and in plain text', () => {
    const email = submitterEmail(input);
    expect(email.subject).toBe(
      'The content you reported has been fact-checked',
    );
    expect(email.html).toContain('Water safety');
    expect(email.html).toContain('href="https://example.org/p/1"');
    expect(email.html).toContain('October 15, 2026');
    expect(email.text).toContain('Water safety (October 15, 2026)');
    expect(email.text).toContain('https://example.org/p/1');
  });

  it('is written in the language of the site', () => {
    const email = submitterEmail({ ...input, language: 'fr' });
    expect(email.subject).toBe(
      'Le contenu que vous avez signalé a été vérifié',
    );
    expect(email.html).toContain('<html lang="fr">');
    expect(email.text).toContain('Cordialement,');
  });

  it('escapes what comes from the story, so a title cannot add markup', () => {
    const email = submitterEmail({
      ...input,
      title: '<script>alert(1)</script> & "more"',
    });
    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain(
      '&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;more&quot;',
    );
  });

  it('leaves out a link that is not a web address', () => {
    const email = submitterEmail({ ...input, link: 'javascript:alert(1)' });
    expect(email.html).not.toContain('javascript:');
    expect(email.text).not.toContain('javascript:');
  });
});

describe('digestEmail', () => {
  const items = [
    {
      title: 'First',
      link: 'https://example.org/p/1',
      thumbnailUrl: 'https://example.org/uploads/1.png',
      date: 'October 15, 2026',
    },
    {
      title: 'Second & third',
      link: 'https://example.org/p/2',
      thumbnailUrl: null,
      date: 'October 15, 2026',
    },
  ];

  it('lists every fact-check with its link, and its picture when it has one', () => {
    const email = digestEmail({ language: 'en', items });
    expect(email.subject).toBe('Fact-checked today by iVerify');
    expect(email.html).toContain('href="https://example.org/p/1"');
    expect(email.html).toContain('href="https://example.org/p/2"');
    expect(email.html).toContain('src="https://example.org/uploads/1.png"');
    expect(email.html.match(/<img /g)).toHaveLength(1);
    expect(email.html).toContain('Second &amp; third');
    expect(email.text).toContain('First (October 15, 2026)');
    expect(email.text).toContain('https://example.org/p/2');
  });

  it('is written in the language of the site', () => {
    expect(digestEmail({ language: 'es', items }).subject).toBe(
      'Verificado hoy por iVerify',
    );
  });

  it('does not put an unsafe picture address in the page', () => {
    const email = digestEmail({
      language: 'en',
      items: [{ ...items[0], thumbnailUrl: 'javascript:alert(1)' }],
    });
    expect(email.html).not.toContain('javascript:');
    expect(email.html).not.toContain('<img ');
  });
});

describe('accountLinkEmail', () => {
  const input = {
    language: 'en',
    purpose: 'invite' as const,
    name: 'Fiona <Writer>',
    link: 'https://backoffice.example.org/invite/abc123',
    days: 7,
  };

  it('has the link as a button and as text, how long it works, and that it works once', () => {
    const email = accountLinkEmail(input);
    expect(email.subject).toBe('Your iVerify Fact-Checking Portal account');
    expect(email.html).toContain(
      'href="https://backoffice.example.org/invite/abc123"',
    );
    expect(email.html).toContain('Choose my password');
    expect(email.text).toContain(
      'https://backoffice.example.org/invite/abc123',
    );
    expect(email.text).toContain('The link works once and expires in 7 days.');
  });

  it('says a password was reset, in a reset', () => {
    const email = accountLinkEmail({ ...input, purpose: 'reset' });
    expect(email.subject).toBe(
      'Choose a new iVerify Fact-Checking Portal password',
    );
    expect(email.text).toContain(
      'has reset your iVerify Fact-Checking Portal password',
    );
  });

  it('writes the name safely, and leaves out a link that is not a web address', () => {
    const email = accountLinkEmail({ ...input, link: 'javascript:alert(1)' });
    expect(email.html).toContain('Fiona &lt;Writer&gt;');
    expect(email.html).not.toContain('javascript:');
    expect(email.text).not.toContain('javascript:');
  });

  it('comes in French and Spanish', () => {
    expect(accountLinkEmail({ ...input, language: 'fr' }).subject).toBe(
      'Votre compte iVerify Fact-Checking Portal',
    );
    expect(accountLinkEmail({ ...input, language: 'es' }).text).toContain(
      'caduca en 7 días',
    );
  });
});
