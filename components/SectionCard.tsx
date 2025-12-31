"use client";

import { ReactNode } from "react";
import { clsx } from "clsx";

type Props = {
  title: string;
  description?: string;
  badge?: string;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
};

export default function SectionCard({ title, description, badge, children, actions, className }: Props) {
  return (
    <section className={clsx("surface stack", className)}>
      <header className="stack" style={{ gap: "0.35rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem" }}>
          <div className="stack" style={{ gap: "0.35rem" }}>
            {badge && <span className="pill">{badge}</span>}
            <h2 style={{ fontSize: "1.25rem", letterSpacing: "-0.02em" }}>{title}</h2>
          </div>
          {actions}
        </div>
        {description && <p className="subline">{description}</p>}
      </header>
      <div>{children}</div>
    </section>
  );
}
