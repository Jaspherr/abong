import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { RouterProvider } from "react-router"
import { afterHeadline } from "@/app/layouts/landing-start"
import { AppProviders } from "@/app/providers/app-providers"
import { router } from "@/app/router/routes"
import "./index.css"

afterHeadline(() =>
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>
    </StrictMode>,
  ),
)
