# PoloCustom

**Custom t-shirts designed in 3D, made by certified workshops in Lima, Peru.**
Live at [polocustom.vercel.app](https://polocustom.vercel.app).

Customers upload their own logo or artwork, place it on a 3D shirt in real centimetres, see the price update as they go, and order anything from a single piece to hundreds. Each order is routed to a certified partner workshop, which produces it from a printable job sheet. PoloCustom checks every piece before delivery.

## The store

### For customers: the studio (`/studio`)

- **Garments:** three fits. **Boxy B-001** (our own pattern, rendered from the real CLO3D garment), **Regular** and **Oversize**. Sizes S, M and L with real flat measurements, plus a "what size am I?" helper based on height and build.
- **Fabrics:** Jersey 30/1, Jersey 20/1, Heavy 24/1, Peruvian Pima cotton and Dry fit, in 10 colours.
- **Design:**
  - Upload PNG, SVG, JPG or WEBP, or add text in five typefaces.
  - Drag the design straight onto the garment, resize it in cm and rotate it.
  - Work on the front and back.
  - Low-resolution artwork is flagged before ordering.
- **3D and 2D views:** orbit the sewn garment, or switch to 2D to see it unfold into its flat pattern pieces, then pan and zoom.
- **Techniques:** DTF, screen printing (priced by number of ink colours), embroidery and sublimation. Each one has its own minimum quantity and production time.
- **Live pricing:** the price depends on garment, fabric, print size per side, technique and quantity. Volume discounts start at 12, 24, 50 and 100 pieces, and the delivery estimate is shown in business days.
- **Content export:** download a PNG mockup or a 360° video of the design, ready for social media.
- **Checkout:**
  - Pay online with Mercado Pago, or coordinate by WhatsApp (Yape, Plin or bank transfer).
  - Delivery options: Lima delivery, shipping to the provinces, or pickup.
  - Every order gets a tracking page at `/pedido/PC-XXXXXX`.

### For partners: workshops and operators (`/talleres`, `/portal`)

- **Recruiting page:** an earnings estimator, the five partner types (sewing workshop, printer, embroiderer, independent operator, delivery), the certification steps, an FAQ and an application form.
- **Certification:** application → visit → paid test sample → certified. Certified partners receive a code (`TAL-XXXX`) and a private access key.
- **Partner portal:**
  - Partners accept or decline job offers and see their pay for each job before accepting.
  - Each job has a printable tech sheet: garment, fabric, colour, size breakdown with measurements, every print's size and position in cm, artwork downloads, and a quality checklist.
  - Partners mark jobs as finished, track what they're owed and what they've been paid, and can pause new orders when they're full.
- **Customer privacy:** partners never see customer contact details.

### For the team: admin (`/admin`)

- **Orders by stage:** to confirm, to assign, at the workshop, quality control, ready to ship, closed.
- **Routing:** suggests certified partners for each order, ranked by technique, free weekly capacity and rating.
- **Money per order:** customer price, workshop payout and margin. Payouts to workshops are recorded here too.
- **Partner review:** schedule the visit, request a sample, then certify. The access key is shown once, with a WhatsApp link to send it.
- **Demo data:** one click loads sample partners and orders, for showing the portal.

## Running it

```bash
pnpm install
pnpm dev              # http://localhost:3000
pnpm dev:https        # same, over HTTPS (for testing on a phone on the same Wi-Fi)
```

Copy `.env.example` to `.env.local` and set at least `ADMIN_KEY`. Without `DATABASE_URL` and `BLOB_READ_WRITE_TOKEN`, local development stores data in `.data/` and needs no accounts.

Demo partner logins, after **Cargar demo** in `/admin`: `TAL-DEMO` / `DEMO-2026` (workshop) and `TAL-BORD` / `BORD-2026` (embroidery).

### Environment

| Variable | Purpose |
|---|---|
| `ADMIN_KEY` | Password for `/admin` |
| `SESSION_SECRET` | Signs partner portal sessions |
| `SITE_URL` | Public address, used for payment returns, emails and share previews |
| `DATABASE_URL` | Neon Postgres (added by the Vercel integration) |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob, for artwork and mockups |
| `MP_ACCESS_TOKEN`, `MP_SANDBOX` | Mercado Pago Checkout Pro. Without them, orders use "coordinate by WhatsApp" |
| `NEXT_PUBLIC_WHATSAPP` | Business WhatsApp number (country code, digits only). Shows the chat button |
| `GMAIL_USER` + `GMAIL_APP_PASSWORD`, or `RESEND_API_KEY` + `MAIL_FROM` | Order and application emails |
| `OWNER_EMAIL` | Where new-order and new-partner alerts go |

## Deployment

Hosted on Vercel, with Neon Postgres and Vercel Blob from the Vercel Marketplace. Every push to `main` deploys to production. Changing an environment variable takes effect on the next deploy.

## How it's built

Next.js 16 (App Router, server actions), React 19, Tailwind CSS 4, three.js and Lenis.

```
lib/catalog.ts        every option, with customer price and workshop cost   ← edit prices here
lib/pricing.ts        quote(): shared by the studio and the server (the server always re-prices)
lib/orders.ts         order status machine, Mercado Pago settlement, partner suggestions
lib/partners.ts       applications, certification (hashed keys), portal sessions
lib/db.ts             document store: Neon Postgres in production, .data/store.json locally
lib/files.ts          uploads: Vercel Blob in production, .data/uploads locally
components/studio/    the configurator: 3D/2D viewer, garment builder, textures, checkout
components/TechSheet  the job sheet shared by the portal and the admin
public/models/b001/   the B-001 garment (CLO3D glTF export)
public/brand/         the PC monogram (solid + outline)
```

### 3D garments

Boxy B-001 is loaded from a CLO3D glTF export. CLO writes each pattern piece's coordinates in flat-pattern millimetres, so prints are placed in real centimetres on the actual front and back pieces. The 2D view moves every point to its flat-pattern position, laying out the real pattern. To add another garment, export it from CLO as glTF (size M, avatar hidden), put the folder in `public/models/`, and add a fit with `model: "/models/<name>/<file>.gltf"` and its measurements in `lib/catalog.ts`.

Regular and Oversize have no model file: they are generated from their measurements.

## Known limits

- Uploads are capped at 4.4 MB per file. The studio shrinks larger images before sending them.
- The B-001 model is served unoptimised (about 6 MB). Compressing it with `gltf-transform` would cut that a lot.
- S and L previews of B-001 scale the M model. Exporting graded sizes from CLO would make them exact.
- The upload endpoint and the sign-in forms have no rate limiting yet.
- Prices and workshop costs in `lib/catalog.ts` are starting estimates, to be validated with partner workshops.
