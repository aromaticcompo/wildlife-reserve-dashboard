import { Duplex } from "node:stream";
import postgres from "postgres";

export type PostgresOptions = postgres.Options<Record<string, postgres.PostgresType>>;
export type ConnectOptions = PostgresOptions & {
  socket?: () => Promise<Duplex>;
};

function connectionError(err: unknown): NodeJS.ErrnoException {
  const failure: NodeJS.ErrnoException = new Error("WebSocket connection to the database failed");
  if (err && typeof err === "object" && "code" in err && typeof err.code === "string") {
    failure.code = err.code;
  }
  return failure;
}

export function failedStream(err: Error): Duplex {
  const stream = new Duplex({
    read() {},
    write(_chunk, _enc, cb) {
      cb();
    },
  });
  Object.defineProperty(stream, "readyState", {
    configurable: true,
    enumerable: true,
    get: () => "closed",
  });
  Object.assign(stream, { setKeepAlive: () => stream });
  setImmediate(() => stream.destroy(err));
  return stream;
}

export async function openWebSocket(host: string, timeoutMs = 30_000): Promise<Duplex> {
  try {
    const { WebSocket, createWebSocketStream } = await import("ws");
    const ws = new WebSocket(`wss://${host}/v2?address=${host}:5432`, {
      handshakeTimeout: timeoutMs,
    });
    return await new Promise<Duplex>((resolve) => {
      const onOpen = () => {
        ws.off("error", onError);
        const stream = createWebSocketStream(ws);
        Object.defineProperty(stream, "readyState", {
          configurable: true,
          enumerable: true,
          get: () => (ws.readyState === WebSocket.OPEN ? "open" : "closed"),
        });
        Object.assign(stream, { setKeepAlive: () => stream });
        resolve(stream);
      };
      const onError = (err: Error) => {
        ws.off("open", onOpen);
        resolve(failedStream(connectionError(err)));
      };
      ws.once("open", onOpen);
      ws.once("error", onError);
    });
  } catch (err) {
    return failedStream(connectionError(err));
  }
}

export function connectOptions(
  url: string,
  options: PostgresOptions = {},
  env: Record<string, string | undefined> = process.env,
  open: (host: string, timeoutMs: number) => Promise<Duplex> = openWebSocket,
): ConnectOptions {
  if (env.DATABASE_TRANSPORT !== "websocket") return options;
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error("DATABASE_URL is not a valid URL");
  }
  if (!host) throw new Error("DATABASE_URL is missing a hostname");
  const timeoutSeconds =
    typeof options.connect_timeout === "number" &&
    Number.isFinite(options.connect_timeout) &&
    options.connect_timeout > 0
      ? options.connect_timeout
      : 30;
  return { ...options, ssl: false, socket: () => open(host, timeoutSeconds * 1000) };
}

export function connect(url: string, options: PostgresOptions = {}): postgres.Sql {
  return postgres(url, connectOptions(url, options));
}
