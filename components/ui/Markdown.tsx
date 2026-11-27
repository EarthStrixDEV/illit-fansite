import Link from "next/link";
import type { ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { createIdAllocator } from "@/lib/markdown";

const textOf = (node: ReactNode): string =>
  typeof node === "string" || typeof node === "number"
    ? String(node)
    : Array.isArray(node)
      ? node.map(textOf).join("")
      : node && typeof node === "object" && "props" in node
        ? textOf((node as { props: { children?: ReactNode } }).props.children)
        : "";

/**
 * Renders markdown from the CMS. Raw HTML is never rendered (it is shown as text), `javascript:` links are
 * dropped by react-markdown, external links open safely, and headings get stable ids for tables of contents.
 * A body `#` renders as an h2 because the page owns the h1.
 */
export function Markdown({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  const nextId = createIdAllocator();
  const heading = (Tag: "h2" | "h3" | "h4") => {
    function Heading({ children: content }: { children?: ReactNode }) {
      return <Tag id={nextId(textOf(content))}>{content}</Tag>;
    }
    return Heading;
  };

  const components: Components = {
    h1: heading("h2"),
    h2: heading("h2"),
    h3: heading("h3"),
    h4: heading("h4"),
    a: ({ href, children: content }) => {
      if (href?.startsWith("/") && !href.startsWith("//"))
        return <Link href={href}>{content}</Link>;
      if (href?.startsWith("#") || href?.startsWith("mailto:"))
        return <a href={href}>{content}</a>;
      return (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {content}
        </a>
      );
    },
    img: function MarkdownImage({ src, alt }) {
      if (typeof src !== "string") return null;
      // Images in editor-written posts are files already hosted elsewhere; their sizes are unknown here.
      // eslint-disable-next-line @next/next/no-img-element
      return <img src={src} alt={alt ?? ""} loading="lazy" />;
    },
    table: ({ children: content }) => (
      <div className="prose-table">
        <table>{content}</table>
      </div>
    ),
  };

  return (
    <div className={["prose-illit", className].filter(Boolean).join(" ")}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
