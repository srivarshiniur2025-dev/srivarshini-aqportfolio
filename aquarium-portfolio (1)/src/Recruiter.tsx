import { content } from './data';

/** Plain, fast, printable version of everything in the portfolio. */
export default function Recruiter() {
  const { owner, hero, about, whatIDo, projects, technologyStack: tech, contact } = content;
  const links = contact.links.filter((l: any) => l.url);
  return (
    <main className="plain">
      <h1>{owner.name}</h1>
      <p className="roles">{owner.roles.join(' · ')}</p>
      <p><em>{hero.statement.join(' ')}</em></p>
      <h2>{projects.title}</h2>
      <ol>{projects.items.map((p: any) => <li key={p.id}><strong>{p.title}</strong>{p.summary && <p>{p.summary}</p>}{p.stack.length > 0 && <p>{p.stack.join(', ')}</p>}{p.repoUrl && <a href={p.repoUrl}>Code</a>} {p.demoUrl && <a href={p.demoUrl}>Demo</a>}</li>)}</ol>
      <h2>{whatIDo.title}</h2>
      <ul>{whatIDo.areas.map((a: any) => <li key={a.id}>{a.title}</li>)}</ul>
      <h2>{tech.title}</h2>
      <ul>{tech.categories.map((c: any) => <li key={c.id}>{c.title}{c.items.length > 0 && `: ${c.items.join(', ')}`}</li>)}</ul>
      <h2>{about.title}</h2>
      <ul>{about.principles.map((p: any) => <li key={p.id}>{p.text}</li>)}</ul>
      <h2>{contact.cta}</h2>
      <p>{contact.body}</p>
      {links.length > 0 && <p>{links.map((l: any) => <a key={l.id} href={l.url}>{l.label}</a>)}</p>}
    </main>
  );
}
