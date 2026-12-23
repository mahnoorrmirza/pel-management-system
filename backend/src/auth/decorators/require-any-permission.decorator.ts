import { SetMetadata } from "@nestjs/common";

export const REQUIRED_ANY_PERMISSIONS_KEY = "requiredAnyPermissions";

export const RequireAnyPermission = (...permissions: string[]) =>
  SetMetadata(REQUIRED_ANY_PERMISSIONS_KEY, permissions);
