import type { Identity } from "@/lib/account";
import { useState } from "react";
import {
  ClipboardList,
  PanelLeft,
  Boxes,
  PackageCheck,
  UserPlus,
  Link2,
  Settings2,
  UserRound,
  LogOut,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "./ui/sheet";

type Props = {
  user?: Identity;
  onOrders: () => void;
  onAddClient: () => void;
  onProducts: () => void;
  onInventory?: () => void;
  onShop?: () => void;
  onSettings?: () => void;
  section?: string;
  count?: number;
  onLogout?: () => void;
  loggingOut?: boolean;
};

export function OrganizerMenu({
  user,
  onOrders,
  onAddClient,
  onProducts,
  onInventory,
  onShop,
  onSettings,
  section = "orders",
  count,
  onLogout,
  loggingOut,
}: Props) {
  const [expanded, setExpanded] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 1150px)").matches,
  );
  const [mobile, setMobile] = useState(false);
  const entries = [
    { id: "orders", label: "Pedidos", icon: ClipboardList, action: onOrders },
    { id: "add", label: "Adicionar clientes", icon: UserPlus, action: onAddClient },
    { id: "products", label: "Tabela de produtos", icon: Boxes, action: onProducts },
    { id: "inventory", label: "Estoque", icon: PackageCheck, action: onInventory ?? onProducts },
    { id: "shop", label: "Pedidos pelo link", icon: Link2, action: onShop ?? onOrders },
    { id: "settings", label: "Configurações", icon: Settings2, action: onSettings ?? onOrders },
  ];
  const contents = (full: boolean) => (
    <>
      <div className="cp-brand">
        <span>
          <img src="/pendencias-192.png" width={42} height={42} className="rounded-[13px]" alt="" />
        </span>
        {full && (
          <strong>
            Controle
            <br />
            Pendências
          </strong>
        )}
      </div>
      <nav aria-label="Menu lateral">
        {full && <small>Organização</small>}
        {entries.map(({ id, label, icon: Icon, action }) => (
          <div key={id}>
            {id === "settings" && full && <small>Sistema</small>}
            <button
              aria-label={label}
              title={label}
              aria-current={section === id ? "page" : undefined}
              onClick={() => {
                setMobile(false);
                if (!window.matchMedia("(min-width: 1150px)").matches) setExpanded(false);
                action();
              }}
            >
              <Icon size={19} />
              {full && (
                <>
                  {id === "products" ? "Produtos" : id === "add" ? "Adicionar cliente" : label}
                  {id === "orders" && count != null && <b>{count}</b>}
                </>
              )}
            </button>
          </div>
        ))}
      </nav>
      <footer>
        {full && (
          <>
            <UserRound size={19} />
            <div className="min-w-0 truncate" title={user?.name}>
              {user?.name ?? "Organizador"}
              <span>{user && !user.admin ? "Equipe" : "Administrador"}</span>
            </div>
          </>
        )}
        <button title="Sair" aria-label="Sair" disabled={loggingOut} onClick={onLogout}>
          <LogOut size={18} />
        </button>
      </footer>
    </>
  );
  return (
    <>
      <aside className="cp-nav" data-expanded={expanded}>
        <button
          className="cp-toggle"
          aria-expanded={expanded}
          aria-label={expanded ? "Recolher menu" : "Expandir menu"}
          onClick={() => setExpanded(!expanded)}
        >
          <PanelLeft size={20} />
        </button>
        <div className="cp-nav-inner">{contents(expanded)}</div>
      </aside>
      <Sheet open={mobile} onOpenChange={setMobile}>
        <button
          className="cp-mobile-toggle"
          aria-label="Abrir menu"
          onClick={() => setMobile(true)}
        >
          <PanelLeft size={21} />
        </button>
        <SheetContent side="left" className="cp-drawer" aria-describedby={undefined}>
          <SheetTitle className="sr-only">Menu do organizador</SheetTitle>
          <div className="cp-nav-inner">{contents(true)}</div>
        </SheetContent>
      </Sheet>
    </>
  );
}
