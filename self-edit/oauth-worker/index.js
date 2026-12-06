/**
 * Login worker for the optional self-edit page (Decap CMS with the GitHub backend).
 *
 *   GET /auth      Decap opens this in a pop-up. Sets a one-time state cookie and
 *                  sends the browser to GitHub.
 *   GET /callback  GitHub sends the browser back here. Checks the state, trades the
 *                  code for a token, and hands the token to the editing page.
 *   Anything else answers 404.
 *
 * Settings:
 *   ALLOWED_ORIGIN        var: the site's origin, such as https://example.com
 *   GITHUB_SCOPE          var: public_repo (default) or repo
 *   GITHUB_CLIENT_ID      secret, set with `wrangler secret put`
 *   GITHUB_CLIENT_SECRET  secret, set with `wrangler secret put`
 * A missing or bad setting answers a generic 500 and nothing else happens.
 *
 * Nothing here logs, and nothing may: codes, state, and tokens pass through this
 * file. The tests fail on any logging call.
 */

const PROVIDER = "github";
const HANDSHAKE = `authorizing:${PROVIDER}`;
const AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const TOKEN_URL = "https://github.com/login/oauth/access_token";
const SCOPES = ["public_repo", "repo"];
const DEFAULT_SCOPE = "public_repo";
const STATE_COOKIE = "__Host-site_editor_state";
const STATE_MAX_AGE = 600;
const STATE_BYTES = 32;
const STATE_PATTERN = /^[A-Za-z0-9_-]{43}$/; // 32 random bytes as base64url
const NONCE_BYTES = 16;
const MAX_CODE_LENGTH = 512;
const MAX_TOKEN_LENGTH = 1024;
const EXCHANGE_TIMEOUT_MS = 10000;
const UNAVAILABLE = "Sign-in is not available.";
const FAILED = "Sign-in did not finish. Close this window and try again.";

const SAFE_HEADERS = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isCallback = url.pathname === "/callback";
    if (request.method !== "GET" || (url.pathname !== "/auth" && !isCallback)) {
      return text(404, "Not found.");
    }
    try {
      const config = readConfig(env);
      if (!config) return text(500, UNAVAILABLE, isCallback);
      return isCallback ? await callback(request, url, config) : auth(url, config);
    } catch {
      // Name no cause: an error here could carry a code or a token.
      return text(500, UNAVAILABLE, isCallback);
    }
  },
};

function readConfig(env) {
  const settings = env || {};
  const origin = allowedOrigin(settings.ALLOWED_ORIGIN);
  const scope =
    settings.GITHUB_SCOPE === undefined || settings.GITHUB_SCOPE === ""
      ? DEFAULT_SCOPE
      : settings.GITHUB_SCOPE;
  const clientId = settings.GITHUB_CLIENT_ID;
  const clientSecret = settings.GITHUB_CLIENT_SECRET;
  if (!origin || !SCOPES.includes(scope) || !isCredential(clientId) || !isCredential(clientSecret)) {
    return null;
  }
  return { origin, scope, clientId, clientSecret };
}

function isCredential(value) {
  return typeof value === "string" && /^[\x21-\x7e]{1,256}$/.test(value);
}

/** The one origin the editing page runs on, or null. */
function allowedOrigin(value) {
  if (typeof value !== "string") return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const local =
    url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  if (url.protocol !== "https:" && !local) return null;
  // Scheme, host, and optional port only, written the way a browser reports an origin.
  // This refuses "*", paths, a trailing slash, queries, fragments, and logins.
  if (url.origin !== value) return null;
  // ".example" is reserved and never a real site. The wrangler.toml placeholder uses it.
  if (url.hostname.endsWith(".example")) return null;
  return url.origin;
}

function auth(url, config) {
  const provider = url.searchParams.getAll("provider");
  if (provider.length !== 1 || provider[0] !== PROVIDER) {
    return text(400, "Unknown sign-in provider.");
  }
  const state = randomToken(STATE_BYTES);
  const target = new URL(AUTHORIZE_URL);
  target.searchParams.set("client_id", config.clientId);
  target.searchParams.set("redirect_uri", callbackUrl(url));
  // The scope comes from settings only. A scope in the query is ignored.
  target.searchParams.set("scope", config.scope);
  target.searchParams.set("state", state);
  return new Response(null, {
    status: 302,
    headers: {
      ...SAFE_HEADERS,
      Location: target.href,
      "Set-Cookie": stateCookie(state, STATE_MAX_AGE),
    },
  });
}

