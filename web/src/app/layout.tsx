import "@fontsource-variable/archivo/standard.css";
import "@fontsource-variable/jetbrains-mono";
import "./tokens.css";
import "./globals.css";
import "./board.css";
import "./record.css";
import "./proof.css";

export const metadata = {
  metadataBase: new URL(process.env.WEB_BASE_URL || "http://localhost:3000"),
  title: { default: "Callboard", template: "%s · Callboard" },
  description:
    "Crypto price calls made in Telegram, recorded on Solana and graded with CoinGecko prices. See who actually called it.",
};
export default function Layout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
