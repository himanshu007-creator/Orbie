// The project's name, its author, and the campaign: every outbound link carries them, so whoever receives the click
// (Amazon, Kiro, GitHub) can see it came from this project's website, built for this hackathon, by this developer.
export const PROJECT = { name: 'Orbie', slug: 'orbie' };
export const CREATOR = {
  name: 'Himanshu',
  handle: 'himanshu007-creator',
  url: 'https://github.com/himanshu007-creator',
};
const CAMPAIGN = 'amazon-developer-hackathon-alexa-plus';

/** Adds UTM parameters to an external URL. `where` names the spot on the page the link sits in. */
export const tracked = (url: string, where: string) => {
  const u = new URL(url);
  u.searchParams.set('utm_source', PROJECT.slug);
  u.searchParams.set('utm_medium', 'vercel-web');
  u.searchParams.set('utm_campaign', CAMPAIGN);
  u.searchParams.set('utm_content', where);
  u.searchParams.set('utm_term', CREATOR.handle);
  return u.toString();
};
