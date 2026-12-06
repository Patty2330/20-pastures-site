# Your editing page

This part is for the business owner.

## What it is

Your website can have a private editing page. You change words, hours, prices, and photos there. You do not need to touch any code.

Your address is your website address with `/admin/` on the end. For example: `https://example.com/admin/`. Save it as a bookmark.

The page is not listed on your site. Search engines are asked to skip it. Only people you have given access can save changes.

## Before your first visit

You need a GitHub account. GitHub is where your website is kept. Your web person will help you set it up.

- Use a strong password.
- Turn on two-step sign-in.
- It is safest to use an account that holds only your website.

## Sign in

1. Open your editing page.
2. Choose **sign in with GitHub**. The button says **Login with GitHub**.
3. A small window opens. Sign in there. Say yes if GitHub asks for permission.
4. If no window opens, let your browser show pop-ups for your site. Then try again.

## Make a change

1. Open **Business details**.
2. Change what you need. Click an item in a list to open it.
3. Press **Publish**, then **Publish now**.
4. Wait a few minutes. Then reload your website and look.

If you do not see the change after ten minutes, call your web person.

Your website has a light/dark button at the top of each page. Look at your change both ways. The editing page keeps its own look and does not follow that button.

## Photos

- Add a photo with the **Choose an image** button next to the item. Do not use the **Media** tab at the top.
- Each photo must be smaller than 2 MB. Phone photos are often bigger. Send yourself a "medium" size copy, or shrink it first.
- Write a short description for your main photo and for each photo in the gallery. Say what the photo shows. People who cannot see it will hear your words. The page will not save without it.
- Use your own photos. Only upload photos you have the right to use.
- Ask people before you post pictures of them.
- Think before you upload. Others may still be able to find a photo after you remove it.

## Prices and claims

Prices are optional. Leave a price empty to hide it. Only write prices, licenses, and promises that are true today.

## Fields to leave alone

**Web3Forms access key** and **Email subject** control your contact form. Ask your web person before you change them.

## Stay safe

- Never share your password or sign-in codes. Your web person does not need them.
- Sign out when you use a shared computer. Sign out of the editing page and of GitHub.
- If you lose a phone or laptop, or something looks wrong, call your web person right away.

---

# Operator setup

This part is for whoever builds and hosts the site.

