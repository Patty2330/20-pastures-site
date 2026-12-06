"use strict";

// The login worker in self-edit/oauth-worker/, run with a fake env and a fake
// fetch. No network: every call to GitHub goes to the fake below.
const { describe, it, before, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { inspect } = require("node:util");
const { pathToFileURL } = require("node:url");

const workerDir = path.join(__dirname, "..", "self-edit", "oauth-worker");
const WORKER = "https://login.example.workers.dev";
const SITE = "https://example.com";
const CLIENT_ID = "fake-client-id-for-tests";
const CLIENT_SECRET = "fake-client-secret-for-tests";
const CODE = "fake-code-for-tests";
const TOKEN = "fake-token-for-tests";
const TOKEN_URL = "https://github.com/login/oauth/access_token";
const UNAVAILABLE = "Sign-in is not available.";
const ENV = Object.freeze({
  ALLOWED_ORIGIN: SITE,
  GITHUB_SCOPE: "public_repo",
  GITHUB_CLIENT_ID: CLIENT_ID,
  GITHUB_CLIENT_SECRET: CLIENT_SECRET,
});
// How Decap 3.18.0 reads the pop-up's result (decap-cms-lib-auth).
const DECAP_SUCCESS = /^authorization:github:success:(.+)$/;
const DECAP_ERROR = /^authorization:github:error:(.+)$/;
const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug", "trace", "dir", "table"];

let worker;
let fetchCalls;
let githubReply;
const realFetch = globalThis.fetch;

before(async () => {
  worker = (await import(pathToFileURL(path.join(workerDir, "index.js")).href)).default;
});

beforeEach(() => {
  fetchCalls = [];
  githubReply = () =>
    Response.json({ access_token: TOKEN, token_type: "bearer", scope: "public_repo" });
  globalThis.fetch = async (input, init = {}) => {
    fetchCalls.push({ url: String(input), init });
    return githubReply();
  };
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

/**
 * One request to the worker, with the console replaced by a spy. Every answer is
 * checked: the client secret and the code never appear in a body or a header, the
 * client id appears only in the redirect to GitHub, and the console sees nothing
 * sensitive.
 */
async function call(target, { env = ENV, cookie, method = "GET", base = WORKER, sensitive = [] } = {}) {
  const request = new Request(base + target, { method, headers: cookie ? { Cookie: cookie } : {} });
  const seen = [];
  const saved = {};
  for (const name of CONSOLE_METHODS) {
    saved[name] = console[name];
    console[name] = (...args) => seen.push(args);
  }
  let response;
  try {
    response = await worker.fetch(request, env, {});
  } finally {
    for (const name of CONSOLE_METHODS) console[name] = saved[name];
  }
  const body = await response.text();
  const headers = [...response.headers]
    .filter(([name]) => name !== "location")
    .map(([name, value]) => `${name}: ${value}`)
    .join("\n");
  const location = response.headers.get("location") || "";
  for (const value of [CLIENT_SECRET, CODE]) {
    assert.ok(!body.includes(value), `body must not include ${value}`);
    assert.ok(!headers.includes(value) && !location.includes(value), `headers must not include ${value}`);
  }
  assert.ok(!body.includes(CLIENT_ID) && !headers.includes(CLIENT_ID), "client id outside the redirect");
  if (location.includes(CLIENT_ID)) {
    assert.equal(new URL(location).origin, "https://github.com");
  }
  // A state this answer created counts too.
  const created = response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0].split("=")[1])
    .concat(location ? new URL(location).searchParams.getAll("state") : [])
    .filter(Boolean);
  const logged = seen.map((args) => args.map((arg) => inspect(arg, { depth: 10 })).join(" ")).join("\n");
  for (const value of [CLIENT_SECRET, CLIENT_ID, CODE, TOKEN, ...sensitive, ...created]) {
    assert.ok(!logged.includes(value), "the console must not see codes, tokens, state, or secrets");
  }
  return { response, body };
}

function parseCookie(response) {
  const list = response.headers.getSetCookie();
  assert.equal(list.length, 1, "one Set-Cookie header");
  const [pair, ...rest] = list[0].split(";").map((part) => part.trim());
  const eq = pair.indexOf("=");
  const attributes = new Map(
    rest.map((part) => {
      const i = part.indexOf("=");
      return i === -1 ? [part.toLowerCase(), true] : [part.slice(0, i).toLowerCase(), part.slice(i + 1)];
    })
  );
  return { name: pair.slice(0, eq), value: pair.slice(eq + 1), attributes };
}

function assertCleared(response) {
  const cookie = parseCookie(response);
  assert.match(cookie.name, /^__Host-/);
  assert.equal(cookie.value, "");
  assert.equal(cookie.attributes.get("max-age"), "0");
  assert.equal(cookie.attributes.get("path"), "/");
  assert.equal(cookie.attributes.get("secure"), true);
}

async function startAuth({ query = "?provider=github&site_id=example.com&scope=repo", env = ENV } = {}) {
  const { response, body } = await call(`/auth${query}`, { env });
  assert.equal(response.status, 302);
  assert.equal(body, "");
  const location = new URL(response.headers.get("location"));
  const cookie = parseCookie(response);
  const state = location.searchParams.get("state");
  return { response, location, cookie, state, header: `${cookie.name}=${cookie.value}` };
}

async function finish({ env = ENV, sensitive = [] } = {}) {
  const started = await startAuth();
  const result = await call(`/callback?code=${CODE}&state=${started.state}`, {
    env,
    cookie: started.header,
    sensitive: [started.state, ...sensitive],
  });
  return { ...result, started };
}

/** Run the pop-up's inline script against a fake window and opener. */
function runPage(body, { withOpener = true } = {}) {
  const scripts = [...body.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1, "one script element");
  const posted = [];
  const listeners = new Set();
  const opener = withOpener
    ? { postMessage: (data, targetOrigin) => posted.push({ data, targetOrigin }) }
    : null;
  const window = {
    opener,
    addEventListener: (type, listener) => type === "message" && listeners.add(listener),
    removeEventListener: (type, listener) => type === "message" && listeners.delete(listener),
  };
  vm.runInNewContext(scripts[0][2], { window });
  const deliver = (event) => {
    for (const listener of [...listeners]) listener(event);
  };
  return { posted, deliver, opener };
}

/** Act as Decap: check the handshake, echo it, and return the result message. */
function readResult(body) {
  const { posted, deliver, opener } = runPage(body);
  assert.deepEqual(posted, [{ data: "authorizing:github", targetOrigin: SITE }]);
  deliver({ origin: SITE, source: opener, data: "authorizing:github" });
  assert.equal(posted.length, 2);
  assert.equal(posted[1].targetOrigin, SITE);
  return posted[1].data;
}

function readError(body) {
  const message = readResult(body);
  const match = message.match(DECAP_ERROR);
  assert.ok(match, message);
  const data = JSON.parse(match[1]);
  assert.equal(typeof data.message, "string");
  return data;
}

function directives(csp) {
  return new Map(
    csp
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [name, ...values] = part.split(/\s+/);
        return [name, values.join(" ")];
      })
  );
}

