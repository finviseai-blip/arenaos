# Pay Fee

Apply the independent_selection_fees migration before deploying. All hosts use a single Razorpay India merchant. Past and new accepted letters with positive fees appear. No separate offline settlement records are imported. Verify existing dues with your hosts before enabling payments.

In Render set RAZORPAY_KEY_ID (live), RAZORPAY_KEY_SECRET and SUPABASE_SECRET_KEY (server only). Use the canonical HTTPS origin for APP_ORIGIN. Only the presence of configuration is reported by /api/razorpay/status. Also set RAZORPAY_WEBHOOK_SECRET to a separate random signing secret and add the same secret for https://arenaos.onrender.com/api/razorpay/webhook in Razorpay. Subscribe to payment_link.paid, payment_link.expired and payment_link.cancelled. Verify your website and payment methods with Razorpay.

Opening a single due fee generates a 30-minute Razorpay payment link. With several fees, select the desired letter. Scan the link QR with a phone camera or use the checkout button. Users must approve the payment in Razorpay. Returning to ArenaOS does not settle a payment. The server fetches the provider record and verifies the captured INR amount, reference and link. It also polls open links while awake. The client cannot write payment data or change letter acceptance through Pay Fee.

The payment ledger follows letter deletion. Reconcile or cancel outstanding links in Razorpay before deleting lists. Deletion does not refund charges or cancel external links. For a paid letter, changing the fee will not charge the player again. Manage refunds and offline payments with the merchant. Run npm test for mocked payment and tournament tests. Never commit credentials.
