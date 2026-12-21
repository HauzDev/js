import { EventEmitter } from "node:events"
import WebSocket from "ws"
import { GatewayError } from "../errors"
import type { Client } from "../client/Client"

/** O que mudou numa comunidade. */
export type CommunityChangeKind = "community" | "channels" | "roles" | "members" | "presence"

/** Eventos de {@link ChangeSocket}. */
export interface ChangeSocketEvents {
  ready: [unread?: number]
  /** `GET /communities/:name/ws`: algo mudou; busque de novo pela API. */
  changed: [kind: CommunityChangeKind]
  /** Qualquer mensagem JSON, inclusive as não mapeadas. */
  message: [data: any]
  /** `code` 4001: acesso encerrado. */
  close: [code: number, reason: string]
  error: [error: Error]
}

/**
 * WebSocket simples (sem reconexão) para os avisos de
 * `GET /communities/:name/ws` e `GET /user/me/notifications/ws`.
 * Para notificações de app, prefira o gateway (`client.login()`).
 */
export class ChangeSocket extends EventEmitter {
  declare on: <K extends keyof ChangeSocketEvents>(event: K, listener: (...args: ChangeSocketEvents[K]) => void) => this
  declare once: <K extends keyof ChangeSocketEvents>(event: K, listener: (...args: ChangeSocketEvents[K]) => void) => this
  declare emit: <K extends keyof ChangeSocketEvents>(event: K, ...args: ChangeSocketEvents[K]) => boolean

  private ws!: WebSocket

  private constructor() {
    super()
  }

  /** Abre a conexão e resolve no `ready`. @throws {GatewayError} se o servidor recusar (ex.: 401). */
  static open(client: Client, path: string): Promise<ChangeSocket> {
    const socket = new ChangeSocket()
    const url = client.rest.baseURL.replace(/^http/, "ws") + path
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url, { headers: { Authorization: client.rest.authorization } })
      socket.ws = ws
      let ready = false
      ws.on("unexpected-response", (_req, res) => {
        reject(new GatewayError(res.statusCode ?? 0, undefined, `Conexão recusada: HTTP ${res.statusCode}`))
      })
      ws.on("message", (raw) => {
        let data: any
        try {
          data = JSON.parse(raw.toString())
        } catch {
          return
        }
        socket.emit("message", data)
        if (data.type === "ready") {
          ready = true
          socket.emit("ready", data.unread)
          resolve(socket)
        } else if (data.type === "changed") socket.emit("changed", data.kind)
      })
      ws.on("close", (code, reason) => {
        socket.emit("close", code, reason.toString())
        if (!ready) reject(new GatewayError(code, undefined, `Conexão fechada antes do ready (${code})`))
      })
      ws.on("error", (err) => {
        if (ready) socket.emit("error", err)
        else reject(err)
      })
    })
  }

  /** Fecha a conexão. */
  close(): void {
    this.ws.close(1000)
  }
}
