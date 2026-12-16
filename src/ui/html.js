// The one HTML escape. Text that goes into markup (element text or a quoted attribute) passes through here.
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Any value as safe HTML text: & < > " ' are escaped; null and undefined are ''. */
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);