function assertSafeHeaders(response) {
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
}

describe("login worker: /auth", () => {
  it("sends the browser to GitHub with the pinned scope, a state, and its own callback", async () => {
    const { response, location, state } = await startAuth();
    assert.equal(location.origin + location.pathname, "https://github.com/login/oauth/authorize");
    assert.deepEqual([...location.searchParams.keys()].sort(), ["client_id", "redirect_uri", "scope", "state"]);
    assert.equal(location.searchParams.get("client_id"), CLIENT_ID);
    assert.equal(location.searchParams.get("redirect_uri"), `${WORKER}/callback`);
    // The query asked for scope=repo. The setting wins.
    assert.equal(location.searchParams.get("scope"), "public_repo");
    // 32 random bytes as base64url: 256 bits.
    assert.match(state, /^[A-Za-z0-9_-]{43}$/);
    assertSafeHeaders(response);
    assert.equal(fetchCalls.length, 0);
  });

  it("takes the scope from GITHUB_SCOPE only", async () => {
    const cases = [
      [{ GITHUB_SCOPE: "repo" }, "?provider=github&scope=public_repo", "repo"],
      [{ GITHUB_SCOPE: undefined }, "?provider=github&scope=repo", "public_repo"],
      [{ GITHUB_SCOPE: "public_repo" }, "?provider=github&scope=repo,admin:org&scope=delete_repo", "public_repo"],
    ];
    for (const [change, query, expected] of cases) {
      const { location } = await startAuth({ env: { ...ENV, ...change }, query });
      assert.equal(location.searchParams.get("scope"), expected, query);
    }
  });

  it("keeps the state in a __Host- cookie: HttpOnly, Secure, SameSite=Lax, Path=/, ten minutes", async () => {
    const { cookie, state } = await startAuth();
    assert.equal(cookie.name, "__Host-site_editor_state");
    assert.equal(cookie.value, state);
    assert.equal(cookie.attributes.get("httponly"), true);
    assert.equal(cookie.attributes.get("secure"), true);
    assert.equal(cookie.attributes.get("samesite"), "Lax");
    assert.equal(cookie.attributes.get("path"), "/");
    assert.equal(cookie.attributes.get("max-age"), "600");
    assert.equal(cookie.attributes.has("domain"), false);
  });

  it("makes a new state every time", async () => {
    const states = new Set();
    for (let i = 0; i < 5; i += 1) states.add((await startAuth()).state);
    assert.equal(states.size, 5);
  });

  it("always uses an https callback", async () => {
    const { response } = await call("/auth?provider=github", { base: "http://login.example.workers.dev" });
    const location = new URL(response.headers.get("location"));
    assert.equal(location.searchParams.get("redirect_uri"), "https://login.example.workers.dev/callback");
  });

  it("refuses providers other than github", async () => {
    for (const query of ["", "?provider=gitlab", "?provider=GitHub", "?provider=github&provider=gitlab"]) {
      const { response } = await call(`/auth${query}`);
      assert.equal(response.status, 400, query);
      assert.equal(response.headers.get("location"), null);
      assert.deepEqual(response.headers.getSetCookie(), []);
    }
    assert.equal(fetchCalls.length, 0);
  });
});

