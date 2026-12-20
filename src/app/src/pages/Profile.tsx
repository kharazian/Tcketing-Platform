import { useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "../components/ui/Card";
import { PageHeader } from "../components/ui/PageHeader";
import { Input } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
export function Profile() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  async function change(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/profile/password", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.message ?? "Password change failed.");
      }
      await signOut();
      navigate("/login");
    } catch (value) {
      setError(
        value instanceof Error ? value.message : "Password change failed.",
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return (
    <div className="grid min-w-0 gap-6">
      <PageHeader
        title="Profile"
        description="Your account and sign-in settings."
      />
      <Card>
        <CardHeader>
          <CardTitle>{user?.name}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="break-all text-muted-foreground">{user?.email}</p>
          <p className="mt-2 text-sm">
            Roles: {user?.roles.join(", ") || "None"}
          </p>
        </CardContent>
      </Card>
      {user?.authMode !== "local" && (
        <Card>
          <CardHeader>
            <CardTitle>Change password</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="grid max-w-lg gap-4"
              onSubmit={(event) => void change(event)}
            >
              <Input
                label="Current password"
                type="password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
              />
              <Input
                label="New password"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={256}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                help="At least 12 characters. You will sign in again after saving."
              />
              {error && (
                <p role="alert" className="text-sm text-danger">
                  {error}
                </p>
              )}
              <Button type="submit" disabled={pending}>
                {pending ? "Saving…" : "Change password"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
