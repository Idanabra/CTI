/**
 * SAP Sales/Service Cloud CTI Demo Widget
 * ----------------------------------------
 * Unofficial proof-of-concept, modeled on:
 *  - SAP Community: "How Can You Simplify SAP Service Cloud CTI Integration
 *    Testing? Try This Dynamic POC Widget!"
 *    https://community.sap.com/t5/crm-and-cx-blog-posts-by-sap/how-can-you-simplify-sap-service-cloud-cti-integration-testing-try-this/ba-p/13974039
 *  - SAP Help Portal: CTI Adapter Interface
 *    https://help.sap.com/docs/CX_NG_SVC/e3d4c470c3a24523953971fd4c1a29b1/eee643dd54de499c95894ac29cb8eb64.html
 *  - Reference implementation: https://github.com/LloydGoveia/XML_PoC_Widget
 *
 * The widget is meant to be embedded as an HTML mashup / iframe inside
 * SAP Sales Cloud or SAP Service Cloud. It simulates a CTI provider by
 * posting the three call-lifecycle events (NOTIFY, ACCEPT, END) to the
 * parent frame via window.postMessage(), exactly the mechanism the real
 * CTI Adapter Interface uses to hand call events to the SAP UI.
 *
 * The real SAP-side listener (confirmed by live testing against an
 * actual tenant) only accepts an XML string payload — a JSON string is
 * rejected with "Error in XML payload, payload is not in XML format."
 * So every event is serialized as XML with a <payload> root element,
 * matching the reference PoC widget's _formXMLPayload() convention.
 *
 * For this demo, the caller number (ANI) is hard-coded to
 * "+972542188594" so every inbound call looks identical and is easy to
 * recognize while testing screen-pop / activity-clip behavior.
 */

