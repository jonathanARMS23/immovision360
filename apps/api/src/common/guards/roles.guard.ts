import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { ROLES_KEY } from '../decorators/roles.decorator';

interface RequestWithUser {
  user?: {
    role?: UserRole;
  };
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    // Aucun @Roles sur le handler/classe -> guard non contraignant (fail-open
    // volontaire, pattern NestJS standard). La restriction naît du couple
    // RolesGuard + @Roles, jamais du guard seul : ce guard doit toujours être
    // combiné avec JwtAuthGuard (placé avant, pour garantir 401 avant 403) et
    // @Roles(...) pour restreindre effectivement l'accès.
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const userRole = request.user?.role;

    if (userRole && requiredRoles.includes(userRole)) {
      return true;
    }

    throw new ForbiddenException(
      "Vous n'avez pas les droits nécessaires pour accéder à cette ressource",
    );
  }
}
