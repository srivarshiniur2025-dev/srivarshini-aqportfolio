import { content, present } from "@/spec";

/**
 * The whole portfolio as ordered headings, lists and links. Visually hidden: the 3D world is the
 * presentation, this is the accessible document that mirrors it.
 */
export default function SemanticContent() {
  const { owner, hero, about, whatIDo, drives, projects, technologyStack, contact } = content;
  return (
    <main className="sr-only" id="content">
      <section id="hero" aria-labelledby="h-hero">
        <p>{hero.eyebrow}</p>
        <h1 id="h-hero">{owner.name}</h1>
        <p>{owner.roles.join(", ")}</p>
        <p>{hero.statement.join(" ")}</p>
        {hero.intro.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {present(hero.currently) ? <p>{hero.currently}</p> : null}
        <a href="?view=recruiter">Recruiter mode: read everything on one fast page</a>
      </section>
      <section id="about" aria-labelledby="h-about">
        <h2 id="h-about">{about.title}</h2>
        <p>{about.subtitle}</p>
        {about.paragraphs.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </section>
      <section id="what" aria-labelledby="h-what">
        <h2 id="h-what">{whatIDo.title}</h2>
        <ul>
          {whatIDo.areas.map((a) => (
            <li key={a.id}>
              {a.title}
              {present(a.summary) ? ` — ${a.summary}` : ""}
            </li>
          ))}
        </ul>
      </section>
      <section id="projects" aria-labelledby="h-projects">
        <h2 id="h-projects">{projects.title}</h2>
        <p>{projects.subtitle}</p>
        <ol>
          {projects.items.map((p) => (
            <li key={p.id}>
              <h3>{p.title}</h3>
              {present(p.summary) ? <p>{p.summary}</p> : null}
              {present(p.stack) ? <p>{p.stack.join(", ")}</p> : null}
              {present(p.repoUrl) ? <a href={p.repoUrl}>Repository for {p.title}</a> : null}
              {present(p.demoUrl) ? <a href={p.demoUrl}>Live demo of {p.title}</a> : null}
            </li>
          ))}
        </ol>
      </section>
      <section id="tech" aria-labelledby="h-tech">
        <h2 id="h-tech">{technologyStack.title}</h2>
        <ul>
          {technologyStack.categories.map((c) => (
            <li key={c.id}>
              {c.title}
              {present(c.items) ? `: ${c.items.join(", ")}` : null}
            </li>
          ))}
        </ul>
      </section>
      <section id="drives" aria-labelledby="h-drives">
        <h2 id="h-drives">{drives.title}</h2>
        <ul>
          {drives.items.map((item) => (
            <li key={item.id}>{item.text}</li>
          ))}
        </ul>
      </section>
      <section id="contact" aria-labelledby="h-contact">
        <p>{contact.eyebrow}</p>
        <h2 id="h-contact">{contact.headline}</h2>
        <p>{contact.body}</p>
        <p>{contact.cta}</p>
        <ul>
          {contact.links
            .filter((l) => present(l.url))
            .map((l) => (
              <li key={l.id}>
                <a href={l.url!}>{l.label}</a>
              </li>
            ))}
        </ul>
        <p>{contact.credit}</p>
      </section>
    </main>
  );
}