describe("login worker: /callback state check", () => {
  it("answers 400 without calling GitHub when the state is wrong or missing", async () => {
    const { state, header, cookie } = await startAuth();
    const other = await startAuth();
    const flipped = state.slice(0, -1) + (state.endsWith("A") ? "B" : "A");
    const cases = {
      "no cookie": [`?code=${CODE}&state=${state}`, undefined],
      "another sign-in's state": [`?code=${CODE}&state=${other.state}`, header],
      "last character changed": [`?code=${CODE}&state=${flipped}`, header],
      "state too short": [`?code=${CODE}&state=${state.slice(0, 22)}`, `${cookie.name}=${state.slice(0, 22)}`],
      "no state": [`?code=${CODE}`, header],
      "empty state and cookie": [`?code=${CODE}&state=`, `${cookie.name}=`],
      "no code": [`?state=${state}`, header],
      "empty code": [`?code=&state=${state}`, header],
      "GitHub said no": [`?error=access_denied&state=${state}`, header],
      "state twice": [`?code=${CODE}&state=${state}&state=${state}`, header],
      "code twice": [`?code=${CODE}&code=${CODE}&state=${state}`, header],
      "cookie twice": [`?code=${CODE}&state=${state}`, `${header}; ${other.header}`],
      "cookie without the prefix": [`?code=${CODE}&state=${state}`, `site_editor_state=${state}`],
    };
    for (const [name, [query, cookieHeader]] of Object.entries(cases)) {
      const { response, body } = await call(`/callback${query}`, {
        cookie: cookieHeader,
        sensitive: [state, other.state],
      });
      assert.equal(response.status, 400, name);
      assert.equal(fetchCalls.length, 0, `${name}: GitHub must not be called`);
      assertCleared(response);
      assertSafeHeaders(response);
      assert.ok(!body.includes(state), `${name}: state echoed`);
      readError(body);
    }
  });
});

