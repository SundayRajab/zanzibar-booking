This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Booking and Supabase server configuration

The booking API verifies listing details and creates bookings with the server-only Supabase admin client. Configure these variables in the deployment platform's server environment (and restart/redeploy after changing them):

- `NEXT_PUBLIC_SUPABASE_URL`: the Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: the public/publishable key used by browser authentication and to verify authenticated request tokens.
- `SUPABASE_SERVICE_ROLE_KEY`: the Supabase secret/service-role key used only by server routes. Never prefix this key with `NEXT_PUBLIC_` or expose it in browser code.
- `BOOKING_ACCESS_SECRET`: a random secret of at least 32 bytes, required for guest booking access.

If the API responds with “Booking service is not configured,” check the server logs for the missing variable names; the response deliberately does not disclose configuration details. Supabase project URL and server key must both be present in the environment serving the API route. The client-side public key alone cannot create a booking.

Booking creation also calls the PostgreSQL RPC `create_booking_if_available` to perform the availability check and insert atomically. The current repository contains a proposed database change, but the live schema has not been verified. Have the database owner compare that proposal with the authoritative Supabase schema and approve/apply an equivalent function before enabling bookings. Do not run `database/schema.sql` as a deployment migration.

## DPO PayGate v6 setup

The checkout uses DPO PayGate v6 (`https://secure.3gdirectpay.com/API/v6/`). Configure these values in the deployment platform's environment settings before enabling payments:

- `DPO_COMPANY_TOKEN`: server-side DPO company token. Never expose it to client-side code.
- `DPO_SERVICE_TYPE`: service type ID issued for the DPO merchant account.
- `DPO_PAYMENT_CURRENCY`: three-letter currency matching the listing prices. The current UI displays prices in USD.
- `NEXT_PUBLIC_SITE_URL`: canonical HTTPS origin used for DPO return URLs.

Use DPO-issued test credentials for a sandbox test first. Do not enable live merchant credentials until the merchant account, service type, payment currency, and return URL have been verified with DPO. Payment status is updated only after the server verifies the transaction with DPO.

## Contact configuration

The WhatsApp links use the business number `+255674020254` by default. Set `NEXT_PUBLIC_WHATSAPP_NUMBER` in the deployment environment to override it. Set `NEXT_PUBLIC_SUPPORT_EMAIL` only when an official support address is available.

## Database changes

`database/schema.sql` is a destructive baseline script and drops existing tables; do not run it against a production database. The additive `database/migrations/atomic_booking_and_dpo_ledger_proposal.sql` is a review proposal, not an applied migration. Booking creation and DPO ledger writes require that migration to be reviewed and approved, then applied to the intended Supabase project.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
