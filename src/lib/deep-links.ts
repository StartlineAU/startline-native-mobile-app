export const STARTLINE_WEB_ORIGIN = 'https://startlineau.com';

const APP_LINK_HOSTS = new Set(['startlineau.com', 'www.startlineau.com']);

type ParsedAppLink = {
  pathname: string;
  search: string;
  hash: string;
};

function parseAppLink(value: string): ParsedAppLink | null {
  if (value.startsWith('/')) {
    if (value.startsWith('//')) return null;
    const url = new URL(value, STARTLINE_WEB_ORIGIN);
    return { pathname: url.pathname, search: url.search, hash: url.hash };
  }

  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!APP_LINK_HOSTS.has(url.hostname.toLowerCase())) return null;
    return { pathname: url.pathname, search: url.search, hash: url.hash };
  } catch {
    return null;
  }
}

function pathSegments(pathname: string): string[] {
  return pathname.split('/').filter(Boolean);
}

function withShortCode(search: string, shortCode: string): string {
  const params = new URLSearchParams(search);
  params.set('shortCode', shortCode);
  return `?${params.toString()}`;
}

export function nativeIntentPath(value: string): string | null {
  const link = parseAppLink(value);
  if (!link) return null;

  const [root, first, action, detail] = pathSegments(link.pathname);

  if (root === 'events' && first && action === 'register') {
    if (detail === 'confirmation') return `/activity${link.hash}`;
    if (!detail) return `/register/${first}${link.search}${link.hash}`;
  }

  if (root === 'checkin' && first && action) {
    return `/checkin/${first}${withShortCode(link.search, action)}${link.hash}`;
  }

  return null;
}
