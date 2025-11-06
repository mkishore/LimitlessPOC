import { ReactNode } from "react";

import { ClientProviders } from "@/app/providers";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <ClientProviders>{children}</ClientProviders>;
}
