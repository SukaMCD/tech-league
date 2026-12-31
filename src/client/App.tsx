import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileUp,
  History,
  Home,
  Inbox,
  LayoutDashboard,
  MoreHorizontal,
  Play,
  RotateCcw,
  Store,
  X,
} from "lucide-react";
import type { HealthResponse } from "../shared/types";
import {
  getActions,
  getHealth,
  loadDemoDataset,
  resetDemoData,
} from "./lib/api";
import { LandingPage } from "./pages/LandingPage";
import { ImportDataPage } from "./pages/ImportDataPage";
import { AuditRunPage } from "./pages/AuditRunPage";
import { ApprovalInboxPage } from "./pages/ApprovalInboxPage";
import { CaseDetailPage } from "./pages/CaseDetailPage";
import { SandboxSellerCenterPage } from "./pages/SandboxSellerCenterPage";
import { AuditLogPage } from "./pages/AuditLogPage";

const DashboardPage = lazy(() =>
  import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })),
);

const GITHUB_REPO_URL = "https://github.com/SukaMCD/tech-league";

type ParsedRoute =
  | { kind: "landing" }
  | { kind: "dashboard" }
  | { kind: "import" }
  | {
      kind: "runs";
      runId: string | null;
      batchId: string | null;
      prompt: string | null;
    }
  | { kind: "approvals" }
  | { kind: "case"; caseId: string }
  | { kind: "sandbox" }
  | { kind: "audit-logs" };

function parseLocation(pathname: string, search: string): ParsedRoute {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/") return { kind: "landing" };
  if (clean === "/dashboard") return { kind: "dashboard" };
  if (clean === "/import") return { kind: "import" };
  if (clean === "/approvals") return { kind: "approvals" };
  if (clean === "/sandbox") return { kind: "sandbox" };
  if (clean === "/audit-logs") return { kind: "audit-logs" };

  if (clean === "/runs" || clean.startsWith("/runs/")) {
    const rest = clean.slice("/runs".length).replace(/^\/+/, "");
    const params = new URLSearchParams(search);
    return {
      kind: "runs",
      runId: rest ? decodeURIComponent(rest) : null,
      batchId: params.get("batchId"),
      prompt: params.get("prompt"),
    };
  }

  if (clean.startsWith("/cases/")) {
    const caseId = decodeURIComponent(clean.slice("/cases/".length));
    if (caseId) return { kind: "case", caseId };
  }

  return { kind: "landing" };
}

interface BannerMessage {
  kind: "success" | "error";
  text: string;
}

