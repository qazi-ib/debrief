import type { Metadata } from "next";
import NewsView from "./NewsView";
import "./news.css";

// /news: open to visitors and coaches alike. The list itself comes from
// supabase.rpc('news_page') in the browser (NewsView).

export const metadata: Metadata = {
  title: "News · Debrief",
  description:
    "What the news is talking about this week, counted from BBC and Al Jazeera headlines, with likely debate motions.",
};

export default function NewsPage() {
  return <NewsView />;
}
