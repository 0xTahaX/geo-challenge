import type { Metadata } from "next";
import "./globals.css";
import { messages } from "@/ui/messages";
import { StoresProvider } from "./stores-provider";

export const metadata: Metadata = {
  title: messages.metadata.title,
  description: messages.metadata.description,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fa" dir="rtl">
      <body className="font-sans antialiased">
        <StoresProvider>{children}</StoresProvider>
      </body>
    </html>
  );
}
