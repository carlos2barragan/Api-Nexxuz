import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  getMe(@CurrentUser('id') userId: string) {
    return this.usersService.getMe(userId);
  }

  @Patch('me')
  updateMe(@CurrentUser('id') userId: string, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateMe(userId, dto);
  }

  @Get(':username')
  getProfile(
    @Param('username') username: string,
    @CurrentUser('id') viewerId?: string,
  ) {
    return this.usersService.getProfile(username, viewerId);
  }

  @Post(':username/follow')
  follow(
    @CurrentUser('id') userId: string,
    @Param('username') username: string,
  ) {
    return this.usersService.follow(userId, username);
  }

  @Delete(':username/follow')
  unfollow(
    @CurrentUser('id') userId: string,
    @Param('username') username: string,
  ) {
    return this.usersService.unfollow(userId, username);
  }

  @Get(':username/followers')
  followers(
    @Param('username') username: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.usersService.listFollowers(
      username,
      Number(page),
      Number(limit),
    );
  }

  @Get(':username/following')
  following(
    @Param('username') username: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.usersService.listFollowing(
      username,
      Number(page),
      Number(limit),
    );
  }
}
