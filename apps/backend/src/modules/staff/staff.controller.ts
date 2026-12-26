import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type { StaffMember } from '../../database/entities';
import {
  AddStaffMemberDto,
  ChangeAccessDto,
  CreatePasswordLinkDto,
  ResetSecondFactorDto,
} from './dto';
import {
  AddStaffMemberService,
  ChangeAccessService,
  CreatePasswordLinkService,
  ListStaffService,
  ResetSecondFactorService,
} from './services';

const toResponse = ({
  membershipId,
  name,
  email,
  roles,
  active,
  hasPassword,
  secondFactor,
  revision,
}: StaffMember) => ({
  membershipId,
  name,
  email,
  roles,
  active,
  signIn: hasPassword ? 'ready' : 'no_password',
  secondFactor,
  revision,
});

@Controller('staff')
export class StaffController {
  constructor(
    private readonly listStaff: ListStaffService,
    private readonly addStaffMember: AddStaffMemberService,
    private readonly changeAccess: ChangeAccessService,
    private readonly createPasswordLink: CreatePasswordLinkService,
    private readonly resetSecondFactor: ResetSecondFactorService,
  ) {}

  @Get()
  async list(@Session() session: UserSession) {
    const staff = await this.listStaff.list(session);

    return staff.map(toResponse);
  }

  @Post()
  async add(@Session() session: UserSession, @Body() body: AddStaffMemberDto) {
    return toResponse(await this.addStaffMember.add(session, body));
  }

  @Post(':staffId/access')
  @HttpCode(HttpStatus.OK)
  async change(
    @Session() session: UserSession,
    @Param('staffId', ParseUUIDPipe) staffId: string,
    @Body() body: ChangeAccessDto,
  ) {
    return toResponse(
      await this.changeAccess.change(session, { ...body, staffId }),
    );
  }

  @Post(':staffId/password-link')
  async link(
    @Session() session: UserSession,
    @Param('staffId', ParseUUIDPipe) staffId: string,
    @Body() { membershipId }: CreatePasswordLinkDto,
  ) {
    return this.createPasswordLink.create(session, { membershipId, staffId });
  }

  @Post(':staffId/second-factor/reset')
  @HttpCode(HttpStatus.OK)
  async reset(
    @Session() session: UserSession,
    @Param('staffId', ParseUUIDPipe) staffId: string,
    @Body() body: ResetSecondFactorDto,
  ) {
    return toResponse(
      await this.resetSecondFactor.reset(session, { ...body, staffId }),
    );
  }
}
