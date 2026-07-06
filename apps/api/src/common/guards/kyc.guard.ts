import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { KycStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

interface RequestWithUser {
  user?: {
    id?: string;
  };
}

@Injectable()
export class KycGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const userId = request.user?.id;

    // On ne se fie jamais au payload JWT rechargé par la strategy (qui ne
    // contient pas kycStatus) : on recharge l'utilisateur depuis la DB.
    const user = userId
      ? await this.prisma.user.findUnique({
          where: { id: userId },
          select: { kycStatus: true },
        })
      : null;

    if (!user || user.kycStatus !== KycStatus.VERIFIED) {
      throw new ForbiddenException(
        'Vérification KYC requise pour cette action',
      );
    }

    return true;
  }
}
