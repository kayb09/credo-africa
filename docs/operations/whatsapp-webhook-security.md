# WhatsApp webhook security deployment notes

The WhatsApp Edge Function requires these runtime settings before it will process a request:

- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_WEBHOOK_URL`

Keep the SID and Auth Token in Supabase Edge Function secrets. Never commit their values. Set `TWILIO_WEBHOOK_URL` to the exact canonical HTTPS URL configured as the inbound WhatsApp webhook in Twilio. For the standard Supabase endpoint this is normally:

`https://mfvhurvsgnzltkwvmoki.supabase.co/functions/v1/whatsapp-bot`

The value must match the URL Twilio signs. If a custom domain or a different endpoint is configured, use that exact URL instead. Twilio must send an HTTP POST with its `X-Twilio-Signature` header and form-encoded body.

## Current image-collection pause

The current branch pauses ID/passport images, selfies, stall/vendor photos and receipt-image uploads. New onboarding collects only the basic business fields before asking the merchant to reply `SKIP`. Existing bot sessions that were in the old image-collection steps are moved to the same basic-profile completion step.

This pause remains in place until Credo has an approved notice and consent record, a verified retention/deletion schedule, confirmed storage access controls and South African privacy review. Do not remove the pause or re-enable image uploads as part of routine maintenance.

The `security.mjs` helper contains tested, bounded Twilio media-fetch logic for a future approved image flow. It is not currently called by the production WhatsApp handler.

## Before a future live deployment

1. Confirm the existing SID and Auth Token secrets are present without displaying or copying their values into source control.
2. Set `TWILIO_WEBHOOK_URL` to the exact URL configured in Twilio.
3. Confirm the Twilio Console webhook uses that same HTTPS URL and POST method.
4. Deploy only after review, then test a real signed message and a rejected unsigned request.
5. Verify that the image-collection pause remains active in the deployed function.

This change is not deployed by this branch. It does not implement a consent-record workflow, retention/deletion controls, or establish POPIA compliance. No live secrets or Twilio Console settings were changed.