async function callback(request, url, config) {
  const code = single(url.searchParams, "code");
  const state = single(url.searchParams, "state");
  const saved = readStateCookie(request.headers.get("Cookie"));
  const valid =
    code !== null &&
    code.length <= MAX_CODE_LENGTH &&
    state !== null &&
    STATE_PATTERN.test(state) &&
    saved !== null &&
    STATE_PATTERN.test(saved) &&
    (await sameValue(state, saved));
  if (!valid) {
    // GitHub is never called without a matching state.
    return page(400, config.origin, failure());
  }
  const token = await exchange(code, url, config);
  if (token === null) return page(502, config.origin, failure());
  return page(200, config.origin, success(token));
}

/** Trade the code for a token. Returns the token or null; GitHub's reply never leaves here. */
async function exchange(code, url, config) {
  try {
    const response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "site-editor-login",
      },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code,
        redirect_uri: callbackUrl(url),
      }).toString(),
      // Never resend the client secret to another address.
      redirect: "manual",
      signal: AbortSignal.timeout(EXCHANGE_TIMEOUT_MS),
    });
    if (response.status !== 200) return null;
    const data = await response.json();
    if (!data || typeof data !== "object" || data.error !== undefined) return null;
    const token = data.access_token;
    if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
      return null;
    }
    return token;
  } catch {
    return null;
  }
}

function success(token) {
  return `authorization:${PROVIDER}:success:${JSON.stringify({ token, provider: PROVIDER })}`;
}

function failure() {
  return `authorization:${PROVIDER}:error:${JSON.stringify({
    message: "Sign-in did not finish. Try again.",
  })}`;
}

/**
 * The pop-up page. It tells the editing page it is ready, waits for the editing
 * page to answer from ALLOWED_ORIGIN, then sends the result to that origin only.
 */
function page(status, origin, message) {
  const nonce = randomToken(NONCE_BYTES);
  const note = status === 200 ? "Signing you in. This window closes by itself." : FAILED;
  const body = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Sign-in</title>
</head>
<body>
<p>${note}</p>
<script nonce="${nonce}">
(function () {
  "use strict";
  var origin = ${scriptString(origin)};
  var handshake = ${scriptString(HANDSHAKE)};
  var message = ${scriptString(message)};
  var opener = window.opener;
  if (!opener) return;
  function reply(event) {
    if (event.origin !== origin || event.source !== opener || event.data !== handshake) return;
    window.removeEventListener("message", reply);
    opener.postMessage(message, origin);
  }
  window.addEventListener("message", reply);
  opener.postMessage(handshake, origin);
})();
</script>
</body>
</html>
`;
  return new Response(body, {
    status,
    headers: {
      ...SAFE_HEADERS,
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      "Set-Cookie": stateCookie("", 0),
    },
  });
}

/** A JavaScript string literal that is also safe inside an HTML <script> element. */
function scriptString(value) {
  return JSON.stringify(String(value)).replace(
    /[<>&\u2028\u2029]/g,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`
  );
}

function text(status, body, clearState = false) {
  const headers = { ...SAFE_HEADERS, "Content-Type": "text/plain; charset=utf-8" };
  if (clearState) headers["Set-Cookie"] = stateCookie("", 0);
  return new Response(body, { status, headers });
}

function callbackUrl(url) {
  return `https://${url.host}/callback`;
}

function stateCookie(value, maxAge) {
  return `${STATE_COOKIE}=${value}; Max-Age=${maxAge}; Path=/; Secure; HttpOnly; SameSite=Lax`;
}

/** The state cookie's value, or null when it is missing or sent more than once. */
function readStateCookie(header) {
  if (!header) return null;
  const found = [];
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq !== -1 && part.slice(0, eq).trim() === STATE_COOKIE) {
      found.push(part.slice(eq + 1).trim());
    }
  }
  return found.length === 1 ? found[0] : null;
}

function single(params, name) {
  const values = params.getAll(name);
  return values.length === 1 && values[0] !== "" ? values[0] : null;
}

function randomToken(bytes) {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  let binary = "";
  for (const byte of buffer) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Constant-time comparison: both sides are hashed, then every byte is checked. */
async function sameValue(a, b) {
  const encoder = new TextEncoder();
  const [x, y] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  const left = new Uint8Array(x);
  const right = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left[i] ^ right[i];
  return diff === 0;
}
