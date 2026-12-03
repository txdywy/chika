'use strict';

const csp = [
  "default-src 'none'",
  "script-src 'self' https://www.googletagmanager.com https://hm.baidu.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.google-analytics.com https://www.googletagmanager.com https://hm.baidu.com",
  "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://hm.baidu.com",
  "font-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'"
].join('; ');

function assignPolicy(html) {
  const mark = /<meta charset="UTF-8">/i;
  if (!mark.test(html)) throw new Error('Missing charset');
  const clean = html.replace(/^[ \t]*<meta (?:http-equiv="Content-Security-Policy"|name="referrer") content="[^"]*">[ \t]*\r?\n/gim, '');
  return clean.replace(mark, '$&\n  <meta http-equiv="Content-Security-Policy" content="' + csp + '">\n  <meta name="referrer" content="strict-origin">');
}

module.exports = { assignPolicy };