describe("login worker: /callback with a good state", () => {
  it("trades the code once at GitHub, with the secret only in the request body", async () => {
    const { response } = await finish();
    assert.equal(response.status, 200);
    assertCleared(response);
    assertSafeHeaders(response);
    assert.equal(fetchCalls.length, 1);
    const [{ url, init }] = fetchCalls;
    assert.equal(url, TOKEN_URL);
    assert.equal(init.method, "POST");
    assert.equal(init.redirect, "manual");
    const headers = new Headers(init.headers);
    assert.equal(headers.get("accept"), "application/json");
    const sent = new URLSearchParams(init.body);
    assert.equal(sent.get("client_id"), CLIENT_ID);
    assert.equal(sent.get("client_secret"), CLIENT_SECRET);
    assert.equal(sent.get("code"), CODE);
    assert.equal(sent.get("redirect_uri"), `${WORKER}/callback`);
    assert.ok(![...headers.values()].some((value) => value.includes(CLIENT_SECRET)));
  });

  it("posts the token only to the allowed origin, and only after an origin-checked handshake", async () => {
    const { body } = await finish();
    const { posted, deliver, opener } = runPage(body);
    // First message: the handshake, to the site only. No token yet.
    assert.deepEqual(posted, [{ data: "authorizing:github", targetOrigin: SITE }]);
    const ignored = [
      { origin: "https://evil.example.net", source: opener, data: "authorizing:github" },
      { origin: WORKER, source: opener, data: "authorizing:github" },
      { origin: "null", source: opener, data: "authorizing:github" },
      { origin: `${SITE}.evil.net`, source: opener, data: "authorizing:github" },
      { origin: SITE, source: {}, data: "authorizing:github" },
      { origin: SITE, source: opener, data: "authorizing:gitlab" },
      { origin: SITE, source: opener, data: { type: "authorizing:github" } },
    ];
    for (const event of ignored) {
      deliver(event);
      assert.equal(posted.length, 1, `answered ${JSON.stringify({ ...event, source: undefined })}`);
    }
    deliver({ origin: SITE, source: opener, data: "authorizing:github" });
    assert.equal(posted.length, 2);
    assert.equal(posted[1].targetOrigin, SITE);
    const match = posted[1].data.match(DECAP_SUCCESS);
    assert.ok(match, posted[1].data);
    assert.deepEqual(JSON.parse(match[1]), { token: TOKEN, provider: "github" });
    // One answer only.
    deliver({ origin: SITE, source: opener, data: "authorizing:github" });
    assert.equal(posted.length, 2);
    for (const { targetOrigin } of posted) assert.notEqual(targetOrigin, "*");
  });

  it("does nothing when the page has no opener", async () => {
    const { body } = await finish();
    const { posted } = runPage(body, { withOpener: false });
    assert.deepEqual(posted, []);
  });

  it("allows only its own nonce-tagged script, with a fresh nonce per answer", async () => {
    const first = await finish();
    const second = await finish();
    const nonces = [];
    for (const { response, body } of [first, second]) {
      assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
      const tags = [...body.matchAll(/<script\b([^>]*)>/g)];
      assert.equal(tags.length, 1);
      const nonce = tags[0][1].match(/^ nonce="([A-Za-z0-9_-]{22,})"$/)?.[1];
      assert.ok(nonce, `script tag: ${tags[0][0]}`);
      const csp = response.headers.get("content-security-policy");
      assert.ok(csp, "Content-Security-Policy header");
      const policy = directives(csp);
      assert.equal(policy.get("default-src"), "'none'");
      assert.equal(policy.get("script-src"), `'nonce-${nonce}'`);
      assert.equal(policy.get("base-uri"), "'none'");
      assert.equal(policy.get("frame-ancestors"), "'none'");
      assert.doesNotMatch(csp, /unsafe-|\*/);
      nonces.push(nonce);
    }
    assert.notEqual(nonces[0], nonces[1]);
  });

  it("escapes a token that tries to end the script", async () => {
    const nasty = `gho_x</script><script>alert(1)</script><!--&"'\\\u2028\u2029`;
    githubReply = () => Response.json({ access_token: nasty });
    const { body } = await finish({ sensitive: [nasty] });
    assert.equal(body.split("</script>").length - 1, 1, "only the page's own closing tag");
    assert.equal(body.split("<script").length - 1, 1, "only the page's own script");
    assert.ok(!body.includes("<!--"));
    assert.ok(!body.includes("\u2028") && !body.includes("\u2029"));
    const script = body.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)[1];
    assert.doesNotMatch(script, /[<>&]/, "<, >, and & are escaped");
    // The escaped value still reaches Decap unchanged.
    const message = readResult(body);
    const match = message.match(/^authorization:github:success:([\s\S]+)$/);
    assert.equal(JSON.parse(match[1]).token, nasty);
  });

  it("never shows the client secret, the code, or the state", async () => {
    const { body, response, started } = await finish();
    for (const value of [CLIENT_SECRET, CODE, started.state, CLIENT_ID]) {
      assert.ok(!body.includes(value));
      assert.ok(![...response.headers.values()].some((header) => header.includes(value)));
    }
  });
});

