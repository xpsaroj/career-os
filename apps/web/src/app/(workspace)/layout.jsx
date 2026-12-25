import WorkspaceGate from "@/features/auth/workspace-gate"
import { WorkspaceShell } from "@/features/workspace/workspace-shell"

export default function WorkspaceLayout({ children }) {
  return (
    <WorkspaceGate>
      <WorkspaceShell>{children}</WorkspaceShell>
    </WorkspaceGate>
  )
}
