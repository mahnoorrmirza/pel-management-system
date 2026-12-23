import { Request } from "express";

export interface AuthenticatedRole {
  id: string;
  key: string;
  name: string;
}

export interface AuthenticatedUser {
  id: string;
  organizationId: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  managerId?: string | null;
  mustChangePassword?: boolean;
  roles: AuthenticatedRole[];
  permissions: string[];
  sessionId: string;
}

export interface RequestWithUser extends Request {
  user?: AuthenticatedUser;
}

export interface AccessTokenPayload {
  sub: string;
  organizationId: string;
  jti: string;
}
