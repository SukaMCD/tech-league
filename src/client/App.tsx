import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Database,
  History,
  LogIn,
  RotateCcw,
  Store,
  AlertCircle,
  X,
} from "lucide-react";
import type { HealthResponse } from "../shared/types";
import {
  demoLogin,
  getHealth,
  loadDemoDataset,
  resetDemoData,
} from "./lib/api";
import { SandboxSellerCenterPage } from "./pages/SandboxSellerCenterPage";
import { AuditLogPage } from "./pages/AuditLogPage";

type RouteKey = "sandbox" | "audit-logs";

function resolveRouteFromPath(pathname: string): RouteKey {
  if (pathname.startsWith("/audit-logs")) return "audit-logs";
  return "sandbox";
}

function routeToPath(route: RouteKey): string {
  return route === "audit-logs" ? "/audit-logs" : "/sandbox";
}

interface BannerMessage {
  kind: "success" | "error";
  text: string;
}

export default function App() {
  const [route, setRoute] = useState<RouteKey>(() =>
    typeof window !== "undefined"
      ? resolveRouteFromPath(window.location.pathname)
      : "sandbox",
  );
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);

  const [storeName, setStoreName] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<
    "login" | "demo" | "reset" | null
  >(null);
  const [banner, setBanner] = useState<BannerMessage | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [showResetModal, setShowResetModal] = useState(false);
  const cancelResetRef = useRef<HTMLButtonElement | null>(null);
  const resetTriggerRef = useRef<HTMLButtonElement | null>(null);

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
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(resolveRouteFromPath(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (!showResetModal) return;
    cancelResetRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowResetModal(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      resetTriggerRef.current?.focus();
    };
  }, [showResetModal]);

  const navigate = useCallback((next: RouteKey) => {
    setRoute(next);
    const nextPath = routeToPath(next);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, "", nextPath);
    }
  }, []);

  const handleDemoLogin = async () => {
    setBusyAction("login");
    setBanner(null);
    try {
      const res = await demoLogin();
      setStoreName(res.store.name);
      setRefreshKey((k) => k + 1);
      setBanner({
        kind: "success",
        text: `Berhasil masuk sebagai ${res.store.name}.`,
      });
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Gagal melakukan login demo.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoadDemo = async () => {
    setBusyAction("demo");
    setBanner(null);
    try {
      const res = await loadDemoDataset();
      setRefreshKey((k) => k + 1);
      setBanner({
        kind: "success",
        text: `Dataset demo dimuat (${res.orderCount} pesanan, ${res.returnCount} retur, batch ${res.batchId}).`,
      });
    } catch (err) {
      setBanner({
        kind: "error",
        text:
          err instanceof Error ? err.message : "Gagal memuat dataset demo.",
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
      setRefreshKey((k) => k + 1);
      setBanner({
        kind: "success",
        text: `Data demo berhasil direset (${res.counts.skus} SKU, ${res.counts.feeRules} aturan biaya, ${res.counts.courierRules} kurir).`,
      });
    } catch (err) {
      setBanner({
        kind: "error",
        text:
          err instanceof Error ? err.message : "Gagal mereset data demo.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--sp-canvas)] text-[var(--sp-ink)]">
      <header className="border-b border-[var(--sp-border)] bg-[var(--sp-card)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <a
              href="/sandbox"
              onClick={(e) => {
                e.preventDefault();
                navigate("sandbox");
              }}
              className="inline-flex items-baseline gap-2.5 text-[var(--sp-ink)] no-underline"
            >
              <span className="text-xl font-bold tracking-tight">
                Settleprofit
              </span>
              <span className="text-xs font-medium text-[var(--sp-ink-muted)]">
                Modul Fase 6
              </span>
            </a>

            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded border ${
                health
                  ? "bg-[var(--sp-accent-soft)] text-[var(--sp-accent)] border-[rgba(15,110,86,0.25)]"
                  : healthError
                    ? "bg-[var(--sp-danger-soft)] text-[var(--sp-danger)] border-[rgba(185,28,28,0.25)]"
                    : "bg-[var(--sp-inset)] text-[var(--sp-ink-muted)] border-[var(--sp-border)]"
              }`}
            >
              {health
                ? "API Aktif"
                : healthError
                  ? "API Tidak Terjangkau"
                  : "Memeriksa API..."}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="sp-btn-secondary text-xs sm:text-sm"
              onClick={() => void handleDemoLogin()}
              disabled={busyAction !== null}
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              {busyAction === "login" ? "Masuk..." : "Login Demo (1 Klik)"}
            </button>
            <button
              type="button"
              className="sp-btn-primary text-xs sm:text-sm"
              onClick={() => void handleLoadDemo()}
              disabled={busyAction !== null}
            >
              <Database className="w-4 h-4" aria-hidden="true" />
              {busyAction === "demo" ? "Memuat..." : "Muat Dataset Demo"}
            </button>
            <button
              ref={resetTriggerRef}
              type="button"
              className="sp-btn-danger text-xs sm:text-sm"
              onClick={() => setShowResetModal(true)}
              disabled={busyAction !== null}
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Reset Data
            </button>
          </div>
        </div>

        <nav
          aria-label="Navigasi utama"
          className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto border-t border-[var(--sp-border)]"
        >
          <a
            href="/sandbox"
            onClick={(e) => {
              e.preventDefault();
              navigate("sandbox");
            }}
            aria-current={route === "sandbox" ? "page" : undefined}
            className={`inline-flex items-center gap-2 min-h-[46px] px-3 sm:px-4 text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
              route === "sandbox"
                ? "border-[var(--sp-accent)] text-[var(--sp-accent)]"
                : "border-transparent text-[var(--sp-ink-secondary)] hover:text-[var(--sp-ink)]"
            }`}
          >
            <Store className="w-4 h-4" aria-hidden="true" />
            Sandbox Seller Center
          </a>
          <a
            href="/audit-logs"
            onClick={(e) => {
              e.preventDefault();
              navigate("audit-logs");
            }}
            aria-current={route === "audit-logs" ? "page" : undefined}
            className={`inline-flex items-center gap-2 min-h-[46px] px-3 sm:px-4 text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
              route === "audit-logs"
                ? "border-[var(--sp-accent)] text-[var(--sp-accent)]"
                : "border-transparent text-[var(--sp-ink-secondary)] hover:text-[var(--sp-ink)]"
            }`}
          >
            <History className="w-4 h-4" aria-hidden="true" />
            Audit Log
          </a>
          {storeName && (
            <span className="ml-auto hidden md:inline-flex items-center text-xs text-[var(--sp-ink-muted)] pl-4 whitespace-nowrap">
              Toko aktif: {storeName}
            </span>
          )}
        </nav>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {banner && (
          <div
            role={banner.kind === "error" ? "alert" : "status"}
            className={`rounded-lg border px-4 py-3 flex items-start justify-between gap-3 text-sm ${
              banner.kind === "success"
                ? "bg-[var(--sp-accent-soft)] text-[var(--sp-accent)] border-[rgba(15,110,86,0.28)]"
                : "bg-[var(--sp-danger-soft)] text-[var(--sp-danger)] border-[rgba(185,28,28,0.28)]"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {banner.kind === "success" ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{banner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Tutup pemberitahuan"
              className="p-1 rounded hover:bg-black/5 shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {route === "sandbox" ? (
          <SandboxSellerCenterPage
            refreshKey={refreshKey}
            onLoadDemo={handleLoadDemo}
            isLoadingDemo={busyAction === "demo"}
          />
        ) : (
          <AuditLogPage refreshKey={refreshKey} />
        )}
      </main>

      <footer className="border-t border-[var(--sp-border)] bg-[var(--sp-card)] mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[var(--sp-ink-muted)]">
          <span>
            Settleprofit (Tech League 2026). Seluruh data dan tarif bersifat
            sintetis untuk demonstrasi.
          </span>
          <span className="font-mono">
            Rate limit POST /api/runs: 10 run/jam/IP
          </span>
        </div>
      </footer>

      {showResetModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 p-4 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && busyAction !== "reset") {
              setShowResetModal(false);
            }
          }}
        >
          <div className="bg-[var(--sp-card)] border border-[var(--sp-border-strong)] rounded-xl max-w-md w-full p-6 space-y-4">
            <h2
              id="reset-modal-title"
              className="text-lg font-bold text-[var(--sp-ink)]"
            >
              Reset data demo?
            </h2>
            <p className="text-sm text-[var(--sp-ink-secondary)] leading-relaxed">
              Tindakan ini menghapus seluruh batch import, audit run, tiket
              banding, dan log audit, lalu mengembalikan data master sintetis ke
              kondisi awal.
            </p>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                ref={cancelResetRef}
                type="button"
                className="sp-btn-secondary"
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
                {busyAction === "reset" ? "Mereset..." : "Ya, Reset Data Demo"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
