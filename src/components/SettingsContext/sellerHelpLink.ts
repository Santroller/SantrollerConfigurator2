// Where a seller's help link goes: a web page, or an email address. Undefined for anything else. It's
// read off the controller, so it mustn't be able to run a script or open another app
export function helpLinkHref(helpLink: string | null | undefined): string | undefined {
  const link = helpLink?.trim();
  if (!link || /\s/.test(link)) {
    return undefined;
  }
  const address = link.replace(/^mailto:/i, '');
  if (/^[^@:/?#]+@[^@:/?#]+\.[^@:/?#]+$/.test(address)) {
    return `mailto:${address}`;
  }
  try {
    // Typed without the https://, as in example.com/help
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(link) ? link : `https://${link}`);
    const web = url.protocol === 'https:' || url.protocol === 'http:';
    return web && url.hostname.includes('.') ? url.href : undefined;
  } catch {
    return undefined;
  }
}
