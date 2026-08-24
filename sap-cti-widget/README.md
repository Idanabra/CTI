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
  if it isn't). Note: this field is informational/documentation only —
  see [Payload delivery](#payload-delivery-postmessage) below for why.
- **Inbound Call** button → sends a `NOTIFY` event (new call, new
  correlation ID).
- **Accept** button → sends an `ACCEPT` event for the same call.
- **End** button → sends an `END` event, then resets so you can trigger
  another demo call.
- A live payload viewer (shows the exact XML string sent) and an event
  log for demoing/debugging.

## Files

| File | Purpose |
|---|---|
| `index.html` | Widget markup |
| `style.css` | Compact styling, sized for a small mashup iframe |
| `script.js` | State machine + payload builder + `postMessage` sender |

## Payload format

**The payload is XML, not JSON.** This was confirmed by live testing
against a real SAP Sales Cloud tenant: the tenant's CTI listener
rejected a JSON string with `Error in XML payload, payload is not in
XML format.` The widget sends an XML string with a `<payload>` root
element, matching the reference PoC widget's `_formXMLPayload()`
convention. `buildXmlPayload()` in `script.js` is the single place to
change the serialization if your adapter needs different tags.

| Field | Notify | Accept | End | Notes |
|---|---|---|---|---|
| `Type` | `CALL` | `CALL` | `CALL` | Interaction channel |
| `EventType` | `INBOUND` | `UPDATEACTIVITY` | `UPDATEACTIVITY` | Per SAP's documented Notify/Accept/End mapping |
| `Action` | `NOTIFY` | `ACCEPT` | `END` | Drives the SAP-side screen-pop / activity update |
| `ANI` | `+972542188594` | `+972542188594` | `+972542188594` | Fixed demo caller number |
| `ExternalReferenceID` | new GUID | same as Notify | same as Notify | Correlates the 3 events to one call |

Example `NOTIFY` payload, exactly as posted:

```xml
<payload>
  <Type>CALL</Type>
  <EventType>INBOUND</EventType>
  <Action>NOTIFY</Action>
  <ANI>+972542188594</ANI>
  <ExternalReferenceID>3f1a9e2c-7b4d-4a11-9c3e-1d2f5a6b7c8d</ExternalReferenceID>
</payload>
```

## Payload delivery (`postMessage`)

The widget posts to **both** `window.parent` and `window.top` (when
they differ) using `"*"` as the `postMessage` target origin, mirroring
the reference PoC widget. This is deliberate: `postMessage`'s
`targetOrigin` argument is a delivery filter, not a label — if it
doesn't match the *actual* origin of the receiving window exactly
(protocol + host + port), the browser drops the message **silently**,
with no console error. An earlier version of this widget derived
`targetOrigin` from the visible Target URL field, which caused
`postMessage` calls to silently fail to reach a real CRM tenant unless
that field happened to be typed as the exact literal tenant origin.
The Target URL field is now purely informational.

## Deploying as a mashup in SAP Sales/Service Cloud

SAP's mashup framework only embeds content served over **HTTPS**, so:

1. Host these three files on any HTTPS static host (GitHub Pages,
   Azure Static Web Apps, S3 + CloudFront, etc.). GitHub Pages is the
   quickest: enable Pages on this repo/folder and note the resulting
   `https://<user>.github.io/...` URL.
2. In SAP Sales Cloud / Service Cloud, register that URL as the
   tenant's actual **CTI Adapter** under **Business Configuration →
   Communication System / Communication Arrangement → (Computer)
   Telephony Integration**. Dropping the widget into a generic HTML
   mashup/work-center tile is *not* enough for screen-pop — SAP's
   built-in CTI listener only reacts to the frame it recognizes as the
   registered adapter.
3. Once embedded, set the widget's **Target URL** field to your actual
   tenant URL (e.g. `https://myXXXXXX.crm.cloud.sap`) so the on-screen
   display reflects where the call events are really going. (This
   field is documentation only — see above — it does not affect
   delivery.)

## Troubleshooting

- **Nothing happens when I click a button, and no error anywhere.**
  Open the browser console on the actual SAP tab (not the widget
  iframe) and run:
  ```js
  window.addEventListener('message', e => console.log('MSG', e.origin, e.data));
  ```
  then click a button in the widget. If nothing logs, the message
  isn't reaching that window (wrong frame nesting, or the tab you're
  watching isn't the one hosting the widget). If it *does* log the XML
  payload but there's still no screen-pop, the message is arriving
  fine and the remaining gap is on SAP's side — most likely the widget
  isn't registered as the tenant's CTI Adapter (see step 2 above).
- **Console shows `Error in XML payload, payload is not in XML
  format.`** — you're on an old cached copy of `script.js` from before
  this fix; hard-refresh the widget's iframe.

## Security note (production use)

This PoC intentionally uses `"*"` as the `postMessage` target origin
(see [Payload delivery](#payload-delivery-postmessage)). For a
production CTI integration:

- Restrict the target origin to your exact SAP tenant origin instead
  of `"*"`, once you know the real embedding origin.
- Validate the `origin` of any messages your adapter receives back
  from SAP.
- Replace the hard-coded `ANI` with the real caller number from your
  telephony provider.
