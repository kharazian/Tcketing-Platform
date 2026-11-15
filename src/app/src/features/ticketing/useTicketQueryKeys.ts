import { useAuth } from "../../context/AuthContext";
import { ticketQueryKeys } from "./queryKeys";
export function useTicketQueryKeys() {
  const { user } = useAuth();
  return ticketQueryKeys(
    user?.id ?? "anonymous",
    user?.workspaceId ?? "default",
  );
}
