import { GraphQLBoolean, GraphQLID, GraphQLInt, GraphQLList, GraphQLNonNull, GraphQLObjectType, GraphQLString } from "graphql"
import { GQLContext, resolver } from "./graphql.context"
import { userRepo } from "../../common/repository"
import { s3Service } from "../../common/services"
import { withImageUrl } from "../../common/utils/assets.helper"
import { postService } from "../post/post.service"
import { commentService } from "../comment/comment.service"

export const MetaType = new GraphQLObjectType({
  name: "Meta",
  fields: {
    count: { type: GraphQLInt },
    totalPages: { type: GraphQLInt },
    currentPage: { type: GraphQLInt },
    hasNextPage: { type: GraphQLBoolean },
    hasPreviousPage: { type: GraphQLBoolean }
  }
})

export const ReactCountType = new GraphQLObjectType({
  name: "ReactCount",
  fields: { type: { type: GraphQLString }, count: { type: GraphQLInt } }
})

export const ReactSummaryType = new GraphQLObjectType({
  name: "ReactSummary",
  fields: {
    total: { type: GraphQLInt },
    myReact: { type: GraphQLString },

    counts: {
      type: new GraphQLList(ReactCountType),
      resolve: (parent: any) => Object.entries(parent.counts || {}).map(([type, count]) => ({ type, count }))
    }
  }
})

export const ReactResultType = new GraphQLObjectType({
  name: "ReactResult",
  fields: {
    action: { type: GraphQLString },
    myReact: { type: GraphQLString },
    reacts: { type: ReactSummaryType }
  }
})

const authorField = () => ({
  type: UserType,
  resolve: resolver(async (parent: any) => {
    let author = parent.createdBy
    if (author && typeof author == "object" && author.firstName) return author
    return await withImageUrl(await userRepo.findById({ id: author, projection: "firstName lastName image bio isPrivate" }))
  })
})

export const UserType: GraphQLObjectType = new GraphQLObjectType({
  name: "User",
  fields: () => ({
    _id: { type: GraphQLID },
    firstName: { type: GraphQLString },
    lastName: { type: GraphQLString },
    fullName: { type: GraphQLString, resolve: (parent: any) => `${parent.firstName} ${parent.lastName}` },
    image: {
      type: GraphQLString,

      resolve: (parent: any) => (parent.image && !String(parent.image).startsWith("http") ? s3Service.toUrl(parent.image) : parent.image)
    },
    bio: { type: GraphQLString },
    isPrivate: { type: GraphQLBoolean },
    followersCount: { type: GraphQLInt, resolve: (parent: any) => parent.followersCount ?? parent.followers?.length ?? null },
    followingCount: { type: GraphQLInt, resolve: (parent: any) => parent.followingCount ?? parent.following?.length ?? null },
    friendsCount: { type: GraphQLInt, resolve: (parent: any) => parent.friendsCount ?? parent.friends?.length ?? null }
  })
})

export const CommentType: GraphQLObjectType = new GraphQLObjectType({
  name: "Comment",
  fields: () => ({
    _id: { type: GraphQLID },
    content: { type: GraphQLString },
    postId: { type: GraphQLID },
    parentId: { type: GraphQLID },
    createdAt: { type: GraphQLString, resolve: (p: any) => p.createdAt && new Date(p.createdAt).toISOString() },
    author: authorField(),
    reacts: { type: ReactSummaryType },
    repliesCount: { type: GraphQLInt },
    replies: { type: new GraphQLList(CommentType) }
  })
})

export const PostType: GraphQLObjectType = new GraphQLObjectType({
  name: "Post",
  fields: () => ({
    _id: { type: GraphQLID },
    content: { type: GraphQLString },
    availability: { type: GraphQLString },
    attachments: { type: new GraphQLList(GraphQLString) },
    createdAt: { type: GraphQLString, resolve: (p: any) => p.createdAt && new Date(p.createdAt).toISOString() },
    author: authorField(),
    reacts: { type: ReactSummaryType },
    commentsCount: { type: GraphQLInt },

    comments: {
      type: new GraphQLList(CommentType),
      args: { page: { type: GraphQLInt }, limit: { type: GraphQLInt } },
      resolve: resolver(async (parent: any, args: any, ctx: GQLContext) => {
        let result = await commentService.getPostComments(ctx.user!, parent._id.toString(), args)
        return result.data
      })
    }
  })
})

export const PostListType = new GraphQLObjectType({
  name: "PostList",
  fields: {
    data: { type: new GraphQLList(PostType) },
    meta: { type: MetaType }
  }
})

export const UserListType = new GraphQLObjectType({
  name: "UserList",
  fields: {
    data: { type: new GraphQLList(UserType) },
    meta: { type: MetaType }
  }
})

export { GraphQLNonNull, GraphQLID, GraphQLInt, GraphQLString, GraphQLBoolean, postService }
