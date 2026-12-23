// Contact details and social profiles. Each profile can be entered as a link or just as a name; it is stored as a link.
export class Invalid extends Error {}

const NAME = /^[\p{L}\p{N}._-]{2,60}$/u;
export const SOCIAL = {
  linkedin: { label: 'LinkedIn', hosts: ['linkedin.com', 'lnkd.in'], make: (n) => `https://www.linkedin.com/in/${n}` },
  telegram: { label: 'Telegram', hosts: ['t.me', 'telegram.me'], make: (n) => `https://t.me/${n}` },
  youtube: { label: 'YouTube', hosts: ['youtube.com', 'youtu.be'], make: (n) => `https://www.youtube.com/@${n}` },
  x: { label: 'X', hosts: ['x.com', 'twitter.com'], make: (n) => `https://x.com/${n}` },
  instagram: { label: 'Instagram', hosts: ['instagram.com'], make: (n) => `https://www.instagram.com/${n}` },
  discord: { label: 'Discord', hosts: ['discord.gg', 'discord.com'], make: (n) => (/^\d{17,20}$/.test(n) ? `https://discord.com/users/${n}` : `https://discord.gg/${n}`) },
  medium: { label: 'Medium', hosts: ['medium.com'], make: (n) => `https://medium.com/@${n}` },
  whatsapp: { label: 'WhatsApp', hosts: ['wa.me', 'whatsapp.com'] },
  github: { label: 'GitHub', hosts: ['github.com'], make: (n) => `https://github.com/${n}` },
  website: { label: 'Website' },
};

// Persian and Arabic digits become 0-9.
const latin = (s) => s.replace(/[۰-۹٠-٩]/g, (c) => c.charCodeAt(0) & 15);
const digits = (s) => latin(s).replace(/\D/g, '');
export const telUrl = (s) => 'tel:' + (/^\s*(\+|00)/.test(latin(s)) ? '+' + digits(s).replace(/^00/, '') : digits(s));

function profile(key, value) {
  const { label, hosts, make } = SOCIAL[key];
  if (key === 'whatsapp' && /^[+\d\s().-]+$/.test(latin(value))) {
    const n = digits(value).replace(/^00/, '');
    if (n.startsWith('0') || n.length < 8 || n.length > 15) throw new Invalid('Write the WhatsApp number with its country code, such as +98 912 000 0000.');
    return `https://wa.me/${n}`;
  }
  const name = value.replace(/^@/, '');
  const known = hosts?.some((h) => name.toLowerCase().startsWith(h) || name.toLowerCase().startsWith('www.' + h));
  if (make && !known && NAME.test(name)) return make(encodeURIComponent(name));
  let url;
  try { url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`); } catch { /* handled below */ }
  if (!url?.hostname.includes('.') || url.username) throw new Invalid(`The ${label} link was not understood. Paste the whole link from your browser.`);
  if (hosts && !hosts.some((h) => url.hostname === h || url.hostname.endsWith('.' + h))) throw new Invalid(`That link does not go to ${label}. Paste the link of your own page there.`);
  return url.href;
}

export function cleanContact(input) {
  const out = { ...input };
  for (const key of Object.keys(SOCIAL)) if (typeof out[key] === 'string') out[key] = out[key].trim() && profile(key, out[key].trim());
  if (typeof out.email === 'string' && out.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email.trim())) throw new Invalid('That email address does not look right.');
  if (typeof out.phone === 'string' && out.phone.trim()) {
    out.phone = latin(out.phone.trim());
    if (!/^[+\d\s().-]+$/.test(out.phone) || digits(out.phone).length < 5 || digits(out.phone).length > 15) throw new Invalid('That phone number does not look right. Use digits, such as +98 912 000 0000.');
  }
  return out;
}
