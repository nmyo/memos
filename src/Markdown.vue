<script setup lang="ts">
import { computed } from 'vue'
import { Marked } from 'marked'
import DOMPurify from 'dompurify'
import hljs from 'highlight.js/lib/common'

const props = defineProps<{ content: string }>()

function escapeHtml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

function safeLink(href: string) {
  try {
    const url = new URL(href, window.location.href)
    if (['https:', 'http:', 'mailto:'].includes(url.protocol)) return escapeHtml(url.href)
  } catch {
    // Invalid URLs are rendered as plain labels.
  }
  return null
}

const markdown = new Marked({
  renderer: {
    // Keep untrusted markup and image URLs out of the sanitizer's input DOM.
    html({ text }) {
      return escapeHtml(text)
    },
    text(token) {
      return 'tokens' in token && token.tokens
        ? this.parser.parseInline(token.tokens)
        : escapeHtml(token.text)
    },
    image({ href, text }) {
      const alt = escapeHtml(text)
      if (!/^\/api\/files\/[A-Za-z0-9_-]+$/.test(href)) return alt
      return `<img src="${href}" alt="${alt}" loading="lazy">`
    },
    link({ href, tokens }) {
      const label = this.parser.parseInline(tokens)
      const url = safeLink(href)
      return url ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>` : label
    },
    code({ text, lang }) {
      const language = lang?.trim().split(/\s+/, 1)[0]
      const body = language && hljs.getLanguage(language)
        ? hljs.highlight(text, { language, ignoreIllegals: true }).value
        : escapeHtml(text)
      return `<pre><code class="hljs">${body}</code></pre>\n`
    },
  },
})

const html = computed(() => DOMPurify.sanitize(markdown.parse(props.content, { async: false }), {
  ALLOWED_TAGS: [
    'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'del',
    'blockquote', 'ul', 'ol', 'li', 'pre', 'code', 'span', 'a', 'img', 'table',
    'thead', 'tbody', 'tr', 'th', 'td', 'input',
  ],
  ALLOWED_ATTR: [
    'class', 'href', 'target', 'rel', 'src', 'alt', 'loading', 'start', 'align',
    'type', 'checked', 'disabled',
  ],
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
}))
</script>

<template>
  <div class="markdown" v-html="html"></div>
</template>

<style scoped>
.markdown {
  min-width: 0;
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.markdown > :deep(:first-child) { margin-top: 0; }
.markdown > :deep(:last-child) { margin-bottom: 0; }
.markdown :deep(a) { color: var(--accent); text-underline-offset: 0.18em; }
.markdown :deep(img) { max-width: 100%; height: auto; border-radius: 0.5rem; }
.markdown :deep(blockquote) {
  margin-inline: 0;
  padding-inline-start: 1em;
  border-inline-start: 3px solid var(--line);
  color: var(--muted);
}
.markdown :deep(hr) { border: 0; border-top: 1px solid var(--line); }
.markdown :deep(table) { display: block; overflow-x: auto; border-collapse: collapse; }
.markdown :deep(th), .markdown :deep(td) { padding: 0.4em 0.75em; border: 1px solid var(--line); }
.markdown :deep(th) { background: var(--soft); }
.markdown :deep(code) {
  padding: 0.12em 0.35em;
  border-radius: 0.3em;
  background: var(--soft);
  font: 0.9em/1.6 ui-monospace, monospace;
}
.markdown :deep(pre) {
  overflow-x: auto;
  padding: 1em;
  border: 1px solid var(--line);
  border-radius: 0.6rem;
  background: var(--soft);
  tab-size: 2;
}
.markdown :deep(pre code) { padding: 0; background: transparent; }
.markdown :deep(.hljs-comment), .markdown :deep(.hljs-quote) { color: var(--muted); font-style: italic; }
.markdown :deep(.hljs-keyword), .markdown :deep(.hljs-title), .markdown :deep(.hljs-name) {
  color: var(--accent);
  font-weight: 600;
}
.markdown :deep(.hljs-string), .markdown :deep(.hljs-attr) { color: color-mix(in srgb, currentColor 40%, #10b981); }
.markdown :deep(.hljs-number), .markdown :deep(.hljs-literal) { color: color-mix(in srgb, currentColor 40%, #f97316); }
</style>
