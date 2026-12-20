# Billing

- **Prepaid.** You buy credit on the dashboard's **Credits** page (Stripe
  Checkout) and requests draw it down. New accounts start with a small trial credit.
- **Charged at model cost.** Each request is charged what the router's models
  cost to answer it (plus any margin shown on the Credits page), shown as
  **Router spend** on the Analytics page. Savings are shown net of it.
- **Auto top-up.** Save a card and set a threshold and an amount; the balance
  is topped up when it falls below the threshold.
- **At zero.** When the balance runs out, requests answer `402` until you top
  up.
- **Non-refundable.** Credit is not refunded, and a balance left when you
  delete your account is forfeited. See the
  [Terms](https://toolrouter.tinyhumans.ai/terms).
