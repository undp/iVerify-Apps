import MarkdownIt from 'markdown-it';
import { full as emoji } from 'markdown-it-emoji';

const markdown = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
  xhtmlOut: true,
}).use(emoji);

const renderLink =
  markdown.renderer.rules.link_open ||
  ((tokens, idx, options, _env, self) =>
    self.renderToken(tokens, idx, options));

// Open every link in a new window, as the published fact-checks always did
markdown.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  tokens[idx].attrSet('target', '_blank');
  tokens[idx].attrSet('rel', 'noopener noreferrer');
  return renderLink(tokens, idx, options, env, self);
};

// Keep <del> for strikethrough, which is what the published pages used before
markdown.renderer.rules.s_open = () => '<del>';
markdown.renderer.rules.s_close = () => '</del>';

/** Renders the markdown written in Meedan Check as HTML. Raw HTML in the text is escaped. */
export function renderMarkdown(text: string): string {
  return markdown.render(text).trim();
}
