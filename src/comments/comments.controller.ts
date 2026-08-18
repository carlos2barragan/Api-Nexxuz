import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CommentsService } from './comments.service';
import { CreateCommentDto } from './dto/create-comment.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('Comments')
@Controller()
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Get('posts/:postId/comments')
  @Public()
  listByPost(
    @Param('postId') postId: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.commentsService.listByPost(postId, Number(page), Number(limit));
  }

  @Post('posts/:postId/comments')
  @ApiBearerAuth()
  create(
    @CurrentUser('id') userId: string,
    @Param('postId') postId: string,
    @Body() dto: CreateCommentDto,
  ) {
    return this.commentsService.create(userId, postId, dto);
  }

  @Delete('comments/:id')
  @ApiBearerAuth()
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.commentsService.remove(userId, id);
  }

  @Post('comments/:id/like')
  @ApiBearerAuth()
  like(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.commentsService.like(userId, id);
  }

  @Delete('comments/:id/like')
  @ApiBearerAuth()
  unlike(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.commentsService.unlike(userId, id);
  }
}
