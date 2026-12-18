import { CheckCircle2, Database, Loader2, RefreshCw, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useHealthCheck } from '@/hooks/useHealthCheck';

interface WorkspaceFoundationPageProps {
  sectionTitle: string;
}

export function WorkspaceFoundationPage({ sectionTitle }: WorkspaceFoundationPageProps) {
  const { data, isLoading, isError, error, refetch, isFetching } = useHealthCheck();

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#F4F5F7]">
            {sectionTitle}
          </h2>
          <p className="mt-1 text-sm text-[#A1A7B5]">
            DevFlow application foundation shell — Step 3B ready for module implementation.
          </p>
        </div>

        <Button
          variant="secondary"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="self-start sm:self-auto"
        >
          <RefreshCw className={isFetching ? 'animate-spin' : undefined} />
          <span>Check API Health</span>
        </Button>
      </div>

      <section className="rounded-lg border border-[#262B38] bg-[#11141C] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1B1F2B] pb-4">
          <div className="flex items-center gap-2.5">
            <Database className="h-4 w-4 text-[#6366F1]" strokeWidth={1.75} />
            <h3 className="text-[15px] font-medium text-[#F4F5F7]">
              Backend &amp; PGlite Connectivity
            </h3>
          </div>

          {isLoading ? (
            <Badge variant="warning">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Checking</span>
            </Badge>
          ) : isError ? (
            <Badge variant="danger">
              <XCircle className="h-3.5 w-3.5" />
              <span>Disconnected</span>
            </Badge>
          ) : (
            <Badge variant="success">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Connected</span>
            </Badge>
          )}
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="rounded-md border border-[#262B38] bg-[#0D1017] p-3.5">
            <p className="text-xs font-medium text-[#8B92A5]">API Endpoint</p>
            <p className="mt-1 font-mono text-xs text-[#F4F5F7]">GET /api/v1/health</p>
          </div>
          <div className="rounded-md border border-[#262B38] bg-[#0D1017] p-3.5">
            <p className="text-xs font-medium text-[#8B92A5]">Database State</p>
            <p className="mt-1 font-mono text-xs text-[#F4F5F7]">
              {isLoading ? 'Checking...' : isError ? 'Unavailable' : data?.database ?? 'unknown'}
            </p>
          </div>
          <div className="rounded-md border border-[#262B38] bg-[#0D1017] p-3.5">
            <p className="text-xs font-medium text-[#8B92A5]">Last Checked</p>
            <p className="mt-1 font-mono text-xs tabular-nums text-[#F4F5F7]">
              {isLoading
                ? '—'
                : isError
                  ? error instanceof Error
                    ? error.message
                    : 'Request failed'
                  : data?.timestamp ?? '—'}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
