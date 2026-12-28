import {
  button,
  card,
  link,
  note,
  paragraph,
  renderEmail,
} from './email-layout';
import { COLOR, FONT } from './email-theme';
import theme from '@iverify/theme/theme.css';

describe('The theme of the emails', () => {
  it('takes its colours and font from the theme of the web app', () => {
    for (const value of Object.values(COLOR)) {
      expect(theme.toLowerCase()).toContain(value.toLowerCase());
    }
    expect(COLOR.navy).toBe('#083a7e');
    expect(COLOR.button).toBe('#006fb0');
    expect(FONT).toContain('Inter');
  });
});

describe('The layout of the emails', () => {
  const layout = {
    language: 'fr',
    title: 'Hello <b>there</b>',
    preheader: 'A line for the inbox',
    body: paragraph('Something to say'),
  };

  it('wraps the body in the page, in the language, with the title escaped and the theme colours', () => {
    const html = renderEmail(layout);
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain('Hello &lt;b&gt;there&lt;/b&gt;');
    expect(html).not.toContain('<b>there</b>');
    expect(html).toContain('Something to say');
    expect(html).toContain(COLOR.navy);
    expect(html).toContain('A line for the inbox');
  });

  it('adds a greeting and a sign-off only when it is given them', () => {
    expect(renderEmail(layout)).not.toContain('Best regards');
    const html = renderEmail({
      ...layout,
      greeting: 'Hello,',
      signature: { regards: 'Best regards,', team: 'The team' },
    });
    expect(html).toContain('Hello,');
    expect(html).toContain('Best regards,');
    expect(html).toContain('The team');
  });

  it('makes a button and a link only for web addresses', () => {
    expect(button('Open', 'https://example.org/x')).toContain(
      'href="https://example.org/x"',
    );
    expect(button('Open', 'javascript:alert(1)')).toBe('');
    expect(link('Open', 'javascript:alert(1)')).toBe('Open');
    expect(link('Open', 'https://example.org')).toContain('<a href=');
  });

  it('puts a picture in a card only when it is a web address', () => {
    expect(
      card({ html: 'x', imageUrl: 'https://example.org/a.png' }),
    ).toContain('<img src="https://example.org/a.png"');
    expect(card({ html: 'x', imageUrl: 'javascript:x' })).not.toContain('<img');
    expect(note('Mind this')).toContain('Mind this');
  });
});
