// ---------------------------------------------------------------------------
// Echo · Portão de módulo suspenso
// Nada do módulo é renderizado antes de confirmar que ele está disponível.
// ---------------------------------------------------------------------------
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Icon } from "./icon";
import { Skeleton } from "./primitives";
import { useModuleState, type PlatformModule } from "@/lib/modules";

const NAMES: Record<PlatformModule, string> = { like: "Like" };

export function ModuleSuspended({ module, reason, guest }: { module: PlatformModule; reason?: string; guest?: boolean }) {
  return (
    <div className="module-off">
      <div className="module-off-card e-glass" role="status">
        <span className="module-off-ic"><Icon name="lock" size="lg" /></span>
        <span className="e-label">{reason || "Em ajustes"}</span>
        <h1 className="e-h2" style={{ margin: 0 }}>O {NAMES[module]} está temporariamente indisponível</h1>
        <p className="e-body" style={{ margin: 0 }}>
          {guest
            ? "As aprovações por este link estão pausadas enquanto o ambiente passa por ajustes. Nada do que foi enviado se perdeu. A Reach avisa quando voltar."
            : "Estamos ajustando o ambiente de aprovações. Materiais, comentários e decisões anteriores estão preservados. Enquanto isso, a equipe segue com as tarefas internas no Workspace."}
        </p>
        {!guest && (
          <div className="e-row" style={{ gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
            <Link to="/" className="e-btn primary">Voltar ao início</Link>
            <Link to="/workspace" className="e-btn secondary">Abrir o Workspace</Link>
          </div>
        )}
      </div>
    </div>
  );
}

export function ModuleGate({ module, children, allowWhileSuspended }: { module: PlatformModule; children: ReactNode; allowWhileSuspended?: boolean }) {
  const state = useModuleState(module);
  if (!state.data) return <div className="module-off"><Skeleton h={220} r={24} /></div>;
  if (state.data.suspended && !allowWhileSuspended) return <ModuleSuspended module={module} reason={state.data.reason} />;
  return <>{children}</>;
}
