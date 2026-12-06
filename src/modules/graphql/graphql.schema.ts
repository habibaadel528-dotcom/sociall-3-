import { GraphQLBoolean, GraphQLID, GraphQLInt, GraphQLNonNull, GraphQLObjectType, GraphQLSchema, GraphQLString } from "graphql"
import { HydratedDocument } from "mongoose"
import { IUser } from "../../common/interface"
import { roleEnum } from "../../common/enum"
import { userRepo } from "../../common/repository"
import { withImageUrls } from "../../common/utils/assets.helper"
import { GQLContext, requireAuth, resolver, validateArgs } from "./graphql.context"
import * as gv from "./graphql.validation"
import { CommentType, PostListType, PostType, ReactResultType, UserListType, UserType } from "./graphql.types"
import { postService } from "../post/post.service"
import { commentService } from "../comment/comment.service"
import { userService } from "../user/user.service"

const Query = new GraphQLObjectType({
  name: "Query",
  fields: {
    me: {
      type: UserType,
      resolve: resolver(async (_: any, __: any, ctx: GQLContext) => {
        let user = requireAuth(ctx)
        return await userService.getMyProfile(user)
      })
    },

    user: {
      type: UserType,
      args: { id: { type: new GraphQLNonNull(GraphQLID) } },
      resolve: resolver(async (_: any, args: any, ctx: GQLContext) => {
        let user = requireAuth(ctx)
        let { id } = validateArgs(gv.idArgs, args)
        return await userService.getUserProfile(user, id)
      })
    },

    posts: {
      type: PostListType,
      args: { page: { type: GraphQLInt }, limit: { type: GraphQLInt } },
      resolve: resolver(async (_: any, args: any, ctx: GQLContext) => {
        let user = requireAuth(ctx)
        return await postService.getFeed(user, validateArgs(gv.pageArgs, args) as any)
      })
    },

    myPosts: {
      type: PostListType,
      args: { page: { type: GraphQLInt }, limit: { type: GraphQLInt } },
      resolve: resolver(async (_: any, args: any, ctx: GQLContext) => {
        let user = requireAuth(ctx)
        return await postService.getMyPosts(user, validateArgs(gv.pageArgs, args) as any)
      })
    },

    post: {
      type: PostType,
      args: { id: { type: new GraphQLNonNull(GraphQLID) } },
      resolve: resolver(async (_: any, args: any, ctx: GQLContext) => {
        let user = requireAuth(ctx)
        let { id } = validateArgs(gv.idArgs, args)
        return await postService.getPost(user, id)
      })
    },

    users: {
      type: UserListType,
      args: { page: { type: GraphQLInt }, limit: { type: GraphQLInt } },
      resolve: resolver(async (_: any, args: any, ctx: GQLContext) => {
        requireAuth(ctx, [roleEnum.admin])
        let { page, limit } = validateArgs(gv.pageArgs, args)
        let result = await userRepo.pagination({
          filter: { deletedAt: { $exists: false } },
          projection: "firstName lastName image bio isPrivate followers following friends",
          ...(page ? { page } : {}),
          ...(limit ? { limit } : {})
        })
        return { data: await withImageUrls(result.data as any[]), meta: result.meta }
      })
    }
  }
})

const Mutation = new GraphQLObjectType({
  name: "Mutation",
  fields: {
    createPost: {
      type: PostType,
      args: { content: { type: new GraphQLNonNull(GraphQLString) }, availability: { type: GraphQLInt } },
      resolve: resolver(async (_: any, args: any, ctx: GQLContext) => {
        let user = requireAuth(ctx)
        return await postService.createPost(user, validateArgs(gv.createPostArgs, args) as any)
      })
    },

    updatePost: {
      type: PostType,
      args: { id: { type: new GraphQLNonNull(GraphQLID) }, content: { type: GraphQLString }, availability: { type: GraphQLInt } },
      resolve: resolver(async (_: any, args: any, ctx: GQLContext) => {
        let user = requireAuth(ctx)
        let { id, ...data } = validateArgs(gv.updatePostArgs, args)
        return await postService.updatePost(user, id, data as any)
      })
    },

    deletePost: {
      type: GraphQLBoolean,
      args: { id: { type: new GraphQLNonNull(GraphQLID) } },
      resolve: resolver(async (_: any, args: any, ctx: GQLContext) => {
        let user = requireAuth(ctx)
        await postService.deletePost(user, validateArgs(gv.idArgs, args).id)
        return true
      })
    },

    reactPost: {
      type: ReactResultType,
      args: { postId: { type: new GraphQLNonNull(GraphQLID) }, type: { type: GraphQLInt } },
      resolve: resolver(async (_: any, args: any, ctx: GQLContext) => {
        let user = requireAuth(ctx)
        let { postId, type } = validateArgs(gv.reactArgs, args)
        return await postService.reactPost(user as HydratedDocument<IUser>, postId, type)
      })
    },

    createComment: {
      type: CommentType,
      args: { postId: { type: new GraphQLNonNull(GraphQLID) }, content: { type: new GraphQLNonNull(GraphQLString) }, parentId: { type: GraphQLID } },
      resolve: resolver(async (_: any, args: any, ctx: GQLContext) => {
        let user = requireAuth(ctx)
        let { postId, ...data } = validateArgs(gv.createCommentArgs, args)
        return await commentService.createComment(user, postId, data as any)
      })
    }
  }
})

export const schema = new GraphQLSchema({ query: Query, mutation: Mutation })
