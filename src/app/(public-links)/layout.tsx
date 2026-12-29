import React from "react";

export default function PublicLinksLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-100 py-4 sm:py-8 px-3 sm:px-4">
      {children}
    </div>
  );
}
