import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../context/AuthContext";
import { DataTable, type ColumnDef } from "../../components/shared/DataTable";
import { PageHeader } from "../../components/ui/PageHeader";
import { Button } from "../../components/ui/Button";
interface Log {
  id: string;
  method: string;
  path: string;
  status: number;
  durationMs: number;
  createdAt: string;
}
export function LogsPage() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const query = useQuery({
    queryKey: ["core", user?.id, "logs", page, pageSize],
    queryFn: async () => {
      const response = await fetch(
        `/api/logs?page=${page}&pageSize=${pageSize}`,
        { credentials: "include" },
      );
      if (!response.ok) throw new Error("Request logs are unavailable.");
      return response.json() as Promise<{ items: Log[]; total: number }>;
    },
  });
  const columns = useMemo<ColumnDef<Log, unknown>[]>(
    () => [
      {
        id: "time",
        header: "Time",
        cell: ({ row }) => new Date(row.original.createdAt).toLocaleString(),
      },
      { accessorKey: "method", header: "Method" },
      { accessorKey: "path", header: "Route" },
      { accessorKey: "status", header: "Status" },
      { accessorKey: "durationMs", header: "Duration (ms)" },
    ],
    [],
  );
  return (
    <div className="grid min-w-0 gap-5">
      <PageHeader
        title="Request logs"
        description="Recent requests, response status and duration. Credentials and request bodies are excluded."
        actions={
          <Button
            variant="outline"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            Refresh
          </Button>
        }
      />
      <DataTable
        ariaLabel="Request logs"
        rows={query.data?.items ?? []}
        rowKey={(row) => row.id}
        columns={columns}
        loading={query.isPending}
        fetching={query.isFetching}
        errorMessage={query.error?.message}
        pagination={{
          page,
          pageSize,
          total: query.data?.total ?? 0,
          onPageChange: setPage,
          onPageSizeChange: (size) => {
            setPageSize(size);
            setPage(1);
          },
        }}
      />
    </div>
  );
}
