# Billing

- **Prepaid.** You buy credit on the dashboard's **Credits** page and requests
  draw it down. New accounts start with a small trial credit.
- **Sold by Stripe.** Checkout is run by Stripe, our merchant of record
  (Stripe Managed Payments). Stripe calculates sales tax or VAT for your
  location and adds it on top at checkout, and may show the price in your
  local currency: you always get the full credit amount you chose ($5 to
  $1,000). Your receipt and invoice come from Stripe.
- **Saved card.** At checkout you can choose to save your card for faster
  checkout next time. Remove it on the Credits page whenever you like. There
  is no automatic top-up: you top up when you want to.
- **Charged at model cost.** Each request is charged what the router's models
  cost to answer it (plus any margin shown on the Credits page), shown as
  **Router spend** on the Analytics page. Savings are shown net of it.
- **At zero.** When the balance runs out, requests answer `402` until you top
  up. The dashboard warns you when the balance is low.
- **Non-refundable, except where the law says otherwise.** Credit is not
  refunded except where required by applicable law or where Stripe, as
  merchant of record, issues a refund. Refunded credit is taken off your
  balance, which can then go below zero. A balance left when you delete your
  account is forfeited. See the [Terms](https://toolrouter.tinyhumans.ai/terms).