describe("login worker: GitHub failures", () => {
  it("tells the editing page that sign-in failed, without GitHub's reply", async () => {
    const description = "The code passed is incorrect or expired.";
    const replies = {
      "error reply": () =>
        Response.json({ error: "bad_verification_code", error_description: description, error_uri: "https://docs.github.com/x" }),
      "error with a token": () => Response.json({ error: "bad_verification_code", access_token: TOKEN }),
      "server error": () => Response.json({ access_token: TOKEN }, { status: 500 }),
      "redirect": () => new Response(null, { status: 302, headers: { Location: "https://elsewhere.example.net/" } }),
      "not JSON": () => new Response("<html>bad_verification_code</html>", { status: 200 }),
      "JSON null": () => Response.json(null),
      "empty token": () => Response.json({ access_token: "" }),
      "number token": () => Response.json({ access_token: 12345 }),
      "no token": () => Response.json({ token_type: "bearer" }),
      "huge token": () => Response.json({ access_token: "a".repeat(5000) }),
      "network error": () => {
        throw new Error(`network down ${CLIENT_SECRET} bad_verification_code`);
      },
    };
    for (const [name, reply] of Object.entries(replies)) {
      fetchCalls = [];
      githubReply = reply;
      const { response, body } = await finish();
      assert.equal(response.status, 502, name);
      assert.equal(fetchCalls.length, 1, name);
      assertCleared(response);
      assertSafeHeaders(response);
      for (const raw of ["bad_verification_code", description, "docs.github.com", TOKEN, "elsewhere"]) {
        assert.ok(!body.includes(raw), `${name}: body shows ${raw}`);
      }
      const data = readError(body);
      assert.ok(!data.message.includes("bad_verification_code"), name);
    }
  });
});

describe("login worker: settings fail closed", () => {
  const badOrigins = [
    undefined,
    "",
    "*",
    "null",
    "example.com",
    "http://example.com",
    "https://example.com/",
    "https://example.com/admin",
    "https://example.com?x=1",
    "https://example.com#top",
    "https://user@example.com",
    "https://EXAMPLE.com",
    "https://example.com:443",
    " https://example.com",
    "https://example.com, https://other.com",
    "http://localhost.evil.net",
    "http://127.0.0.1.evil.net",
    "http://[::1]:4000",
    "ftp://example.com",
    "javascript:alert(1)",
    "https://change-me.example",
  ];
  const badSettings = [
    ...badOrigins.map((origin) => ({ ALLOWED_ORIGIN: origin })),
    { GITHUB_CLIENT_ID: undefined },
    { GITHUB_CLIENT_ID: "" },
    { GITHUB_CLIENT_SECRET: undefined },
    { GITHUB_CLIENT_SECRET: "" },
    { GITHUB_CLIENT_SECRET: `${CLIENT_SECRET}\n` },
    { GITHUB_SCOPE: "admin:org" },
    { GITHUB_SCOPE: "repo,admin:org" },
    { GITHUB_SCOPE: "user" },
  ];

  it("answers the same generic 500 for every bad or missing setting", async () => {
    const { state, header } = await startAuth();
    for (const change of badSettings) {
      const env = { ...ENV, ...change };
      const label = JSON.stringify(change);
      const auth = await call("/auth?provider=github", { env });
      assert.equal(auth.response.status, 500, label);
      assert.equal(auth.body, UNAVAILABLE, label);
      assert.equal(auth.response.headers.get("location"), null, label);
      assert.deepEqual(auth.response.headers.getSetCookie(), [], label);
      assertSafeHeaders(auth.response);

      const back = await call(`/callback?code=${CODE}&state=${state}`, { env, cookie: header, sensitive: [state] });
      assert.equal(back.response.status, 500, label);
      assert.equal(back.body, UNAVAILABLE, label);
      assertCleared(back.response);
    }
    assert.equal(fetchCalls.length, 0);
    // null, because undefined would pick up the default ENV in call().
    assert.equal((await call("/auth?provider=github", { env: null })).response.status, 500);
  });

  it("refuses the placeholder origin in wrangler.toml", async () => {
    const toml = fs.readFileSync(path.join(workerDir, "wrangler.toml"), "utf8");
    const placeholder = toml.match(/^ALLOWED_ORIGIN = "([^"]*)"$/m)[1];
    const { response } = await call("/auth?provider=github", { env: { ...ENV, ALLOWED_ORIGIN: placeholder } });
    assert.equal(response.status, 500);
  });

  it("accepts an https origin, or http only for localhost and 127.0.0.1", async () => {
    for (const origin of ["https://example.com", "https://www.example.com:8443", "http://localhost:4000", "http://127.0.0.1:4000"]) {
      const { location } = await startAuth({ env: { ...ENV, ALLOWED_ORIGIN: origin } });
      assert.equal(location.origin, "https://github.com", origin);
    }
  });

  it("posts only to the configured origin", async () => {
    const env = { ...ENV, ALLOWED_ORIGIN: "http://localhost:4000" };
    const started = await startAuth({ env });
    const { body } = await call(`/callback?code=${CODE}&state=${started.state}`, {
      env,
      cookie: started.header,
      sensitive: [started.state],
    });
    const { posted, deliver, opener } = runPage(body);
    deliver({ origin: SITE, source: opener, data: "authorizing:github" });
    deliver({ origin: "http://localhost:4000", source: opener, data: "authorizing:github" });
    assert.deepEqual(posted.map((item) => item.targetOrigin), ["http://localhost:4000", "http://localhost:4000"]);
  });
});

