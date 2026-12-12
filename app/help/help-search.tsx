"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import type { HelpArticle, HelpCategory } from "@/lib/help-articles";
import { HELP_CATEGORIES } from "@/lib/help-articles";

export function HelpSearch({ articles }: { articles: readonly HelpArticle[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<HelpCategory | "All">("All");

  const trimmed = query.trim().toLowerCase();
  const matches = useMemo(() => {
    return articles.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (!trimmed) return true;
      return (
        item.title.toLowerCase().includes(trimmed) ||
        item.body.toLowerCase().includes(trimmed) ||
        item.category.toLowerCase().includes(trimmed)
      );
    });
  }, [articles, category, trimmed]);

  const activeFilter = trimmed.length > 0 || category !== "All";

  return (
    <section className="panel formpanel k-help-search" aria-labelledby="help-search-heading">
      <h2 id="help-search-heading">Search Help &amp; FAQ</h2>
      <div className="k-help-search-row">
        <label htmlFor="help-search-input" className="sr-only">
          Search help topics and frequently asked questions
        </label>
        <input
          id="help-search-input"
          type="search"
          className="k-help-search-input"
          placeholder="Search by keyword (e.g. waiver, payment, Google, certificate)..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {activeFilter && (
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              setQuery("");
              setCategory("All");
            }}
          >
            <X size={16} aria-hidden="true" /> Clear
          </button>
        )}
      </div>

      <div className="k-help-cats" role="group" aria-label="Filter by topic">
        <button
          type="button"
          className="k-help-cat"
          aria-pressed={category === "All"}
          onClick={() => setCategory("All")}
        >
          All topics ({articles.length})
        </button>
        {HELP_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            className="k-help-cat"
            aria-pressed={category === cat}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {activeFilter && (
        <>
          <p role="status">
            <Search size={14} aria-hidden="true" /> Showing{" "}
            <strong>{matches.length}</strong>{" "}
            {matches.length === 1 ? "result" : "results"}
            {trimmed ? ` for "${query.trim()}"` : ""}
            {category !== "All" ? ` in ${category}` : ""}.
          </p>

          {matches.length === 0 ? (
            <div className="k-empty-rich">
              <h3>No matching help articles</h3>
              <p>
                Try a shorter keyword, switch back to All topics, or contact the organiser through{" "}
                <a className="textlink" href="/contact">Contact us</a>.
              </p>
            </div>
          ) : (
            <div className="k-help-results">
              {matches.map((item) => (
                <article className="k-help-result" key={item.id}>
                  <span className="eyebrow">{item.category}</span>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                  <div>
                    <a className="textlink" href={item.href}>
                      {item.cta}
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
