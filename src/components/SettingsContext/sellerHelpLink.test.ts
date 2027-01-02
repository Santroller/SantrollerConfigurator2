/* eslint-disable no-script-url */
import { describe, expect, it } from 'vitest';
import { helpLinkHref } from './sellerHelpLink';

describe('helpLinkHref', () => {
  it.each([
    ['https://example.com/help', 'https://example.com/help'],
    ['http://example.com/help?a=1', 'http://example.com/help?a=1'],
    [' example.com/help ', 'https://example.com/help'],
    ['help@example.com', 'mailto:help@example.com'],
    ['mailto:help@example.com', 'mailto:help@example.com'],
  ])('opens %s', (link, href) => {
    expect(helpLinkHref(link)).toBe(href);
  });

  it.each([
    undefined,
    null,
    '',
    '  ',
    'help',
    'ask me for help',
    'javascript:alert(1)',
    'javascript:alert(1)//a@b.com',
    'data:text/html,hi',
    'file:///etc/passwd',
    'steam://run/1',
  ])('ignores %s', (link) => {
    expect(helpLinkHref(link)).toBeUndefined();
  });
});
