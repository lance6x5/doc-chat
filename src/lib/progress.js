/**
 * Aggregates Transformers.js download progress events
 * ({ status: 'initiate'|'download'|'progress'|'done'|'ready', file, loaded, total })
 * into one overall figure for the progress bar.
 */
export function createProgressTracker() {
  const files = new Map(); // file -> { loaded, total, done }
  return {
    update(ev) {
      if (!ev || !ev.file) return this.snapshot();
      const f = files.get(ev.file) || { loaded: 0, total: 0, done: false };
      if (ev.status === 'progress') {
        if (Number.isFinite(ev.total) && ev.total > 0) f.total = ev.total;
        if (Number.isFinite(ev.loaded)) f.loaded = Math.max(f.loaded, ev.loaded);
      } else if (ev.status === 'done') {
        f.done = true;
        if (f.total) f.loaded = f.total;
      }
      files.set(ev.file, f);
      return this.snapshot();
    },
    snapshot() {
      let loaded = 0;
      let total = 0;
      let done = 0;
      for (const f of files.values()) {
        loaded += f.loaded;
        total += f.total;
        if (f.done) done++;
      }
      const percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
      return { loaded, total, percent, files: files.size, filesDone: done };
    },
  };
}

/** "12.3 MB" */
export function formatBytes(n) {
  const b = Number(n) || 0;
  if (b < 1024) return `${b} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = b / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}
