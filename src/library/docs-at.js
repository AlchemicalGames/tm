// TM1.0.8: the slot editor's GitHub calls — can this token write to the repo, and a file read and saved with a check
// that nobody changed it in between (the same conflict check as maps). Kept apart from github.js, which every player
// downloads.

/** The editor's calls on a library from createLibrary(). */
export function docsAt(library) {
  const { config, need, request, repoUrl, remoteSha, readText, writeFile } = library.io;
  return {
    /** Whether the connected token can write to the repo (GitHub's permissions.push); false when not connected. */
    async canWrite() {
      const cfg = config();
      if (!cfg) return false;
      const repo = await request(cfg, 'GET', repoUrl(cfg));
      return !!(repo && repo.permissions && repo.permissions.push);
    },
    /** A file's text and the version read: { text, sha }, or { text: null, sha: null } when it isn't there yet. */
    async loadDocAt(path) {
      const cfg = need();
      const sha = await remoteSha(cfg, path);
      return sha ? { text: await readText(cfg, path), sha } : { text: null, sha: null };
    },
    /** Save over the version read (`sha`, or null for a new file): a 'conflict' error if it changed since. The new sha. */
    saveDocAt: (path, text, sha, message) => writeFile(need(), path, text, sha, message),
  };
}
