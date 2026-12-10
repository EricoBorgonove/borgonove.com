import { splitParagraphs } from "../../../shared/blog.js";
import { formatPostDate, pickLocalized } from "../../utils/blogPost";
import { PageTitle, Panel } from "../ui/Patterns";

/**
 * A post as visitors see it on /blog/<slug>. Also used by the admin
 * preview, so both render exactly the same way. Content is plain text:
 * paragraphs are separated by a blank line and React escapes everything.
 */
export default function BlogPostView({ post, isEn, headingLevel = 1 }) {
  // In the admin preview the page already has an <h1>.
  const Title = headingLevel === 1 ? PageTitle : "h2";
  const excerpt = pickLocalized(post, "excerpt", isEn);
  return (
    <Panel as="article" layout="plain" className="mt-6">
      <p className="text-xs uppercase tracking-[0.24em] text-cyan-300/90">
        {formatPostDate(post.published_at || post.created_at, isEn)}
      </p>
      <Title className={headingLevel === 1 ? "text-white mt-4" : "ui-page-title text-white mt-4"}>
        {pickLocalized(post, "title", isEn)}
      </Title>
      {excerpt && <p className="text-slate-300 text-lg mt-4 leading-relaxed">{excerpt}</p>}
      <div className="mt-8 space-y-5 text-slate-200 leading-relaxed">
        {splitParagraphs(pickLocalized(post, "content", isEn)).map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
    </Panel>
  );
}
