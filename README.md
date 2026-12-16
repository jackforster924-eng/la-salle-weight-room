# La Salle Weight Room Schedule

Live weekly weight room calendar for La Salle College High School athletics.

- **Anyone** with the link can view the schedule.
- **Anyone** can book, move or remove times without signing in. Coaches can sign up for email alerts with the coaches passcode.
  Coaches who leave "Email me" on get an email for every change (needs secrets on the `wr-notify` function:
  `RESEND_API_KEY` or `BREVO_API_KEY`, plus `ALERT_FROM` and optionally `ALERT_FROM_NAME`).
- **Base schedule** sessions repeat every week; any session can be changed for one week only or for every week.
- **No-school weeks** (Dec 21, 2026 – Jan 16, 2027) are open 6 AM–8 PM Monday–Saturday. The dates are set in `BREAK` in `app.js` and in
  `wr_private.check_row` in the database; change both.
- **Every change** is logged in the Changes feed and sent as a phone/computer alert to everyone who turned alerts on
  (on iPhone, add the site to the Home Screen first).

## How it's built
- Static site (`index.html`, `styles.css`, `app.js`, `sw.js`) hosted on Netlify.
- Data lives in Supabase (`wr_base`, `wr_bookings`, `wr_skips`, `wr_changes`, `wr_push_subs`, `wr_coaches`).
  The public can only read; every write goes through the `wr_apply` database function, which is open to anyone and checks team, hours and size only.
- Alerts are sent by the `wr-notify` Supabase edge function, triggered by each new row in `wr_changes`.
