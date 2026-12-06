import type { Server } from "socket.io"
import { cacheService } from "./cache.service"

let io: Server | null = null

export const setIO = (server: Server) => { io = server }
export const getIO = (): Server | null => io

export const getUserSocketsKey = (userId: string) => `socket::user::${userId}`

export const emitToUser = async (userId: string, event: string, payload: any) => {
  if (!io) return
  let socketIds = await cacheService.sMembers({ key: getUserSocketsKey(userId) })
  if (socketIds.length) io.to(socketIds).emit(event, payload)
}
