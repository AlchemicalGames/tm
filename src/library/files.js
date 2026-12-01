// Files on the user's own computer: saving a download, and reading the settings the old (v63) app left in
// this browser.

/** Hand a file to the browser to save in the user's downloads. `data` is a Blob or text. */
export function saveBlob(name, data, type = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(link.href);
    link.remove();
  }, 4000);
}

/**
 * The map library settings of the v63 app, if it was used in this browser: { owner, repo, branch, token }
 * or null. Read only: v63's data is never changed. Used for the optional "copy the old app's settings" step.
 */
export function readV63LibrarySettings() {
  try {
    const saved = JSON.parse(globalThis.localStorage.getItem('tme-gh') || 'null');
    return saved && saved.owner ? { owner: String(saved.owner), repo: String(saved.repo || ''), branch: String(saved.branch || 'main'),
      token: String(saved.token || '') } : null;
  } catch {
    return null;
  }
}
