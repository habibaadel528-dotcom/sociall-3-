import type { Server as HttpServer } from "node:http"
import { Server, Socket } from "socket.io"
import { ZodType } from "zod"
import { decodeToken } from "../../common/security"
import { cacheService, getUserSocketsKey, setIO } from "../../common/services"
import { origins } from "../../config/config.service"
import { postService } from "../post/post.service"
import { notificationService } from "../notification/notification.service"
import * as rv from "./realtime.validation"

type Handler = (socket: Socket, data: any) => Promise<any>

const on = (socket: Socket, event: string, schema: ZodType | null, handler: Handler) => {
  socket.on(event, async (payload: any, ack?: (res: any) => void) => {
    try {
      let data = payload
      if (schema) {
        let result = schema.safeParse(payload ?? {})
        if (!result.success) {
          let error = { event, status: 400, message: "validation error", issues: result.error.issues }
          socket.emit("custom_error", error)
          return typeof ack == "function" && ack({ ok: false, ...error })
        }
        data = result.data
      }
      let result = await handler(socket, data)
      if (typeof ack == "function") ack({ ok: true, data: result })
    } catch (err: any) {
      let error = { event, status: err.status ?? 500, message: err.message || "something went wrong" }
      socket.emit("custom_error", error)
      if (typeof ack == "function") ack({ ok: false, ...error })
    }
  })
}

export const initRealtime = async (httpServer: HttpServer) => {
  const io = new Server(httpServer, {
    cors: { origin: origins.length ? origins : "*" }
  })
  setIO(io)

  let oldKeys = await cacheService.keys({ prefix: getUserSocketsKey("") }).catch(() => [] as string[])
  if (oldKeys.length) await cacheService.del({ keys: oldKeys })

  io.use(async (socket, next) => {
    try {
      let authorization = socket.handshake.auth?.authorization || socket.handshake.headers.authorization
      let { user } = await decodeToken({ authorization })
      socket.data.user = user
      next()
    } catch (err: any) {
      next(new Error(err.message || "unauthorized"))
    }
  })

  io.on("connection", async (socket: Socket) => {
    let user = socket.data.user
    let userId = user._id.toString()

    await cacheService.sAdd({ key: getUserSocketsKey(userId), members: [socket.id] })
    socket.emit("connected", { socketId: socket.id, userId })

    on(socket, "join_post", rv.typingEvent, async (s, { postId }) => {
      let post = await postService.getPostOrThrow(postId)
      await postService.checkCanView(user, post)
      s.join(`post::${postId}`)
      return { joined: postId }
    })

    on(socket, "leave_post", rv.typingEvent, async (s, { postId }) => {
      s.leave(`post::${postId}`)
      return { left: postId }
    })

    on(socket, "typing_comment", rv.typingEvent, async (s, { postId }) => {
      s.to(`post::${postId}`).emit("typing_comment", { postId, user: { _id: userId, name: `${user.firstName} ${user.lastName}` } })
      return {}
    })

    on(socket, "react_post", rv.reactPostEvent, async (s, { postId, type }) => {
      let result = await postService.reactPost(user, postId, type)
      io.to(`post::${postId}`).emit("post_reacts_updated", { postId, reacts: { total: result.reacts.total, counts: result.reacts.counts } })
      return result
    })

    on(socket, "unseen_notifications", null, async () => {
      return await notificationService.getUnseenCount(user)
    })

    socket.on("disconnect", async () => {
      await cacheService.sRem({ key: getUserSocketsKey(userId), members: [socket.id] }).catch(() => { })
    })
  })

  return io
}
