// TM1.21.0 (B): the home page's Join a table box takes the DM's whole link or just the code (14 letters, net/peer.js
// newCode). Pure: the code in lower case, or '' when the text holds no code.
export function joinCodeOf(text) {
  const s = String(text || '').trim();
  const m = /[#&?]join=([A-Za-z0-9]+)/.exec(s);
  const code = (m ? m[1] : s.replace(/[\s-]+/g, '')).toLowerCase();
  // a link may carry any code; typed or pasted on its own it is the 14 letters newCode makes
  return (m ? /^[a-z0-9]{6,40}$/ : /^[a-hjkmnp-z2-9]{14}$/).test(code) ? code : '';
}
