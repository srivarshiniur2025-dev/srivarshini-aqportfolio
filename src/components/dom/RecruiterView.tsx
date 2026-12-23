import { content, present } from "@/spec";

/** Single fast HTML page: identity, projects, what I do, technology, principles, contact. No WebGL, no audio. */
export default function RecruiterView({ reason }: { reason?: string }) {
  const { owner, hero, about, whatIDo, drives, projects, technologyStack, contact } = content;
  const links = contact.links.filter((l) => present(l.url));
  return (
    <main className="recruiter">
      <header>
        <div className="eyebrow">{hero.eyebrow}</div>
        <h1>{owner.name}</h1>
        <div className="roles">{owner.roles.join("  ·  ")}</div>
        <p className="statement">
          {hero.statement[0]}
          <br />
          {hero.statement[1]}
        </p>
        {hero.intro.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {present(hero.currently) ? <p>{hero.currently}</p> : null}
        {reason ? <p style={{ color: "var(--text-2)" }}>{reason}</p> : null}
        <a className="pill pill-secondary back" href="/">
          Enter the 3D aquarium
        </a>
      </header>

      <section aria-labelledby="r-projects">
        <h2 id="r-projects">{projects.title}</h2>
        <p style={{ color: "var(--text-2)", marginTop: -8 }}>{projects.subtitle}</p>
        <ul>
          {projects.items.map((p) => (
            <li key={p.id}>
              <span style={{ fontFamily: "var(--ui)", fontSize: 11, letterSpacing: "0.2em", color: "var(--gold)" }}>
                EXHIBIT {String(p.number).padStart(2, "0")}
              </span>
              <div style={{ fontFamily: "var(--display)", fontSize: 26 }}>{p.title}</div>
              {present(p.summary) ? <p>{p.summary}</p> : null}
              {present(p.stack) ? <small>{p.stack.join(" · ")}</small> : null}
              {present(p.repoUrl) ? (
                <a href={p.repoUrl} target="_blank" rel="noreferrer">
                  Repository
                </a>
              ) : null}{" "}
              {present(p.demoUrl) ? (
                <a href={p.demoUrl} target="_blank" rel="noreferrer">
                  Live demo
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="r-what">
        <h2 id="r-what">{whatIDo.title}</h2>
        <ul>
          {whatIDo.areas.map((a) => (
            <li key={a.id} style={{ ["--accent" as string]: a.accent }}>
              {a.title}
              {present(a.summary) ? <small>{a.summary}</small> : null}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="r-tech">
        <h2 id="r-tech">{technologyStack.title}</h2>
        <ul>
          {technologyStack.categories.map((c) => (
            <li key={c.id} style={{ ["--accent" as string]: c.accent }}>
              {c.title}
              {present(c.items) ? <small>{c.items.join(" · ")}</small> : null}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="r-about">
        <h2 id="r-about">{about.title}</h2>
        <p style={{ color: "var(--text-2)", marginTop: -8 }}>{about.subtitle}</p>
        {about.paragraphs.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </section>

      <section aria-labelledby="r-drives">
        <h2 id="r-drives">{drives.title}</h2>
        <ul>
          {drives.items.map((item) => (
            <li key={item.id} style={{ ["--accent" as string]: item.accent }}>
              {item.text}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="r-contact">
        <h2 id="r-contact">Contact</h2>
        <p className="statement" style={{ marginTop: 0 }}>
          {contact.headline}
        </p>
        <p>{contact.body}</p>
        <p style={{ fontFamily: "var(--display)", fontSize: 26 }}>{contact.cta}</p>
        {links.length > 0 ? (
          <ul>
            {links.map((l) => (
              <li key={l.id}>
                <a href={l.url!} target="_blank" rel="noreferrer">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <footer>{contact.credit}</footer>
    </main>
  );
}
