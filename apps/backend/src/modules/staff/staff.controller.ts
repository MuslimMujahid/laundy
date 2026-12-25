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
} from './dto';
import {
  AddStaffMemberService,
  ChangeAccessService,
  CreatePasswordLinkService,
  ListStaffService,
} from './services';

const toResponse = ({
  membershipId,
  name,
  email,
  roles,
  active,
  hasPassword,
  revision,
}: StaffMember) => ({
  membershipId,
  name,
  email,
  roles,
  active,
  signIn: hasPassword ? 'ready' : 'no_password',
  revision,
});

@Controller('staff')
export class StaffController {
  constructor(
    private readonly listStaff: ListStaffService,
    private readonly addStaffMember: AddStaffMemberService,
    private readonly changeAccess: ChangeAccessService,
    private readonly createPasswordLink: CreatePasswordLinkService,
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
}
