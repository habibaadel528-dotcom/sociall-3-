import { z } from "zod"
import { isValidObjectId } from "mongoose"
import { availabilityEnum, reactEnum } from "../../common/enum"

const id = z.string().refine((v) => isValidObjectId(v), { error: "invalid id" })
const page = z.number().int().gte(1).optional()
const limit = z.number().int().gte(1).max(50).optional()

export const idArgs = z.object({ id })
export const pageArgs = z.object({ page, limit })
export const createPostArgs = z.object({
  content: z.string().trim().min(1).max(2000),
  availability: z.enum(availabilityEnum).optional()
})
export const updatePostArgs = z.object({
  id,
  content: z.string().trim().min(1).max(2000).optional(),
  availability: z.enum(availabilityEnum).optional()
})
export const reactArgs = z.object({ postId: id, type: z.enum(reactEnum).default(reactEnum.like) })
export const createCommentArgs = z.object({
  postId: id,
  content: z.string().trim().min(1).max(1000),
  parentId: id.optional()
})