describe("login worker: routes", () => {
  it("answers 404 to everything but GET /auth and GET /callback", async () => {
    const cases = [
      ["GET", "/"],
      ["GET", "/auth/"],
      ["GET", "/Auth?provider=github"],
      ["GET", "/auth/refresh?provider=github"],
      ["GET", "/callback/x"],
      ["GET", "//auth?provider=github"],
      ["GET", "/admin/"],
      ["GET", "/favicon.ico"],
      ["POST", "/auth?provider=github"],
      ["POST", "/callback?code=x&state=y"],
      ["HEAD", "/auth?provider=github"],
      ["OPTIONS", "/callback"],
      ["PUT", "/auth"],
    ];
    for (const [method, target] of cases) {
      const { response } = await call(target, { method });
      assert.equal(response.status, 404, `${method} ${target}`);
      assert.deepEqual(response.headers.getSetCookie(), []);
      assert.equal(response.headers.get("location"), null);
    }
    assert.equal((await call("/nope", { env: {} })).response.status, 404);
    assert.equal(fetchCalls.length, 0);
  });
});

describe("login worker: source and settings files", () => {
  const source = fs.readFileSync(path.join(workerDir, "index.js"), "utf8");

  it("has no dependencies and no logging", () => {
    assert.doesNotMatch(source, /^\s*import\s/m);
    assert.doesNotMatch(source, /\brequire\s*\(|\bimport\s*\(/);
    assert.doesNotMatch(source, /\bconsole\b/);
    assert.doesNotMatch(source, /postMessage\([^)]*["'`]\*["'`]/);
  });

  it("is an ES module package with nothing else in package.json", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(workerDir, "package.json"), "utf8"));
    assert.deepEqual(pkg, { private: true, type: "module" });
  });

  it("keeps wrangler.toml to a neutral name and two plain vars, with no secrets", () => {
    const toml = fs.readFileSync(path.join(workerDir, "wrangler.toml"), "utf8");
    const values = {};
    let table = "";
    for (const raw of toml.split("\n")) {
      const line = raw.trim();
      if (line === "" || line.startsWith("#")) continue;
      const header = line.match(/^\[([A-Za-z0-9_.]+)\]$/);
      if (header) {
        table = header[1];
        continue;
      }
      const pair = line.match(/^([A-Za-z0-9_]+)\s*=\s*(.+)$/);
      assert.ok(pair, `unexpected line: ${line}`);
      values[table ? `${table}.${pair[1]}` : pair[1]] = pair[2];
    }
    assert.deepEqual(Object.keys(values).sort(), [
      "compatibility_date",
      "main",
      "name",
      "observability.enabled",
      "vars.ALLOWED_ORIGIN",
      "vars.GITHUB_SCOPE",
    ]);
    assert.equal(values.name, '"site-editor-login"');
    assert.equal(values.main, '"index.js"');
    assert.match(values.compatibility_date, /^"\d{4}-\d{2}-\d{2}"$/);
    assert.equal(values["observability.enabled"], "false");
    assert.equal(values["vars.ALLOWED_ORIGIN"], '"https://CHANGE-ME.example"');
    assert.equal(values["vars.GITHUB_SCOPE"], '"public_repo"');
    for (const key of Object.keys(values)) {
      assert.doesNotMatch(key, /secret|token|password|client|key|credential/i, key);
    }
    // Nothing that looks like a real GitHub token, client id, or secret, even in a comment.
    assert.doesNotMatch(toml, /\bgh[opsuar]_[A-Za-z0-9]{20,}|\bgithub_pat_|\bIv[0-9]\.[0-9a-f]{8,}|\bOv23[A-Za-z0-9]{8,}|\b[0-9a-f]{32,}\b/);
  });
});
