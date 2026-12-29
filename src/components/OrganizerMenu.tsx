import { useState } from "react";
import { ClipboardList, Menu, Package, UserPlus, Store, Settings } from "lucide-react";

export function OrganizerMenu({ onOrders, onAddClient, onProducts, onShop, onSettings }: {
  onOrders: () => void; onAddClient: () => void; onProducts: () => void; onShop?: () => void; onSettings?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const entries = [
    { label: "Pedidos", icon: ClipboardList, action: onOrders },
    { label: "Adicionar clientes", icon: UserPlus, action: onAddClient },
    { label: "Tabela de produtos", icon: Package, action: onProducts },
    { label: "Pedidos pelo link", icon: Store, action: onShop ?? onOrders },
    { label: "Configurações", icon: Settings, action: onSettings ?? onOrders },
  ];
  return (
    <aside className={`sticky top-0 flex h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] ${expanded ? "w-48 sm:w-56" : "w-14"}`}>
      <button type="button" className="flex h-14 items-center gap-3 px-4 hover:bg-sidebar-accent" aria-label={expanded ? "Recolher menu" : "Expandir menu"} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <Menu className="size-5 shrink-0" aria-hidden="true" />{expanded && <span className="font-semibold">Menu</span>}
      </button>
      <nav aria-label="Menu lateral" className="space-y-1 px-1">
        {entries.map(({ label, icon: Icon, action }) => <button key={label} type="button" title={label} aria-label={label} className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-sm hover:bg-sidebar-accent" onClick={() => { action(); setExpanded(false); }}>
          <Icon className="size-5 shrink-0" aria-hidden="true" />{expanded && <span>{label}</span>}
        </button>)}
      </nav>
    </aside>
  );
}
