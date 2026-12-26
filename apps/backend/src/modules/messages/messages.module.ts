import { Module } from '@nestjs/common';
import {
  MESSAGE_REPOSITORY,
  WHATSAPP_REPOSITORY,
} from '../../database/interfaces';
import {
  GowaWhatsappRepository,
  PrismaMessageRepository,
} from '../../database/repositories';
import { ShopSessionModule } from '../shop-session/shop-session.module';
import { ConnectWhatsappService, SendMessagesService } from './services';
import { WhatsappController } from './whatsapp.controller';

@Module({
  imports: [ShopSessionModule],
  controllers: [WhatsappController],
  providers: [
    { provide: MESSAGE_REPOSITORY, useClass: PrismaMessageRepository },
    { provide: WHATSAPP_REPOSITORY, useClass: GowaWhatsappRepository },
    ConnectWhatsappService,
    SendMessagesService,
  ],
})
export class MessagesModule {}
