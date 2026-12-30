import React from "react";
import { getCategoryTree, getPublicSettings } from "@/lib/data";
import { StorefrontHeader } from "@/components/layout/StorefrontHeader";
import { StorefrontFooter } from "@/components/layout/StorefrontFooter";
import { FloatingContactButtons } from "@/components/layout/FloatingContactButtons";

export default async function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [{ tree }, settings] = await Promise.all([
    getCategoryTree(),
    getPublicSettings(),
  ]);

  return (
    <div className="min-h-screen flex flex-col w-full max-w-full overflow-x-clip">
      <StorefrontHeader categories={tree} settings={settings} />
      <main className="flex-1 w-full min-w-0">{children}</main>
      <StorefrontFooter settings={settings} />
      <FloatingContactButtons settings={settings} />
    </div>
  );
}
