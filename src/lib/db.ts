import mongoose, { ClientSession } from 'mongoose';
import { env } from './env';

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  memoryServer: { getUri(): string; stop(): Promise<boolean> } | null;
  supportsTransactions: boolean | null;
}

const g = globalThis as unknown as { __khaataMongooseCache?: MongooseCache };
const cached: MongooseCache = g.__khaataMongooseCache || {
  conn: null,
  promise: null,
  memoryServer: null,
  supportsTransactions: null,
};
g.__khaataMongooseCache = cached;

export async function connectDB(): Promise<typeof mongoose> {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = (async () => {
      if (env.useInMemoryDb) {
        const { MongoMemoryServer } = await import('mongodb-memory-server');
        if (!cached.memoryServer) {
          cached.memoryServer = await MongoMemoryServer.create({
            instance: { ip: '127.0.0.1' },
          });
        }
        const memoryUri = cached.memoryServer.getUri();
        const conn = await mongoose.connect(memoryUri, {
          serverSelectionTimeoutMS: 10000,
          bufferCommands: false,
        });
        cached.supportsTransactions = false;
        if (!env.isProd) console.log(`[DB] Connected to In-Memory MongoDB (${memoryUri})`);
        return conn;
      }

      if (!env.mongoUri) {
        throw new Error('MONGODB_URI is required when USE_IN_MEMORY_DB is false.');
      }

      const conn = await mongoose.connect(env.mongoUri, {
        serverSelectionTimeoutMS: 8000,
        bufferCommands: false,
      });
      if (!env.isProd) console.log('[DB] Connected to MongoDB');
      return conn;
    })();
  }

  try {
    cached.conn = await cached.promise;
  } catch (err) {
    cached.promise = null;
    throw err;
  }

  return cached.conn;
}

export async function detectTransactionsSupport(): Promise<boolean> {
  if (cached.supportsTransactions !== null) return cached.supportsTransactions;
  try {
    const db = mongoose.connection.db;
    if (!db) return false;
    const info = await db.admin().command({ hello: 1 });
    cached.supportsTransactions = Boolean(info.setName || info.msg === 'isdbgrid');
    return cached.supportsTransactions;
  } catch {
    cached.supportsTransactions = false;
    return false;
  }
}

export async function runWithTransaction<T>(
  work: (session: ClientSession | null) => Promise<T>
): Promise<T> {
  await connectDB();
  const canTx = await detectTransactionsSupport();
  if (!canTx) {
    return work(null);
  }
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

export async function disconnectDB(): Promise<void> {
  if (cached.conn) {
    await mongoose.disconnect();
    cached.conn = null;
    cached.promise = null;
    cached.supportsTransactions = null;
  }
  if (cached.memoryServer) {
    await cached.memoryServer.stop();
    cached.memoryServer = null;
  }
}
