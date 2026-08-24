# SAP Sales/Service Cloud CTI Demo Widget

A tiny, self-contained iframe widget that simulates a CTI (Computer
Telephony Integration) provider for **SAP Sales Cloud / SAP Service
Cloud**. It sends the three call-lifecycle events — **Notify**,
**Accept**, **End** — to the parent window via `window.postMessage`,
the same mechanism SAP's real CTI Adapter Interface uses.

This is an **unofficial proof-of-concept for demo/testing purposes**,
not an SAP product and not officially supported. It is modeled on:

- SAP Community blog: [How Can You Simplify SAP Service Cloud CTI Integration Testing? Try This Dynamic POC Widget!](https://community.sap.com/t5/crm-and-cx-blog-posts-by-sap/how-can-you-simplify-sap-service-cloud-cti-integration-testing-try-this/ba-p/13974039)
- SAP Help Portal: [CTI Adapter Interface](https://help.sap.com/docs/CX_NG_SVC/e3d4c470c3a24523953971fd4c1a29b1/eee643dd54de499c95894ac29cb8eb64.html)
- Reference PoC widget: [LloydGoveia/XML_PoC_Widget](https://github.com/LloydGoveia/XML_PoC_Widget)

## What it does

- Shows a fixed demo caller number (**ANI**) of `+972542188594` — every
  simulated inbound call uses this number, so it's easy to recognize in
  screen-pops / activity clips while testing.
- Shows the exact **Target URL** every event is posted to, and enforces
  that it is `https://` (the field is highlighted and sends are blocked
  if it isn't).
- **Inbound Call** button → sends a `NOTIFY` event (new call, new
  correlation ID).
- **Accept** button → sends an `ACCEPT` event for the same call.
- **End** button → sends an `END` event, then resets so you can trigger
  another demo call.
- A live JSON payload viewer and an event log for demoing/debugging.

## Files

| File | Purpose |
|---|---|
| `index.html` | Widget markup |
| `style.css` | Compact styling, sized for a small mashup iframe |
| `script.js` | State machine + payload builder + `postMessage` sender |

## Payload format

Field names follow the SAP CTI Adapter Interface / community PoC
widget convention. The widget sends a JSON string; if your adapter
expects XML instead, wrap the same fields in XML tags (see the
reference PoC widget linked above for an XML example) — `sendEvent()`
in `script.js` is the single place to change the serialization.

| Field | Notify | Accept | End | Notes |
|---|---|---|---|---|
| `Type` | `CALL` | `CALL` | `CALL` | Interaction channel |
| `EventType` | `INBOUND` | `UPDATEACTIVITY` | `UPDATEACTIVITY` | Per SAP's documented Notify/Accept/End mapping |
| `Action` | `NOTIFY` | `ACCEPT` | `END` | Drives the SAP-side screen-pop / activity update |
| `ANI` | `+972542188594` | `+972542188594` | `+972542188594` | Fixed demo caller number |
| `ExternalReferenceID` | new GUID | same as Notify | same as Notify | Correlates the 3 events to one call |
| `CallRecordingID` | — | new GUID | same as Accept | Only present from Accept onward |

Example `NOTIFY` payload:

```json
{
  "Type": "CALL",
  "EventType": "INBOUND",
  "Action": "NOTIFY",
  "ANI": "+972542188594",
  "ExternalReferenceID": "3f1a9e2c-7b4d-4a11-9c3e-1d2f5a6b7c8d"
}
```

## Deploying as a mashup in SAP Sales/Service Cloud

SAP's mashup framework only embeds content served over **HTTPS**, so:

1. Host these three files on any HTTPS static host (GitHub Pages,
   Azure Static Web Apps, S3 + CloudFront, etc.). GitHub Pages is the
   quickest: enable Pages on this repo/folder and note the resulting
   `https://<user>.github.io/...` URL.
2. In SAP Sales Cloud / Service Cloud, go to **Administrator →
   Mashups (or Broadcast Messages / Communication Arrangement, depending
   on your CTI setup) → New Mashup**, choose an **HTML/URL Mashup**
   pointing at the hosted `index.html`, and assign it to the work
   center / screen where the CTI panel should appear.
3. Once embedded, set the widget's **Target URL** field to your actual
   tenant URL (e.g. `https://myXXXXXX.crm.cloud.sap`) so the on-screen
   URL and the `postMessage` target origin reflect where the call
   events are really going.

## Security note (production use)

This PoC uses the visible **Target URL** field to derive the
`postMessage` target origin, and only checks that it's `https://`. For
a production CTI integration:

- Restrict the target origin to your exact SAP tenant origin (never
  `"*"`).
- Validate the `origin` of any messages your adapter receives back
  from SAP.
- Replace the hard-coded `ANI` with the real caller number from your
  telephony provider.
