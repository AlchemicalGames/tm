// TM1.0.1 (B6): a picture for a player's dice — shrunk in the browser to 128 × 128 (cropped to a square), about 10 KB,
// so it can travel once to every screen. Nothing is uploaded anywhere else.

/** A picture file → a small data URL (webp, or jpeg where webp can't be made), or null if it can't be read. */
export async function shrinkDicePic(file) {
  if (!file || !/^image\//.test(file.type) || file.size > 20 * 1024 * 1024) return null;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = bad;
      i.src = url;
    });
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 128, 128);
    for (const q of [0.8, 0.65, 0.5, 0.35]) {
      let d = c.toDataURL('image/webp', q);
      if (!/^data:image\/webp/.test(d)) d = c.toDataURL('image/jpeg', q);
      if (d.length <= 40000) return d;
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