(function () {
  "use strict";

  var DEMO_ANI = "+972542188594";

  var els = {
    statusPill: document.getElementById("statusPill"),
    targetUrl: document.getElementById("targetUrl"),
    urlHint: document.getElementById("urlHint"),
    btnNotify: document.getElementById("btnNotify"),
    btnAccept: document.getElementById("btnAccept"),
    btnEnd: document.getElementById("btnEnd"),
    payloadView: document.getElementById("payloadView"),
    logView: document.getElementById("logView"),
  };

  // Call state: "idle" -> "ringing" -> "active" -> "idle"
  var callState = "idle";
  var externalReferenceId = null; // stable ID for one call, reused NOTIFY -> ACCEPT -> END

  function generateGuid() {
    // RFC4122-ish v4 GUID, good enough for demo correlation IDs
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      var v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function normalizeUrl(raw) {
    return (raw || "").trim();
  }

  function isHttpsUrl(raw) {
    try {
      var u = new URL(raw);
      return u.protocol === "https:";
    } catch (e) {
      return false;
    }
  }

  function validateUrlField() {
    var raw = normalizeUrl(els.targetUrl.value);
    var ok = isHttpsUrl(raw);
    els.targetUrl.classList.toggle("invalid", !ok);
    els.urlHint.classList.toggle("invalid", !ok);
    els.urlHint.textContent = ok
      ? "Sending to: " + raw
      : "Target URL must be a valid https:// address.";
    return ok;
  }

  function setStatus(label, cls) {
    els.statusPill.textContent = label;
    els.statusPill.className = "status-pill status-pill--" + cls;
  }

  function setButtons(notify, accept, end) {
    els.btnNotify.disabled = !notify;
    els.btnAccept.disabled = !accept;
    els.btnEnd.disabled = !end;
  }

  function log(action, message) {
    var line = document.createElement("div");
    line.className = "log__entry log__entry--" + action;
    var ts = new Date().toISOString().split("T")[1].replace("Z", "");
    line.textContent = "[" + ts + "] " + message;
    els.logView.appendChild(line);
    els.logView.scrollTop = els.logView.scrollHeight;
  }

  function escapeXml(value) {
    return String(value).replace(/[<>&'"]/g, function (c) {
      return (
        { "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]
      );
    });
  }

  /**
   * Builds the CTI Adapter Interface payload for a given action, as an
   * XML string with a <payload> root element — the format SAP's
   * listener actually expects (see header comment). Field names follow
   * the SAP CTI Adapter Interface / PoC widget convention:
   *   Type                -> interaction channel ("CALL")
   *   EventType            -> INBOUND on NOTIFY, UPDATEACTIVITY on
   *                           ACCEPT/END (per SAP's documented mapping)
   *   Action               -> NOTIFY | ACCEPT | END
   *   ANI                  -> caller number (fixed demo value)
   *   ExternalReferenceID  -> correlation ID, identical across the
   *                           NOTIFY/ACCEPT/END of one call
   */
  function buildXmlPayload(action) {
    var fields = [
      ["Type", "CALL"],
      ["EventType", action === "NOTIFY" ? "INBOUND" : "UPDATEACTIVITY"],
      ["Action", action],
      ["ANI", DEMO_ANI],
      ["ExternalReferenceID", externalReferenceId],
    ];
    var body = fields
      .map(function (f) {
        return "  <" + f[0] + ">" + escapeXml(f[1]) + "</" + f[0] + ">";
      })
      .join("\n");
    return "<payload>\n" + body + "\n</payload>";
  }

  function sendEvent(action) {
    if (!validateUrlField()) {
      log("INFO", "Blocked: fix the target URL (https required) before sending " + action + ".");
      return;
    }

    var xml = buildXmlPayload(action);

    els.payloadView.textContent = xml;

    // IMPORTANT: postMessage's targetOrigin argument is a delivery
    // filter, not a label. If it doesn't match the *actual* origin of
    // the receiving window exactly (protocol + host + port), the
    // browser drops the message silently — no console error, nothing.
    // The Target URL field above is shown for reference/documentation
    // only; it is deliberately NOT used as the targetOrigin, because a
    // typo or placeholder value there would silently break delivery.
    // This mirrors the reference PoC widget (XML_PoC_Widget), which
    // always posts with "*" for the same reason.
    var posted = false;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(xml, "*");
      posted = true;
    }
    if (window.top && window.top !== window && window.top !== window.parent) {
      // Some SAP mashup/Fiori Launchpad shells nest the widget inside
      // more than one frame; also post to the top-most window so the
      // real CTI listener (wherever it lives) still receives it.
      window.top.postMessage(xml, "*");
      posted = true;
    }

    if (posted) {
      log(action, action + " posted via postMessage(*) — target URL shown above is informational only");
    } else {
      // Standalone/demo mode: no parent frame to receive the message.
      log(action, action + " built (standalone mode, not embedded in an iframe — nothing to post to)");
    }
  }

  function onNotify() {
    externalReferenceId = generateGuid();
    callState = "ringing";
    setStatus("RINGING", "ringing");
    setButtons(false, true, true);
    sendEvent("NOTIFY");
  }

  function onAccept() {
    if (callState !== "ringing") return;
    callState = "active";
    setStatus("ON CALL", "active");
    setButtons(false, false, true);
    sendEvent("ACCEPT");
  }

  function onEnd() {
    if (callState === "idle") return;
    sendEvent("END");
    setStatus("ENDED", "ended");
    setButtons(false, false, false);
    // Reset back to idle shortly after, ready for the next demo call.
    setTimeout(function () {
      callState = "idle";
      externalReferenceId = null;
      setStatus("IDLE", "idle");
      setButtons(true, false, false);
    }, 1200);
  }

  els.btnNotify.addEventListener("click", onNotify);
  els.btnAccept.addEventListener("click", onAccept);
  els.btnEnd.addEventListener("click", onEnd);
  els.targetUrl.addEventListener("input", validateUrlField);

  // Init
  validateUrlField();
  setButtons(true, false, false);
  log("INFO", "Widget ready. ANI is fixed to " + DEMO_ANI + " for this demo.");
})();
