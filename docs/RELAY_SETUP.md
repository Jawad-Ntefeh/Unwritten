# Setting up your own relay (free, all on the Cloudflare website)

Some AI providers refuse calls that come straight from a web page. The browser blocks
them because of a rule called CORS. **Cloudflare Workers AI is one of these.** Its REST API
(`api.cloudflare.com`) sends no CORS headers, so the game cannot call it directly. The relay
is a tiny program that you run on your own free Cloudflare account. The game sends the
request to your relay, and the relay forwards it to the provider.

What the relay does and does not do:

- It forwards a request only to the providers on its allow-list.
- It answers only pages from the game's address, `https://jawad-ntefeh.github.io`.
- It stores nothing and logs nothing.
- Your key passes through it on the way to the provider, exactly as it would from the
  browser. The relay runs on your account, so nobody else sees your key.
- It costs nothing on the free plan. Cloudflare's free plan allows 100,000 Worker requests a
  day, and a life in the game makes at most a handful of pictures.

You need a Cloudflare account (free). You do not need to install anything. Every step happens
on the Cloudflare website.

---

## Part 1: create the relay Worker (about 5 minutes)

1. **Sign in** at `https://dash.cloudflare.com`. If you have no account, choose **Sign up**,
   enter an email and a password, and confirm the email.
   _Screen: the Cloudflare dashboard home, with your account name at the top left and a menu
   down the left side._

2. In the left menu, open **Compute (Workers)**, then **Workers & Pages**. In some versions of
   the dashboard it is just **Workers & Pages**.
   _Screen: a list of your Workers and Pages projects. It is empty if you have none yet. A
   blue **Create** (or **Create application**) button sits at the top right._

3. Select **Create** (or **Create application**). Then choose to start from the
   **Hello World** template ("Start with Hello World!").
   _Screen: a page with tiles of templates. The Hello World tile is usually first._

4. **Name** the Worker, for example `unwritten-relay`. Then select **Deploy**.
   _Screen: a name field with a preview of the address underneath, like
   `unwritten-relay.<your-subdomain>.workers.dev`. After deploying, a "Congratulations" page
   shows that address._

5. Select **Edit code** (also labelled **Continue to project**, then **Edit code**).
   _Screen: an online code editor. The file list is on the left, a `worker.js` (or
   `index.js`) file is open in the middle with a few lines of "Hello World" code, and a
   preview panel is on the right._

6. **Replace all the code** in that file:
   - Open `relay/cloudflare-worker.js` from this repository on GitHub
     (`https://github.com/Jawad-Ntefeh/Unwritten/blob/main/relay/cloudflare-worker.js`). Use
     the **Copy raw file** button (two overlapping squares, top right of the code), or select
     all the text and copy it.
   - In the Cloudflare editor, click inside the code, select everything (Ctrl+A, or Cmd+A on
     a Mac), and paste.

7. Select **Deploy** (top right of the editor), then confirm with **Save and deploy** if
   asked.
   _Screen: a short "Deployed" or "Version saved" message near the top._

8. **Copy your relay address.** It is shown above the editor and on the Worker's overview
   page, for example `https://unwritten-relay.<your-subdomain>.workers.dev`. This address is
   your **Relay URL**.

### Turn off logs (recommended)

Cloudflare turns on "Workers Logs" for new Workers by default. The relay code itself logs
nothing. Cloudflare can still record basic facts about each request, such as the time and
the address. To keep nothing at all:

9. Open the Worker (Workers & Pages, then `unwritten-relay`), then the **Settings** tab.
10. Find **Observability** (or **Logs**) and switch **Workers Logs** off. Also switch off
    **Traces**, if it is shown.
    _Screen: a Settings page with sections such as Domains & Routes, Variables, and
    Observability. Each has an on/off switch or an Edit pencil._

### Check that it works

11. Open your Relay URL in a new browser tab. You should see the text
    **"This relay only serves the Unwritten game."** That answer is correct: the relay
    refuses every page except the game.

