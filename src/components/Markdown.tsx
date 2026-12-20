// Shows Markdown text as HTML and adds a "Copy" button to every code block.
// The Markdown comes only from my own files in /content, never from other people.
import { useEffect, useMemo, useRef } from 'react'
import { marked } from 'marked'

export function Markdown({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const html = useMemo(() => marked.parse(text, { async: false }), [text])

  useEffect(() => {
    ref.current?.querySelectorAll('pre').forEach((pre) => {
      if (pre.querySelector('.copy-btn')) return
      const button = document.createElement('button')
      button.className = 'copy-btn'
      button.type = 'button'
      button.textContent = 'Copy'
      button.onclick = async () => {
        await navigator.clipboard.writeText(pre.querySelector('code')?.textContent ?? '')
        button.textContent = 'Copied ✓'
        setTimeout(() => (button.textContent = 'Copy'), 1500)
      }
      pre.appendChild(button)
    })
  }, [html])

  return <div ref={ref} className="markdown" dangerouslySetInnerHTML={{ __html: html }} />
}