const PILL_ITEMS = [
  { kind: "dashboard", path: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { kind: "import", path: "/import", label: "Import", icon: FileUp },
  { kind: "runs", path: "/runs", label: "Audit Run", icon: Play },
  { kind: "approvals", path: "/approvals", label: "Approval", icon: Inbox },
  { kind: "sandbox", path: "/sandbox", label: "Sandbox", icon: Store },
] as const;

export default function App() {
  const [route, setRoute] = useState<ParsedRoute>(() =>
    typeof window !== "undefined"
      ? parseLocation(window.location.pathname, window.location.search)
      : { kind: "landing" },
  );
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);

  const [storeName, setStoreName] = useState<string | null>(null);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const [busyAction, setBusyAction] = useState<"demo" | "reset" | null>(null);
  const [banner, setBanner] = useState<BannerMessage | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);

  const [showResetModal, setShowResetModal] = useState(false);
  const resetModalRef = useRef<HTMLDivElement | null>(null);
  const cancelResetRef = useRef<HTMLButtonElement | null>(null);

  const refreshPendingCount = useCallback(async () => {
    try {
      const res = await getActions({ status: "pending" });
      setPendingApprovalsCount(res.pendingCount);
    } catch {
      // Non-blocking badge sync
    }
  }, []);

  useEffect(() => {
    getHealth()
      .then((res) => {
        setHealth(res);
        setHealthError(false);
      })
      .catch(() => {
        setHealth(null);
        setHealthError(true);
      });
    void refreshPendingCount();
  }, [refreshPendingCount]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseLocation(window.location.pathname, window.location.search));
      setMenuOpen(false);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        menuBtnRef.current?.focus();
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointerDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!showResetModal) return;
    cancelResetRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowResetModal(false);
        return;
      }
      if (e.key === "Tab" && resetModalRef.current) {
        const focusable = Array.from(
          resetModalRef.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      menuBtnRef.current?.focus();
    };
  }, [showResetModal]);

  const navigate = useCallback((nextPath: string) => {
    const url = new URL(nextPath, window.location.origin);
    const parsed = parseLocation(url.pathname, url.search);
    setRoute(parsed);
    setMenuOpen(false);
    const combined = `${url.pathname}${url.search}`;
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== combined) {
      window.history.pushState({}, "", combined);
    }
    window.scrollTo({ top: 0 });
  }, []);

  const handleLoadDemo = async () => {
    setBusyAction("demo");
    setBanner(null);
    try {
      const res = await loadDemoDataset();
      setRefreshKey((k) => k + 1);
      void refreshPendingCount();
      setBanner({
        kind: "success",
        text: `Batch ${res.batchId} siap (${res.orderCount} order, ${res.returnCount} retur).`,
      });
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Gagal memuat dataset demo.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmReset = async () => {
    setBusyAction("reset");
    setBanner(null);
    try {
      const res = await resetDemoData();
      setStoreName(res.store.name);
      setShowResetModal(false);
      setPendingApprovalsCount(0);
      setRefreshKey((k) => k + 1);
      setBanner({
        kind: "success",
        text: `Data direset (${res.counts.skus} SKU, ${res.counts.feeRules} tarif).`,
      });
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Gagal mereset data.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const statusLabel = health
    ? "API aktif"
    : healthError
      ? "API offline"
      : "Memeriksa API";

  return (
    <div className="min-h-screen relative bg-[var(--sp-canvas)] text-[var(--sp-ink)] sp-console-grid">
      {/* Oversized translucent background wordmark (pure CSS scroll drift) */}
      <div aria-hidden="true" className="sp-bg-wordmark">
        SETTLEPROFIT
      </div>

      {/* Centered Notched Top Bar */}
      <header className="sticky top-0 z-40 flex justify-center px-3 pointer-events-none">
        <div
          ref={menuContainerRef}
          className="relative pointer-events-auto sp-top-notch h-12 px-3 sm:px-4 flex items-center gap-4 sm:gap-7"
        >
          {/* Left: API status dot (static) */}
          <span
            role="status"
            aria-label={statusLabel}
            title={statusLabel}
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              health
                ? "bg-[var(--sp-ink)]"
                : healthError
                  ? "bg-[var(--sp-coral-fill)]"
                  : "bg-[var(--sp-ink-muted)]"
            }`}
          />

          {/* Center: Anton wordmark link */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate("/");
            }}
            className="sp-anton text-lg sm:text-xl text-[var(--sp-ink)] tracking-wide no-underline whitespace-nowrap"
          >
            SETTLEPROFIT
          </a>

          {/* Right: Compact ... menu button */}
          <button
            ref={menuBtnRef}
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label="Menu console"
            className="w-8 h-8 inline-flex items-center justify-center rounded border border-[var(--sp-line)] bg-[var(--sp-elevated)] text-[var(--sp-ink)]"
          >
            <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label="Menu tambahan"
              className="sp-modal-panel absolute right-0 top-[calc(100%+8px)] w-56 bg-[var(--sp-card)] border border-[var(--sp-line-strong)] p-1.5 space-y-0.5 z-50"
            >
              <a
                role="menuitem"
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigate("/");
                }}
                className="flex items-center gap-2.5 px-3 min-h-[38px] text-xs font-medium text-[var(--sp-ink)] sp-row-hover rounded-sm"
              >
                <Home className="w-3.5 h-3.5 text-[var(--sp-ink-muted)]" aria-hidden="true" />
                <span>Beranda</span>
              </a>
              <a
                role="menuitem"
                href="/audit-logs"
                onClick={(e) => {
                  e.preventDefault();
                  navigate("/audit-logs");
                }}
                className="flex items-center gap-2.5 px-3 min-h-[38px] text-xs font-medium text-[var(--sp-ink)] sp-row-hover rounded-sm"
              >
                <History className="w-3.5 h-3.5 text-[var(--sp-ink-muted)]" aria-hidden="true" />
                <span>Audit Log</span>
              </a>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setShowResetModal(true);
                }}
                disabled={busyAction !== null}
                className="w-full flex items-center gap-2.5 px-3 min-h-[38px] text-xs font-medium text-[var(--sp-coral)] sp-row-hover rounded-sm text-left"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Data</span>
              </button>

              <div className="border-t border-[var(--sp-line)] my-1" />

              <div className="px-3 py-2 space-y-0.5">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--sp-ink-muted)]">
                  Toko Aktif
                </p>
                <p className="font-mono text-[11px] text-[var(--sp-ink-2)] truncate">
                  {storeName ?? "Mode Demo"}
                </p>
              </div>

              <a
                role="menuitem"
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-2 px-3 min-h-[36px] text-xs text-[var(--sp-ink-2)] sp-row-hover rounded-sm"
              >
                <span>GitHub Repo</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      </header>

      {/* Main Content (pb-28 clears bottom floating pill cleanly) */}
      <main className="relative z-10 w-full max-w-[1320px] mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-28 space-y-6">
        {banner && (
          <div
            role={banner.kind === "error" ? "alert" : "status"}
            className={`px-4 py-2.5 border flex items-center justify-between gap-3 text-xs font-mono ${
              banner.kind === "success"
                ? "bg-[var(--sp-card)] border-[var(--sp-line-strong)] text-[var(--sp-ink)]"
                : "bg-[var(--sp-coral-soft)] border-[var(--sp-coral-line)] text-[var(--sp-coral)]"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {banner.kind === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{banner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Tutup status"
              className="p-1 shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {route.kind === "landing" && (
          <LandingPage
            onNavigate={navigate}
            onStoreReady={(name) => {
              setStoreName(name);
              setRefreshKey((k) => k + 1);
              void refreshPendingCount();
            }}
          />
        )}

        {route.kind === "dashboard" && (
          <Suspense
            fallback={
              <div className="sp-panel p-10 text-center font-mono text-xs text-[var(--sp-ink-muted)]">
                Memuat Dashboard...
              </div>
            }
          >
            <DashboardPage
              refreshKey={refreshKey}
              onNavigate={navigate}
              onLoadDemo={handleLoadDemo}
              isLoadingDemo={busyAction === "demo"}
            />
          </Suspense>
        )}

        {route.kind === "import" && (
          <ImportDataPage
            refreshKey={refreshKey}
            onNavigate={navigate}
            onDataChanged={() => {
              setRefreshKey((k) => k + 1);
              void refreshPendingCount();
            }}
          />
        )}

        {route.kind === "runs" && (
          <AuditRunPage
            runId={route.runId}
            initialBatchId={route.batchId}
            initialPrompt={route.prompt}
            refreshKey={refreshKey}
            onNavigate={navigate}
            onRunStateChanged={refreshPendingCount}
          />
        )}

        {route.kind === "approvals" && (
          <ApprovalInboxPage
            refreshKey={refreshKey}
            onNavigate={navigate}
            onActionsUpdated={refreshPendingCount}
          />
        )}

        {route.kind === "case" && (
          <CaseDetailPage caseId={route.caseId} onNavigate={navigate} />
        )}

        {route.kind === "sandbox" && (
          <SandboxSellerCenterPage
            refreshKey={refreshKey}
            onLoadDemo={handleLoadDemo}
            isLoadingDemo={busyAction === "demo"}
          />
        )}

        {route.kind === "audit-logs" && <AuditLogPage refreshKey={refreshKey} />}

        <div className="pt-4 flex items-center justify-between gap-4 border-t border-[var(--sp-line)] font-mono text-[10px] tracking-wider uppercase text-[var(--sp-ink-muted)]">
          <span>Data Sintetis · Tech League 2026</span>
          <span>10 run/jam/IP</span>
        </div>
      </main>

      {/* Bottom Floating Pill Navigation (Lume Stitches DNA) */}
      <nav
        aria-label="Navigasi utama"
        className="fixed z-40 bottom-3.5 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 flex justify-center pointer-events-none"
      >
        <div className="pointer-events-auto sp-bottom-pill w-full sm:w-auto px-1.5 py-1.5 flex items-center justify-between sm:justify-center gap-1">
          {PILL_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              route.kind === item.kind ||
              (item.kind === "runs" && route.kind === "case");
            return (
              <a
                key={item.kind}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(item.path);
                }}
                aria-current={isActive ? "page" : undefined}
                aria-label={item.label}
                title={item.label}
                className={`sp-pill-item relative inline-flex items-center justify-center gap-2 min-w-[44px] min-h-[42px] px-3 sm:px-3.5 rounded-full text-xs font-semibold no-underline whitespace-nowrap transition-colors ${
                  isActive
                    ? "bg-[var(--sp-ink)] text-[var(--sp-canvas)]"
                    : "text-[var(--sp-ink-muted)]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {isActive && (
                  <span className="hidden sm:inline">{item.label}</span>
                )}
                {item.kind === "approvals" && pendingApprovalsCount > 0 && (
                  <span className="font-mono text-[10px] font-bold tabular-nums min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center rounded-full bg-[var(--sp-lime)] text-[var(--sp-lime-ink)] absolute -top-0.5 -right-0.5 sm:static">
                    {pendingApprovalsCount}
                  </span>
                )}
              </a>
            );
          })}
        </div>
      </nav>

      {/* Accessible Focus-Trapped Reset Data Modal */}
      {showResetModal && (
        <div
          className="sp-modal-backdrop fixed inset-0 z-50 p-4 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && busyAction !== "reset") {
              setShowResetModal(false);
            }
          }}
        >
          <div
            ref={resetModalRef}
            className="sp-modal-panel bg-[var(--sp-card)] border border-[var(--sp-line-strong)] max-w-sm w-full p-6 space-y-5 relative"
          >
            <h2
              id="reset-modal-title"
              className="sp-anton text-2xl text-[var(--sp-ink)]"
            >
              RESET DATA?
            </h2>
            <p className="text-xs text-[var(--sp-ink-2)] leading-relaxed">
              Batch, audit run, tiket, dan log dihapus lalu kembali ke seed awal.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                ref={cancelResetRef}
                type="button"
                className="sp-btn-ghost"
                onClick={() => setShowResetModal(false)}
                disabled={busyAction === "reset"}
              >
                Batal
              </button>
              <button
                type="button"
                className="sp-btn-danger"
                onClick={() => void handleConfirmReset()}
                disabled={busyAction === "reset"}
              >
                {busyAction === "reset" ? "Mereset..." : "Reset"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
