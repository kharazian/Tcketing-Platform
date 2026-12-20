import {
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable, type ColumnDef } from "../../components/shared/DataTable";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { PageHeader } from "../../components/ui/PageHeader";
import { useAuth } from "../../context/AuthContext";
import {
  createUser,
  updateUser,
  listUsers,
  listRoles,
  createRole,
  updateRole,
  getRolePermissions,
  updateRolePermissions,
  resetUserPassword,
} from "../users/api";
import type { UserDto, RoleDto, RolePermissionsDto } from "../users/types";
const permissions = [
  "tickets.view",
  "tickets.export",
  "tickets.annotate",
  "menu.users_access",
  "users.manage",
  "roles.manage",
  "menu.settings",
  "branding.manage",
  "localization.manage",
  "menu.profile",
  "compliance.manage",
  "logs.view",
];
function useFormAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const flight = useRef(false);
  return {
    pending,
    error,
    run: async (event: FormEvent, action: () => Promise<unknown>) => {
      event.preventDefault();
      if (flight.current) return;
      flight.current = true;
      setPending(true);
      setError("");
      try {
        await action();
      } catch (value) {
        setError(value instanceof Error ? value.message : "Save failed.");
      } finally {
        flight.current = false;
        setPending(false);
      }
    },
  };
}
function EditorForm({
  children,
  onSubmit,
  action,
}: {
  children: ReactNode;
  onSubmit: () => Promise<unknown>;
  action: ReturnType<typeof useFormAction>;
}) {
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => void action.run(event, onSubmit)}
    >
      {children}
      {action.error && (
        <p role="alert" className="text-sm text-danger">
          {action.error}
        </p>
      )}
      <Button type="submit" disabled={action.pending}>
        {action.pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
function UserForm({
  user,
  roles,
  done,
}: {
  user: UserDto | null;
  roles: RoleDto[];
  done: () => Promise<void>;
}) {
  const action = useFormAction();
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [active, setActive] = useState(user?.isActive ?? true);
  const [roleIds, setRoleIds] = useState(
    user?.roles.map((role) => role.id) ?? [],
  );
  return (
    <EditorForm
      action={action}
      onSubmit={async () => {
        const value = {
          name,
          isActive: active,
          roleIds,
          departmentIds: [],
          groupIds: [],
        };
        if (user)
          await updateUser(user.id, {
            ...value,
            concurrencyStamp: user.concurrencyStamp,
          });
        else await createUser({ ...value, email, password });
        await done();
      }}
    >
      <Input
        label="Full name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        required
        maxLength={120}
      />
      {!user && (
        <>
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            autoComplete="off"
          />
          <Input
            label="Initial password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={12}
            maxLength={256}
            required
            autoComplete="new-password"
            help="At least 12 characters."
          />
        </>
      )}
      <label className="flex min-h-10 items-center gap-2">
        <input
          type="checkbox"
          checked={active}
          onChange={(event) => setActive(event.target.checked)}
        />
        Active
      </label>
      <fieldset className="grid gap-2 rounded-xl border border-border p-3">
        <legend className="px-1 font-semibold">Roles</legend>
        {roles
          .filter((role) => role.isActive || roleIds.includes(role.id))
          .map((role) => (
            <label className="flex min-h-10 items-center gap-2" key={role.id}>
              <input
                type="checkbox"
                checked={roleIds.includes(role.id)}
                onChange={(event) =>
                  setRoleIds((current) =>
                    event.target.checked
                      ? [...current, role.id]
                      : current.filter((id) => id !== role.id),
                  )
                }
              />
              {role.name}
            </label>
          ))}
      </fieldset>
    </EditorForm>
  );
}
function RoleForm({
  role,
  done,
}: {
  role: RoleDto | null;
  done: () => Promise<void>;
}) {
  const action = useFormAction();
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [active, setActive] = useState(role?.isActive ?? true);
  return (
    <EditorForm
      action={action}
      onSubmit={async () => {
        const value = { name, description, isActive: active };
        if (role)
          await updateRole(role.id, {
            ...value,
            concurrencyStamp: role.concurrencyStamp,
          });
        else await createRole(value);
        await done();
      }}
    >
      <Input
        label="Role name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        required
        maxLength={100}
      />
      <Input
        label="Description"
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        maxLength={1000}
      />
      <label className="flex min-h-10 items-center gap-2">
        <input
          type="checkbox"
          checked={active}
          onChange={(event) => setActive(event.target.checked)}
        />
        Active
      </label>
    </EditorForm>
  );
}
function PermissionsForm({
  role,
  done,
}: {
  role: RoleDto;
  done: () => Promise<void>;
}) {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["core", user?.id, "permissions", role.id],
    queryFn: () => getRolePermissions(role.id),
  });
  if (query.isPending) return <p role="status">Loading permissions…</p>;
  if (query.error) return <p role="alert">{query.error.message}</p>;
  return <PermissionEditor value={query.data} done={done} />;
}
function PermissionEditor({
  value,
  done,
}: {
  value: RolePermissionsDto;
  done: () => Promise<void>;
}) {
  const [selected, setSelected] = useState(value.permissions);
  const action = useFormAction();
  return (
    <EditorForm
      action={action}
      onSubmit={async () => {
        await updateRolePermissions(value.roleId, {
          ...value,
          permissions: selected,
        });
        await done();
      }}
    >
      <fieldset className="grid gap-1">
        <legend className="mb-2 text-sm text-muted-foreground">
          Each action is also checked by the server.
        </legend>
        {permissions.map((permission) => (
          <label
            className="flex min-h-10 items-center gap-2 break-all text-sm"
            key={permission}
          >
            <input
              type="checkbox"
              checked={selected.includes(permission)}
              onChange={(event) =>
                setSelected((current) =>
                  event.target.checked
                    ? [...current, permission]
                    : current.filter((item) => item !== permission),
                )
              }
            />
            {permission}
          </label>
        ))}
      </fieldset>
    </EditorForm>
  );
}
function PasswordForm({
  user,
  done,
}: {
  user: UserDto;
  done: () => Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const action = useFormAction();
  return (
    <EditorForm
      action={action}
      onSubmit={async () => {
        await resetUserPassword(user.id, { newPassword: password });
        await done();
      }}
    >
      <p className="text-sm text-muted-foreground">
        Existing sessions will be signed out.
      </p>
      <Input
        label="New password"
        type="password"
        autoComplete="new-password"
        minLength={12}
        maxLength={256}
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
    </EditorForm>
  );
}
type Editor =
  | { kind: "user"; value: UserDto | null }
  | { kind: "role"; value: RoleDto | null }
  | { kind: "permissions"; value: RoleDto }
  | { kind: "password"; value: UserDto };
export function UsersPage() {
  const { user } = useAuth();
  const client = useQueryClient();
  const [tab, setTab] = useState<"users" | "roles">("users");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [notice, setNotice] = useState("");
  const users = useQuery({
    queryKey: ["core", user?.id, "users"],
    queryFn: () => listUsers(),
    enabled: !!user?.permissions.includes("users.manage"),
  });
  const roles = useQuery({
    queryKey: ["core", user?.id, "roles"],
    queryFn: () => listRoles(),
  });
  const done = async () => {
    setEditor(null);
    setNotice("Changes saved.");
    await client.invalidateQueries({ queryKey: ["core", user?.id] });
  };
  const userColumns = useMemo<ColumnDef<UserDto, unknown>[]>(
    () => [
      { accessorKey: "name", header: "Name" },
      { accessorKey: "email", header: "Email" },
      {
        id: "roles",
        header: "Roles",
        cell: ({ row }) =>
          row.original.roles.map((role) => role.name).join(", ") || "No roles",
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => (row.original.isActive ? "Active" : "Inactive"),
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => (
          <div className="flex gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setEditor({ kind: "user", value: row.original })}
            >
              Edit
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                setEditor({ kind: "password", value: row.original })
              }
            >
              Reset password
            </Button>
          </div>
        ),
      },
    ],
    [],
  );
  const roleColumns = useMemo<ColumnDef<RoleDto, unknown>[]>(
    () => [
      { accessorKey: "name", header: "Role" },
      { accessorKey: "description", header: "Description" },
      { accessorKey: "userCount", header: "Users" },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => (row.original.isActive ? "Active" : "Inactive"),
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) =>
          row.original.id === "administrator" ? (
            <span className="text-xs text-muted-foreground">Built-in role</span>
          ) : (
            <div className="flex gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setEditor({ kind: "role", value: row.original })}
              >
                Edit
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setEditor({ kind: "permissions", value: row.original })
                }
              >
                Permissions
              </Button>
            </div>
          ),
      },
    ],
    [],
  );
  const roleAccess = !!user?.permissions.includes("roles.manage");
  const userAccess = !!user?.permissions.includes("users.manage");
  const title =
    editor?.kind === "user"
      ? editor.value
        ? "Edit user"
        : "Create user"
      : editor?.kind === "role"
        ? editor.value
          ? "Edit role"
          : "Create role"
        : editor?.kind === "password"
          ? "Reset password"
          : "Role permissions";
  return (
    <div className="grid min-w-0 gap-5">
      <PageHeader
        title="Users & access"
        description="Manage accounts, roles and permissions."
        actions={
          <div className="flex flex-wrap gap-2">
            {userAccess && (
              <Button onClick={() => setEditor({ kind: "user", value: null })}>
                Create user
              </Button>
            )}
            {roleAccess && (
              <Button
                variant="outline"
                onClick={() => setEditor({ kind: "role", value: null })}
              >
                Create role
              </Button>
            )}
          </div>
        }
      />
      <div className="flex gap-2">
        {userAccess && (
          <Button
            variant={tab === "users" ? "secondary" : "ghost"}
            onClick={() => setTab("users")}
          >
            Users
          </Button>
        )}
        {roleAccess && (
          <Button
            variant={tab === "roles" ? "secondary" : "ghost"}
            onClick={() => setTab("roles")}
          >
            Roles & permissions
          </Button>
        )}
      </div>
      {notice && (
        <p role="status" className="text-sm text-primary">
          {notice}
        </p>
      )}
      {tab === "users" && userAccess ? (
        <DataTable
          ariaLabel="Users"
          columns={userColumns}
          rows={users.data ?? []}
          rowKey={(row) => row.id}
          loading={users.isPending}
          errorMessage={users.error?.message}
        />
      ) : roleAccess ? (
        <DataTable
          ariaLabel="Roles"
          columns={roleColumns}
          rows={roles.data ?? []}
          rowKey={(row) => row.id}
          loading={roles.isPending}
          errorMessage={roles.error?.message}
        />
      ) : (
        <p>You do not have account-management permission.</p>
      )}
      <Modal
        open={editor !== null}
        title={title}
        onClose={() => setEditor(null)}
      >
        {editor?.kind === "user" ? (
          <UserForm
            key={editor.value?.id ?? "new"}
            user={editor.value}
            roles={roles.data ?? []}
            done={done}
          />
        ) : editor?.kind === "role" ? (
          <RoleForm
            key={editor.value?.id ?? "new"}
            role={editor.value}
            done={done}
          />
        ) : editor?.kind === "permissions" ? (
          <PermissionsForm role={editor.value} done={done} />
        ) : editor?.kind === "password" ? (
          <PasswordForm user={editor.value} done={done} />
        ) : null}
      </Modal>
    </div>
  );
}
