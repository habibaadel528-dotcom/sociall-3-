import type { Request } from "express"
import type { HydratedDocument } from "mongoose"
import { GraphQLError } from "graphql"
import { z, ZodType } from "zod"
import { IUser } from "../../common/interface"
import { roleEnum } from "../../common/enum"
import { decodeToken } from "../../common/security"

export interface GQLContext {
  user: HydratedDocument<IUser> | null
  authError: { message: string, status: number } | null
}

export const buildContext = async (req: Request): Promise<GQLContext> => {
  if (!req.headers.authorization) return { user: null, authError: null }
  try {
    let { user } = await decodeToken({ authorization: req.headers.authorization })
    return { user, authError: null }
  } catch (error: any) {
    return { user: null, authError: { message: error.message, status: error.status ?? 401 } }
  }
}

export const requireAuth = (ctx: GQLContext, roles: roleEnum[] = [roleEnum.user, roleEnum.admin]): HydratedDocument<IUser> => {
  if (!ctx.user) {
    throw new GraphQLError(ctx.authError?.message || "missing authorization header", {
      extensions: { code: "UNAUTHENTICATED", status: 401 }
    })
  }
  if (!roles.includes(ctx.user.role)) {
    throw new GraphQLError("you are not allowed to access this field", { extensions: { code: "FORBIDDEN", status: 403 } })
  }
  return ctx.user
}

export const validateArgs = <T extends ZodType>(schema: T, args: unknown): z.infer<T> => {
  let { success, data, error } = schema.safeParse(args)
  if (!success) {
    throw new GraphQLError("validation error", {
      extensions: { code: "BAD_USER_INPUT", status: 400, issues: error?.issues }
    })
  }
  return data as z.infer<T>
}

export const toGraphQLError = (error: any) => {
  if (error instanceof GraphQLError) return error
  return new GraphQLError(error.message, {
    extensions: { code: error.name || "INTERNAL_SERVER_ERROR", status: error.status ?? 500, ...(error.cause ? { cause: error.cause } : {}) }
  })
}

export const resolver = <A = any, P = any>(fn: (parent: P, args: A, ctx: GQLContext) => any) => {
  return async (parent: P, args: A, ctx: GQLContext) => {
    try {
      return await fn(parent, args, ctx)
    } catch (error) {
      throw toGraphQLError(error)
    }
  }
}
