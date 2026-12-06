"use strict";

/**
 * Digits-only tel: links. Keep in sync with _plugins/phone_filter.rb.
 * "(555) 555-0100" and "+1 555-555-0100" both become digit strings.
 * A leading + is dropped on purpose: the href is tel: plus digits only.
 */
function phoneDigits(phone) {
  return String(phone ?? "").replace(/\D/g, "");
}

function telHref(phone) {
  const digits = phoneDigits(phone);
  return digits ? `tel:${digits}` : "";
}

module.exports = { phoneDigits, telHref };
