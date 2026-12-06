import { z } from "zod"
import { isValidObjectId } from "mongoose"
import { reactEnum } from "../../common/enum"

const id = z.string().refine((v) => isValidObjectId(v), { error: "invalid id" })

export const reactPostEvent = z.strictObject({
  postId: id,
  type: z.enum(reactEnum).default(reactEnum.like)
})

export const typingEvent = z.strictObject({
  postId: id
})