The editor is [Decap CMS](https://decapcms.org/), off until you switch it on. It commits straight to the site's branch. Use one repo, one GitHub OAuth App, one login worker, and one allowed origin per client site.

## 1. Host the site

**Recommended: Cloudflare Pages.** It has a free tier, rebuilds on every push, and the client can own the account.

1. In the client's Cloudflare account, create a Pages project and connect the site repo.
2. Build command: `bundle exec jekyll build`. Output folder: `_site`. Set the environment variable `JEKYLL_ENV=production`.
3. Check that the build uses the Ruby version in `.ruby-version`. Set `RUBY_VERSION` in the project if it does not.
4. Add the client's domain. Set `url` in `_config.yml` to it.

**GitHub Pages client:** the template's deploy workflow runs only by hand, so saved edits would never publish. In **that client's repo only**, add a push trigger to `.github/workflows/pages.yml`, using the branch the editor writes to:

```yaml
on:
  push:
    branches: [main]
  workflow_dispatch:
```

Do not make this change in the template. A project site (`https://name.github.io/repo/`) shares its origin with every other Pages site on that account, so give a self-edit client a custom domain.

Pick one canonical origin. Redirect `www` to the bare domain, or the other way round. Sign-in works from that one origin only.

## 2. Access and scope

The person editing needs write access to the repo. Branch protection that requires pull requests blocks saving.

| Site repo | `--scope` and `GITHUB_SCOPE` |
| --- | --- |
| Public | `public_repo` (default) |
| Private | `repo` |

An OAuth App cannot be limited to one repo. The sign-in token can write to every public repo (`public_repo`), or every repo (`repo`), that the account can write to. That is why the client should use an account that holds only the site.

## 3. Login worker and OAuth App

The worker in `self-edit/oauth-worker/` finishes the GitHub sign-in. It serves `/auth` and `/callback`. Deploy it to the client's Cloudflare account.

1. In `self-edit/oauth-worker/wrangler.toml`, you may rename the worker for this client (the default is `site-editor-login`). Under `[vars]`, set:
   - `ALLOWED_ORIGIN`: the site's origin, such as `https://example.com`. Scheme and host only, lowercase, no path, no trailing slash, no `:443`, never `*`. Only `http://localhost` and `http://127.0.0.1` may use `http`. The worker refuses every sign-in while the `CHANGE-ME` placeholder is there.
   - `GITHUB_SCOPE`: `public_repo` or `repo`, matching the table above. The worker ignores any scope the editing page asks for and uses this one.

   If a setting or secret is missing or wrong, the worker answers every sign-in with a plain "Sign-in is not available." It does not say which setting is wrong, so check all four. `wrangler.toml` also turns off Workers request logs, because `/callback` addresses carry a one-time code. Leave them off.
2. Deploy and note the worker's address, such as `https://site-editor-login.your-account.workers.dev`. That address, with no path, is the `--auth-url` in step 4.

   ```bash
   cd self-edit/oauth-worker
   npx wrangler deploy
   ```

3. In the GitHub account that will own it, go to **Settings → Developer settings → OAuth Apps → New OAuth App**.
   - Homepage URL: the site address.
   - Authorization callback URL: the worker address plus `/callback`, such as `https://site-editor-login.your-account.workers.dev/callback`.
4. Store the client id and a new client secret in the worker. Paste each value at the prompt:

   ```bash
   npx wrangler secret put GITHUB_CLIENT_ID
   npx wrangler secret put GITHUB_CLIENT_SECRET
   ```

Never put either value in a file, a commit, a command line, a chat, or an email.

## 4. Switch it on

From the repo root (Ruby and Node 22):

```bash
node scripts/self-edit.js on \
  --repo owner/site-repo \
  --branch main \
  --site-url https://example.com \
  --auth-url https://your-worker.example.workers.dev
npm run check
git add admin
git commit -m "Turn on the editing page"
```

Add `--scope repo` for a private repo. The same settings can come from `SELF_EDIT_REPO`, `SELF_EDIT_BRANCH`, `SELF_EDIT_SITE_URL`, `SELF_EDIT_AUTH_URL`, and `SELF_EDIT_SCOPE`. `node scripts/self-edit.js status` prints `off`, `on`, `on (local)`, or `unmanaged`.

Push, wait for the build, then open `/admin/` on the live site. Sign in, change something small, publish, and confirm that a commit lands and the site rebuilds.

`admin/` is generated. Do not edit it. Change `self-edit/admin/` and run `on` again with the same settings.

## 5. Test locally

No OAuth App or worker is needed. Start from a clean working tree, because saving writes to your real files.

```bash
node scripts/self-edit.js on --local
npx decap-server@3.11.6          # terminal 1, from the repo root
bundle exec jekyll serve         # terminal 2
```

Open `http://localhost:4000/admin/` (add `baseurl` if the site has one). When done, run `node scripts/self-edit.js off`, review `git status`, and discard test edits. Never commit an `admin/` written with `--local`. Running `on --local` replaces a live `admin/`, so restore that one with `git restore admin` instead of running `off`.

## 6. Switch it off

```bash
node scripts/self-edit.js off
git add -A admin
git commit -m "Turn off the editing page"
```

Push and rebuild. Then delete the worker (`npx wrangler delete`) and the OAuth App. `off` refuses to delete an `admin/` folder that holds anything it did not write.

## Rotate the secret

Do this on a schedule, when someone leaves, or when a value may have leaked.

1. In the OAuth App, generate a new client secret.
2. Run `npx wrangler secret put GITHUB_CLIENT_SECRET` and paste it.
3. Sign in on the editing page to confirm it works.
4. Delete the old secret in the OAuth App.

If a sign-in token may have leaked, also choose **Revoke all user tokens** on the OAuth App.

## Update the editor version

`self-edit/decap.json` is the only place the version is pinned. The page loads that one file from jsDelivr, and the browser refuses it if the hash differs.

1. Read the Decap release notes.
2. Download the exact new file into an empty folder and hash it:

   ```bash
   curl -sSfLO https://cdn.jsdelivr.net/npm/decap-cms@X.Y.Z/dist/decap-cms.js
   echo "sha384-$(openssl dgst -sha384 -binary decap-cms.js | openssl base64 -A)"
   ```

3. Change `version`, `url`, and `integrity` in `decap.json`.
4. Run `npm test` and `npm run check`.
5. Run the local test. Confirm that a hero photo and a gallery photo without a description are refused, and that a file over 2 MB is refused.
6. Run `on` again in each client repo.

## Limits to know

- The 2 MB cap applies to uploads started from a photo field. Uploads from the **Media** tab are not capped. The template does not resize photos.
- Removing a photo from a list leaves the file in `images/` and in git history.
- The editing page depends on jsDelivr being reachable.
- Saving rewrites `_data/site.yml` and drops its comments.
- Pages CMS (`.pages.yml`) edits the same file. Pick one editor per client so two people do not overwrite each other.
