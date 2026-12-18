# WhatsApp webhook security deployment notes

The WhatsApp Edge Function now requires all three runtime settings before it will process a request:

- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_WEBHOOK_URL`

Keep the SID and Auth Token in Supabase Edge Function secrets. Never commit their values. Set `TWILIO_WEBHOOK_URL` to the exact canonical HTTPS URL configured as the inbound WhatsApp webhook in Twilio. For the standard Supabase endpoint this is normally:

`https://mfvhurvsgnzltkwvmoki.supabase.co/functions/v1/whatsapp-bot`

The value must match the URL Twilio signs. If a custom domain or a different endpoint is configured, use that exact URL instead. Twilio must send an HTTP POST with its `X-Twilio-Signature` header and form-encoded body.

Before any live deployment:

1. Confirm the existing SID and Auth Token secrets are present without displaying or copying their values into source control.
2. Set `TWILIO_WEBHOOK_URL` to the exact URL configured in Twilio.
3. Confirm the Twilio Console webhook uses that same HTTPS URL and POST method.
4. Deploy only after review, then test a real signed message and a rejected unsigned request.
5. Confirm receipt, ID, selfie, stall and vendor images are fetched only from the configured Twilio account's canonical media URLs, with the 8 MiB response limit.

This change is not deployed by this commit. It does not implement a consent-record workflow, retention/deletion controls, or establish POPIA compliance. Do not resume identity-document collection on the basis of this webhook hardening alone.
