# Bottled Eden website

A small website for a handmade terrarium business, with:

- **Home**: welcome, what's on offer, the next market, and a bit about the maker
- **Shop** (`/shop`): terrarium keyrings with prices and *Enquire to order* buttons
- **Where I'll be** (`/markets`): a calendar of makers markets you can edit from the admin page
- **Portfolio** (`/portfolio`): a gallery of past work, with a closer view when you click
- **Contact & commissions** (`/contact`): a commission and order form for the North East
- **Admin** (`/admin`): a password-protected page for managing market dates and portfolio pieces (with photo uploads) and for reading messages

It needs only [Node.js](https://nodejs.org) 18 or newer. There's nothing to `npm install`.

---

## Running it on your computer

```powershell
$env:ADMIN_PASSWORD = "choose-a-good-password"
npm start
```

Then open <http://localhost:3000>. The admin page is at <http://localhost:3000/admin>. There's also a small *Admin* link in the footer.

If you don't set `ADMIN_PASSWORD`, a temporary password is made up and printed in the terminal each time the server starts.

---

## Changing things

| What | Where |
|---|---|
| Business name, tagline, your name, email, Instagram/Facebook links, area covered | `config.json` |
| Keyrings in the shop (name, price, description, picture, sold out) | `public/content/products.json` |
| Portfolio pieces and their photos | The **Admin** page → *Portfolio* tab, no file editing needed |
| Shop photos | Put them in `public/img/` and point to them, e.g. `"image": "/img/my-photo.jpg"` |
| Colours and fonts | The top of `public/css/style.css` (`:root { … }`) |
| Page wording | `views/*.html` |
| Market dates | The **Admin** page → *Markets calendar* tab |

### Shop items

Each keyring in `products.json` looks like this:

```json
{
  "name": "Fern Glade",
  "price": 14,
  "image": "/img/fern-glade.jpg",
  "description": "Curling preserved fern fronds and a smooth river stone…",
  "status": "available",
  "badge": "New"
}
```

- `status`: `"available"` or `"sold-out"`
- `badge` is optional. It's a little label such as `"New"` or `"Bestseller"`.
- Square photos look best in the shop (around 800×800).

### Portfolio

Add, edit, reorder and delete pieces in the admin page's **Portfolio** tab:

- Choose a photo straight from your phone or computer (JPEG, PNG or WebP). It's shrunk to at most 1600 pixels across before uploading, which also removes hidden details such as GPS location.
- New pieces go to the top. Use the ↑ ↓ buttons to change the order; the portfolio page reads left to right in that order.
- Categories (e.g. *Commission*, *Market piece*) become filter buttons on the portfolio page.
- Replacing or deleting a piece also deletes its old photo.

The six example pieces come from `public/content/portfolio.json`. That file is only the starting set: after the first change in the admin page, the portfolio is saved in the data folder instead.

### Placeholder pictures

The drawings currently on the site are placeholders made by `tools/make-illustrations.js`. Replace them with real photos whenever you're ready.

### Logo

The original logo artwork is kept in `assets/logo-original.webp`. The site uses trimmed copies made from it:

- `public/img/logo.webp`: the big version on the home page
- `public/img/logo-small.webp`: the header, footer and admin login
- `public/img/favicon-64.png` and `public/img/apple-touch-icon.png`: the browser tab and phone home-screen icons

---

## Where the data lives

Market dates, portfolio pieces and contact messages are saved as JSON files in the `data/` folder, or in the folder named by the `DATA_DIR` setting. Uploaded photos go in `data/uploads/`. **Back this whole folder up now and then.**

Messages arrive in the **Messages** tab on the admin page, with a *Reply by email* button. The site doesn't email you when a message arrives yet, so check the admin page regularly.

---

## Putting it online

The site needs a host that runs Node.js **and keeps files between restarts**, because that's where the markets, portfolio, photos and messages are stored. Good options:

- **Railway**: create a service from this folder or its GitHub repo, add a *Volume* mounted at `/data`, and set these variables:
  - `ADMIN_PASSWORD`: a strong password
  - `DATA_DIR` = `/data`
  - `TRUST_PROXY` = `1`
- **Render**: a *Web Service* with a *Persistent Disk* (for example mounted at `/var/data`), and the same variables with `DATA_DIR=/var/data`. Render's free plan doesn't keep files, so a disk needs a paid plan.
- **Any small VPS** (e.g. a £4–5/month server): run `npm start` behind a reverse proxy such as Caddy, which also sets up HTTPS for you.

Start command: `npm start`. The site listens on the `PORT` the host provides.

Settings:

| Variable | What it does |
|---|---|
| `ADMIN_PASSWORD` | Password for the admin page (**required** in production) |
| `DATA_DIR` | Folder for markets, portfolio, uploaded photos and messages (default `./data`) |
| `PORT` | Port to listen on (default 3000) |
| `TRUST_PROXY` | Set to `1` when running behind a host's proxy (Railway, Render, Caddy) so logins use secure cookies and rate limits work per visitor |

Once it's live, point your own domain (e.g. `bottlededen.co.uk`) at it from the host's settings.
