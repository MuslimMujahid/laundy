import { IsIn, IsUUID } from 'class-validator';
import type { Language } from '../../../database/entities';

const LANGUAGES: Language[] = ['en', 'id'];

export class SetShopLanguageDto {
  /** Who the page was opened by, from `GET /shop-session`. */
  @IsUUID()
  membershipId!: string;

  @IsIn(LANGUAGES)
  language!: Language;
}
