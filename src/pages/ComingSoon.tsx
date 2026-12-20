// Placeholder for modules 2–4 until they are built.
export function ComingSoon({ title, text }: { title: string; text: string }) {
  return (
    <div className="page">
      <header className="page-header"><h1>{title}</h1></header>
      <section className="card soon-card">
        <p>Coming soon.</p>
        <p className="muted">{text}</p>
      </section>
    </div>
  )
}
