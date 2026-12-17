import "@fontsource/bungee-hairline/400.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/cormorant-garamond/700.css";
import "@/components/tokens.css";
import "./look.css";

// Design proposals only. Nothing here reads or writes data.
export default function LookLayout({ children }: LayoutProps<"/look">) {
  return <div className="lk">{children}</div>;
}