---

## Part 2: get your Workers AI account ID and API token

1. In the dashboard, open **AI**, then **Workers AI**. The direct link is
   `https://dash.cloudflare.com/?to=/:account/ai/workers-ai`.
2. Select **Use REST API**.
   _Screen: a panel with two sections: "Get API token" and "Get Account ID"._
3. Under **Get Account ID**, copy the **Account ID**. It is 32 letters and digits.
4. Under **Get API token**, select **Create a Workers AI API Token**. Review the prefilled
   page (its permissions are **Workers AI - Read** and **Workers AI - Edit**), then select
   **Create API Token**, then **Copy API Token**.
   - The token is shown only once. You can paste it straight into the game. Keep a copy
     somewhere safe if you want to reuse it.
   - If you make a token by hand instead (My Profile, API Tokens), it needs both
     **Workers AI - Read** and **Workers AI - Edit**.

The free plan includes **10,000 Neurons a day** of Workers AI at no charge. Costs per picture,
in Neurons:

| Model                 | Roughly | Pictures a day on the free plan |
| --------------------- | ------- | ------------------------------- |
| FLUX.1 schnell        | ~60     | about 150                       |
| FLUX.2 klein 4B       | ~110    | about 90                        |
| Leonardo Phoenix 1.0  | ~2,400  | about 4                         |
| Leonardo Lucid Origin | ~3,000  | about 3                         |

---

## Part 3: connect the game

1. Open the game at `https://jawad-ntefeh.github.io/Unwritten/` and select **Settings**.
2. In **[ART AI]**:
   - **Provider**: Cloudflare Workers AI (needs a relay)
   - **Account ID**: paste it
   - **Model**: leave it blank for FLUX.1 schnell, or type another model (suggestions appear
     as you type): `@cf/black-forest-labs/flux-2-klein-4b`, `@cf/black-forest-labs/flux-2-dev`,
     `@cf/leonardo/lucid-origin`, `@cf/leonardo/phoenix-1.0`
   - **API token**: paste it
   - **Relay URL**: paste your relay address from Part 1, step 8
   - Tick **Remember the key on this device** if you do not want to paste the token again
     after closing the tab.
3. Select **Test connection**. This is free: it only looks the model up. You should see
   **"Connected to Cloudflare (@cf/…)"**.
4. Select **Back** and begin a new life. The world picture and the first portrait are painted
   at birth. Then one portrait is painted per life chapter, and a last one is painted at
   death.

The same relay also works for the **[STORY AI]** slot with Cloudflare text models. It works
for the other built-in providers too, but they do not need it.

---

## If something goes wrong

| What you see                                            | What to do                                                                                                                                                         |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| "Could not reach Cloudflare…"                           | Check the Relay URL. It must start with `https://`, with nothing after `.workers.dev`. Open it in a tab; you should see the "only serves the Unwritten game" text. |
| "Cloudflare rejected the key or token"                  | Make a new token with **Workers AI - Read** and **Workers AI - Edit** and paste it again. Check that the Account ID belongs to the same account.                   |
| "That provider is not on this relay's allow-list"       | The provider's host is missing from `ALLOWED_HOSTS` at the top of the relay code. Add it in the editor and deploy again.                                           |
| "This relay only serves the Unwritten game" in the game | You play from a different address. Change `ALLOWED_ORIGIN` at the top of the relay code to that address (for example `http://localhost:5173`) and deploy again.    |
| "Cloudflare has no model named…"                        | Check the spelling. Model names start with `@cf/`. The full list is in the Workers AI dashboard under **Models**.                                                  |
| "Too many requests"                                     | You have used today's free Neurons. They reset every day at 00:00 UTC.                                                                                             |

To remove the relay, open it in **Workers & Pages**, go to **Settings**, and choose
**Delete**. To revoke the token, go to **My Profile**, then **API Tokens**, and delete it.
