import type { Duplex } from "node:stream";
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

export async function openWebSocket(host: string): Promise<Duplex> {
  const { WebSocket, createWebSocketStream } = await import("ws");
  const createClient = () => {
    try {
      return new WebSocket(`wss://${host}/v2?address=${host}:5432`);
    } catch (err) {
      throw connectionError(err);
    }
  };
  const ws = createClient();
  return new Promise<Duplex>((resolve, reject) => {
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
      reject(connectionError(err));
    };
    ws.once("open", onOpen);
    ws.once("error", onError);
  });
}

export function connectOptions(
  url: string,
  options: PostgresOptions = {},
  env: Record<string, string | undefined> = process.env,
  open: (host: string) => Promise<Duplex> = openWebSocket,
): ConnectOptions {
  if (env.DATABASE_TRANSPORT !== "websocket") return options;
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error("DATABASE_URL is not a valid URL");
  }
  if (!host) throw new Error("DATABASE_URL is missing a hostname");
  return { ...options, ssl: false, socket: () => open(host) };
}

export function connect(url: string, options: PostgresOptions = {}): postgres.Sql {
  return postgres(url, connectOptions(url, options));
}
