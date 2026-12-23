const WORDS_PER_MINUTE = 275;

// Reads one blog post: a --- block of settings, then Markdown.
export function readPost(text, file) {
  const parts = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!parts) throw new Error(`${file}: start the file with the --- block (title, user_title, published)`);
  const meta = Object.fromEntries(parts[1].split(/\r?\n/).filter(Boolean).map((line) => {
    const at = line.indexOf(":");
    return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
  }));
  const updated = meta.updated && meta.updated !== "null" ? meta.updated : null;
  const time = new Date(updated ?? meta.published).getTime();
  if (!meta.title || !meta.user_title || Number.isNaN(time)) {
    throw new Error(`${file}: needs title, user_title and a date like "published: June 22, 2024"`);
  }
  const words = parts[2].split(/\s+/).filter((word) => /\w/.test(word)).length;
  return {
    title: meta.title,
    user_title: meta.user_title,
    published: meta.published,
    time,
    draft: meta.draft === "true",
    readTime: Math.max(1, Math.ceil(words / WORDS_PER_MINUTE)),
    content: parts[2],
  };
}
