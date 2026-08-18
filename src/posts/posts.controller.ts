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
import { PostsService } from './posts.service';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('Posts')
@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Post()
  @ApiBearerAuth()
  create(@CurrentUser('id') userId: string, @Body() dto: CreatePostDto) {
    return this.postsService.create(userId, dto);
  }

  @Get()
  @Public()
  list(
    @CurrentUser('id') viewerId: string | undefined,
    @Query('page') page = '1',
    @Query('limit') limit = '10',
    @Query('search') search?: string,
    @Query('author') author?: string,
    @Query('tag') tag?: string,
  ) {
    return this.postsService.list({
      page: Number(page),
      limit: Number(limit),
      search,
      author,
      tag,
      viewerId,
    });
  }

  @Get('feed')
  @ApiBearerAuth()
  feed(
    @CurrentUser('id') userId: string,
    @Query('page') page = '1',
    @Query('limit') limit = '10',
  ) {
    return this.postsService.feed(userId, Number(page), Number(limit));
  }

  @Get(':id')
  @Public()
  findOne(@Param('id') id: string, @CurrentUser('id') viewerId?: string) {
    return this.postsService.findOne(id, viewerId);
  }

  @Patch(':id')
  @ApiBearerAuth()
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdatePostDto,
  ) {
    return this.postsService.update(userId, id, dto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.postsService.remove(userId, id);
  }

  @Post(':id/like')
  @ApiBearerAuth()
  like(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.postsService.like(userId, id);
  }

  @Delete(':id/like')
  @ApiBearerAuth()
  unlike(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.postsService.unlike(userId, id);
  }
}
