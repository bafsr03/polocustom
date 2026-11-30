// Splits a line of text into word spans for the CSS reveals in globals.css. Renders on the server.
import { Fragment, type ElementType } from "react";

export default function Words({
  text,
  as: Tag = "span",
  mode = "rise",
  delay = 0,
  className = "",
}: {
  text: string;
  as?: ElementType;
  /** rise: words slide up out of a mask (headlines). fade: words brighten in turn (statements). */
  mode?: "rise" | "fade";
  delay?: number;
  className?: string;
}) {
  const lines = text.split("\n");
  let i = 0;
  return (
    <Tag className={`${mode === "rise" ? "reveal-words" : "reveal-fade"} ${className}`} style={{ "--reveal-delay": `${delay}ms` } as React.CSSProperties} aria-label={text.replace(/\n/g, " ")}>
      {lines.map((line, li) => (
        <span key={li} aria-hidden className="block">
          {line.split(" ").map((word, wi, all) => (
            <Fragment key={wi}>
              <span className="w" style={{ "--i": i++ } as React.CSSProperties}>
                <span>{word}</span>
              </span>
              {/* A normal space between word boxes, so lines can wrap. */}
              {wi < all.length - 1 ? " " : null}
            </Fragment>
          ))}
        </span>
      ))}
    </Tag>
  );
}
