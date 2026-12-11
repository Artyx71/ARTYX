// При смене якоря Chromium повторно запрашивает значок, даже когда сеть уже отключена.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="10" fill="#0a1c24"/>
  <path fill="#f0efdc" d="m8 47 13-31h6l12 31h-6l-3-8H17l-3 8Zm11-13h9l-4-11Z"/>
  <path fill="#dfa65c" d="m39 48 10-33h5L44 48Z"/>
</svg>`;
export const siteIcon = "data:image/svg+xml," + encodeURIComponent(svg);
