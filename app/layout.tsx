"use client";

import "@/app/globals.css";
import { Inter } from "next/font/google";
import { ReactNode, useEffect, useState } from "react";

const inter = Inter({ subsets: ["latin"] });

export default function RootLayout({ children }: { children: ReactNode }) {
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  return (
    <html lang="en">
      <body className={`${inter.className} ${hasMounted ? "ready" : "preload"}`}>
        {children}
      </body>
    </html>
  );
}
