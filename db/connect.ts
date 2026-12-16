import { Duplex } from "node:stream";
import postgres from "postgres";

export type PostgresOptions = postgres.Options<Record<string, postgres.PostgresType>>;
export type ConnectOptions = PostgresOptions & {
  socket?: (parsed?: { connect_timeout?: unknown }) => Promise<Duplex>;
};

function connectionError(err: unknown): NodeJS.ErrnoException {
  const failure: NodeJS.ErrnoException = new Error("WebSocket connection to the database failed");
  if (err && typeof err === "object" && "code" in err && typeof err.code === "string") {
    failure.code = err.code;
  }
  return failure;
}

function timeoutMs(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v * 1000 : 30_000;
}

export function failedStream(err: Error): Duplex {
  let scheduled = false;
  const stream = new Duplex({
    read() {},
    write(_chunk, _enc, cb) {
      cb();
      if (!scheduled) {
        scheduled = true;
        clearTimeout(fallback);
        setImmediate(() => stream.destroy(err));
      }
    },
  });
  const fallback = setTimeout(() => stream.destroy(err), 1000);
  fallback.unref();
  Object.defineProperty(stream, "readyState", {
    configurable: true,
    enumerable: true,
    get: () => "closed",
  });
  Object.assign(stream, { setKeepAlive: () => stream });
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
  return {
    ...options,
    ssl: false,
    socket: (parsed?: { connect_timeout?: unknown }) =>
      open(host, timeoutMs(parsed?.connect_timeout ?? options.connect_timeout)),
  };
}

export function connect(url: string, options: PostgresOptions = {}): postgres.Sql {
  return postgres(url, connectOptions(url, options));
}
