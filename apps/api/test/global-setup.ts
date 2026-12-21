import { MongoMemoryServer } from 'mongodb-memory-server';

declare global {
  var __MONGO__: MongoMemoryServer | undefined;
}

export default async function globalSetup(): Promise<void> {
  const mongo = await MongoMemoryServer.create();
  globalThis.__MONGO__ = mongo;
  process.env.MONGODB_URI = mongo.getUri('easygenerator-auth-e2e');
}
