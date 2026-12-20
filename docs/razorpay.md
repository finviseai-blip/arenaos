# Selection fee checkout

Arena OS uses [Razorpay Standard Payment Links](https://razorpay.com/docs/api/payments/payment-links/create-standard/). Every host collects into the same platform merchant account. Transfers to individual hosts and automatic refunds are outside this integration. The QR encodes an HTTPS checkout URL for phone cameras. Mobile users can open the same link directly.

## Activation

1. In [Razorpay Live Mode](https://razorpay.com/docs/payments/dashboard/account-settings/api-keys/) confirm the website is approved, payment links and payment capture are enabled, and obtain the matching live key pair. Do not rotate an existing key without coordinating its other users.
2. In [Supabase API Keys](https://supabase.com/docs/guides/api/api-keys), create a dedicated server secret for Render. It grants privileged database access. Keep it out of browser code, messages, screenshots and git.
3. Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and SUPABASE_SECRET_KEY in the [Render service environment](https://render.com/docs/configure-environment-variables). Use live keys only in production. Save and deploy. GET /api/razorpay/status reports presence only. It cannot confirm validity or merchant activation.
4. For automatic confirmation even when the service sleeps, enable [Razorpay webhooks](https://razorpay.com/docs/webhooks/) on https://arenaos.onrender.com/api/razorpay/webhook for payment_link.paid, payment_link.expired and payment_link.cancelled. Set the matching independent random signing secret in RAZORPAY_WEBHOOK_SECRET. The receiver verifies the raw signature and re-fetches the payment link. Browser polling and a periodic backend check also reconcile pending links while the server is awake.
5. Verify with an authorized low-value controlled transaction before inviting customers. Compare the payment and captured amount with the merchant dashboard. A simulated or test-mode transaction cannot accept production letters.

## Behavior

Paid letters remain pending until the server matches the stored link, reference, INR amount, full amount paid and captured transaction. No redirect or client-submitted status is trusted. The contact details are held server-side until acceptance. Use the same link after a failed attempt. Do not pay twice after a debit. Links last up to 30 minutes or the acceptance deadline. Free letters still require contact details but bypass checkout.

Finish or cancel a pending checkout before edits, rejection or deletion. Paid letters cannot be revised into a new payment request. Whole-list deletion removes local records and does not refund or erase merchant records. For disputes retain Razorpay's own settlement records.

Run node --test test.cjs payment-test.cjs for local simulated checks.
