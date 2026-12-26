import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class SetUpSecondFactorDto {
  /** Again, so that nobody can do this on a computer that was left open. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;
}
