import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { REQUIRED_ANY_PERMISSIONS_KEY } from "../decorators/require-any-permission.decorator";
import { REQUIRED_PERMISSIONS_KEY } from "../decorators/require-permissions.decorator";
import { RequestWithUser } from "../interfaces/authenticated-user.interface";
import {
  EMPLOYEE_FORBIDDEN_PERMISSIONS,
  isEmployeeOnlyRoles,
} from "../rbac-catalog";

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requiredAnyPermissions = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_ANY_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermissions?.length && !requiredAnyPermissions?.length) {
      return true;
    }

    const user = context.switchToHttp().getRequest<RequestWithUser>().user;
    if (!user) {
      throw new UnauthorizedException("Unauthorized");
    }

    const employeeOnly = isEmployeeOnlyRoles(user.roles ?? []);
    const hasEffectivePermission = (permission: string) => {
      if (
        employeeOnly &&
        EMPLOYEE_FORBIDDEN_PERMISSIONS.includes(permission)
      ) {
        return false;
      }
      return user.permissions.includes(permission);
    };

    if (
      requiredPermissions?.length &&
      !requiredPermissions.every(hasEffectivePermission)
    ) {
      throw new ForbiddenException("Insufficient permissions");
    }

    if (
      requiredAnyPermissions?.length &&
      !requiredAnyPermissions.some(hasEffectivePermission)
    ) {
      throw new ForbiddenException("Insufficient permissions");
    }

    return true;
  }
}
