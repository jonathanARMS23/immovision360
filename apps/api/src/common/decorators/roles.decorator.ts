import { SetMetadata } from '@nestjs/common';
import { UserRole } from '@prisma/client';

export const ROLES_KEY = 'roles';

/**
 * Restreint un endpoint à un ou plusieurs rôles.
 * Requiert `@UseGuards(JwtAuthGuard, RolesGuard)` — dans cet ordre (401 avant 403).
 * Sans ce décorateur, RolesGuard laisse passer tous les rôles (fail-open volontaire).
 *
 * @example
 * @UseGuards(JwtAuthGuard, RolesGuard)
 * @Roles(UserRole.ADMIN)
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
